-- Private chat rooms: a creator makes a chat with a password, shares the link, and the other person opens
-- /c/<link> and gets in with their email + the password. Safe to run more than once.
-- Everything goes through the functions below; the tables cannot be read directly by visitors.

CREATE TABLE IF NOT EXISTS public.private_chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  password_hash text NOT NULL,
  allowed_emails text[] NOT NULL DEFAULT '{}',
  creator_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.private_chat_messages (
  id bigserial PRIMARY KEY,
  chat_id uuid NOT NULL REFERENCES public.private_chats(id) ON DELETE CASCADE,
  sender_name text NOT NULL,
  sender_email text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS private_chat_messages_chat_idx ON public.private_chat_messages (chat_id, id);
CREATE TABLE IF NOT EXISTS public.private_chat_attempts (id bigserial PRIMARY KEY, slug text NOT NULL, at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS private_chat_attempts_idx ON public.private_chat_attempts (slug, at);

ALTER TABLE public.private_chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.private_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.private_chat_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.private_chats, public.private_chat_messages, public.private_chat_attempts FROM anon, authenticated;
GRANT SELECT (id, slug, title, allowed_emails, creator_id, created_at), DELETE ON public.private_chats TO authenticated;
GRANT ALL ON public.private_chats, public.private_chat_messages, public.private_chat_attempts TO service_role;
DROP POLICY IF EXISTS "creator reads own chats" ON public.private_chats;
CREATE POLICY "creator reads own chats" ON public.private_chats FOR SELECT TO authenticated USING (creator_id = auth.uid());
DROP POLICY IF EXISTS "creator deletes own chats" ON public.private_chats;
CREATE POLICY "creator deletes own chats" ON public.private_chats FOR DELETE TO authenticated USING (creator_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- Allowed when the feature is published, or when the caller is an admin (testing before publishing).
CREATE OR REPLACE FUNCTION public.chat_feature_ok() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT (value->'private-chat'->>'published')::boolean FROM public.site_settings WHERE key = 'feature_flags'), false)
      OR (auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin'));
$$;

CREATE OR REPLACE FUNCTION public.chat_create(p_title text, p_password text, p_allowed text[] DEFAULT '{}') RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE v_slug text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'sign_in'; END IF;
  IF NOT public.chat_feature_ok() THEN RAISE EXCEPTION 'not_available'; END IF;
  IF length(trim(coalesce(p_title, ''))) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'bad_title'; END IF;
  IF length(coalesce(p_password, '')) < 6 OR length(p_password) > 72 THEN RAISE EXCEPTION 'bad_password'; END IF;
  IF (SELECT count(*) FROM public.private_chats WHERE creator_id = auth.uid()) >= 50 THEN RAISE EXCEPTION 'too_many'; END IF;
  LOOP  -- short 8-character code; try again in the rare case it is taken
    v_slug := substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.private_chats WHERE slug = v_slug);
  END LOOP;
  INSERT INTO public.private_chats (slug, title, password_hash, allowed_emails, creator_id)
  VALUES (v_slug, trim(p_title), crypt(p_password, gen_salt('bf')),
          COALESCE((SELECT array_agg(DISTINCT lower(trim(e))) FROM unnest(p_allowed) e WHERE trim(e) <> ''), '{}'), auth.uid());
  RETURN v_slug;
END $$;

-- Shared check. Returns a status instead of raising so failed attempts are still recorded.
CREATE OR REPLACE FUNCTION public.chat_auth(p_slug text, p_password text, p_email text) RETURNS TABLE (chat_id uuid, title text, status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE c public.private_chats; v_email text := lower(trim(coalesce(p_email, '')));
BEGIN
  IF NOT public.chat_feature_ok() THEN RETURN QUERY SELECT NULL::uuid, NULL::text, 'not_available'; RETURN; END IF;
  IF v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RETURN QUERY SELECT NULL::uuid, NULL::text, 'bad_email'; RETURN; END IF;
  IF (SELECT count(*) FROM public.private_chat_attempts WHERE slug = p_slug AND at > now() - interval '10 minutes') >= 10 THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, 'locked'; RETURN; END IF;
  SELECT * INTO c FROM public.private_chats WHERE slug = p_slug;
  IF NOT FOUND THEN RETURN QUERY SELECT NULL::uuid, NULL::text, 'not_found'; RETURN; END IF;
  IF c.password_hash <> crypt(coalesce(p_password, ''), c.password_hash) THEN
    INSERT INTO public.private_chat_attempts (slug) VALUES (p_slug);
    RETURN QUERY SELECT NULL::uuid, NULL::text, 'wrong_password'; RETURN; END IF;
  IF array_length(c.allowed_emails, 1) IS NOT NULL AND NOT (v_email = ANY (c.allowed_emails)) THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, 'not_allowed'; RETURN; END IF;
  RETURN QUERY SELECT c.id, c.title, 'ok'::text;
END $$;
REVOKE ALL ON FUNCTION public.chat_auth(text, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.chat_open(p_slug text, p_password text, p_email text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a record;
BEGIN
  SELECT * INTO a FROM public.chat_auth(p_slug, p_password, p_email);
  IF a.status <> 'ok' THEN RETURN jsonb_build_object('status', a.status); END IF;
  RETURN jsonb_build_object('status', 'ok', 'title', a.title);
END $$;

CREATE OR REPLACE FUNCTION public.chat_messages(p_slug text, p_password text, p_email text, p_after bigint DEFAULT 0) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a record; v jsonb;
BEGIN
  SELECT * INTO a FROM public.chat_auth(p_slug, p_password, p_email);
  IF a.status <> 'ok' THEN RETURN jsonb_build_object('status', a.status); END IF;
  SELECT COALESCE(jsonb_agg(m ORDER BY m.id), '[]'::jsonb) INTO v FROM (
    SELECT id, sender_name AS name, sender_email AS email, body, created_at AS at
    FROM public.private_chat_messages WHERE chat_id = a.chat_id AND id > COALESCE(p_after, 0) ORDER BY id DESC LIMIT 200) m;
  RETURN jsonb_build_object('status', 'ok', 'messages', v);
END $$;

CREATE OR REPLACE FUNCTION public.chat_send(p_slug text, p_password text, p_email text, p_name text, p_body text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a record; v_body text := trim(coalesce(p_body, ''));
BEGIN
  SELECT * INTO a FROM public.chat_auth(p_slug, p_password, p_email);
  IF a.status <> 'ok' THEN RETURN jsonb_build_object('status', a.status); END IF;
  IF length(v_body) = 0 OR length(v_body) > 2000 THEN RETURN jsonb_build_object('status', 'bad_message'); END IF;
  IF (SELECT count(*) FROM public.private_chat_messages WHERE chat_id = a.chat_id AND sender_email = lower(trim(p_email)) AND created_at > now() - interval '1 minute') >= 30 THEN
    RETURN jsonb_build_object('status', 'slow_down'); END IF;
  INSERT INTO public.private_chat_messages (chat_id, sender_name, sender_email, body)
  VALUES (a.chat_id, left(trim(coalesce(nullif(p_name, ''), split_part(p_email, '@', 1))), 40), lower(trim(p_email)), v_body);
  RETURN jsonb_build_object('status', 'ok');
END $$;

REVOKE ALL ON FUNCTION public.chat_feature_ok(), public.chat_create(text, text, text[]), public.chat_open(text, text, text),
  public.chat_messages(text, text, text, bigint), public.chat_send(text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.chat_feature_ok(), public.chat_open(text, text, text), public.chat_messages(text, text, text, bigint),
  public.chat_send(text, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_create(text, text, text[]) TO authenticated;
