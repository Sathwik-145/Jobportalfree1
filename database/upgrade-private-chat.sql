-- Private chat rooms. The creator picks a UNIQUE chat name (it becomes the link: /c/<name>) and one password.
-- A person opens the link, enters their own email and the password once, and the device remembers the
-- email so next time only the password is asked. Optionally the creator can limit it to certain emails. Safe to run more than once.
-- Everything goes through the functions below; the tables cannot be read directly by visitors.

CREATE TABLE IF NOT EXISTS public.private_chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  password_hash text,
  allowed_emails text[] NOT NULL DEFAULT '{}',
  creator_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.private_chats ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE public.private_chats ADD COLUMN IF NOT EXISTS blocked_emails text[] NOT NULL DEFAULT '{}';
CREATE TABLE IF NOT EXISTS public.private_chat_members (
  chat_id uuid NOT NULL REFERENCES public.private_chats(id) ON DELETE CASCADE,
  email text NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chat_id, email)
);
ALTER TABLE public.private_chat_members ADD COLUMN IF NOT EXISTS name text;
-- Time spent: every few seconds the open chat page checks in; those seconds are added up per person.
CREATE TABLE IF NOT EXISTS public.private_chat_activity (
  chat_id uuid NOT NULL REFERENCES public.private_chats(id) ON DELETE CASCADE,
  email text NOT NULL,
  seconds integer NOT NULL DEFAULT 0,
  first_seen timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chat_id, email)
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
ALTER TABLE public.private_chat_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.private_chat_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.private_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.private_chat_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.private_chats, public.private_chat_activity, public.private_chat_members, public.private_chat_messages, public.private_chat_attempts FROM anon, authenticated;
GRANT SELECT (id, slug, title, creator_id, created_at), DELETE ON public.private_chats TO authenticated;
GRANT ALL ON public.private_chats, public.private_chat_activity, public.private_chat_members, public.private_chat_messages, public.private_chat_attempts TO service_role;
DROP POLICY IF EXISTS "creator reads own chats" ON public.private_chats;
CREATE POLICY "creator reads own chats" ON public.private_chats FOR SELECT TO authenticated USING (creator_id = auth.uid());
DROP POLICY IF EXISTS "creator deletes own chats" ON public.private_chats;
CREATE POLICY "creator deletes own chats" ON public.private_chats FOR DELETE TO authenticated USING (creator_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- Allowed when the feature is published, or when the caller is an admin (testing before publishing).
CREATE OR REPLACE FUNCTION public.chat_feature_ok() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT (value->'private-chat'->>'published')::boolean FROM public.site_settings WHERE key = 'feature_flags'), false)
      OR (auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin'));
$$;

DROP FUNCTION IF EXISTS public.chat_create(text, text, text[]);
DROP FUNCTION IF EXISTS public.chat_create(text, text, text[]);
-- One password for the chat. p_allowed is optional: leave it empty and anyone with the link and password can enter.
CREATE OR REPLACE FUNCTION public.chat_create(p_name text, p_password text, p_allowed text[] DEFAULT '{}') RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE v_slug text := lower(trim(coalesce(p_name, ''))); v_allowed text[]; v_me text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'sign_in'; END IF;
  IF NOT public.chat_feature_ok() THEN RAISE EXCEPTION 'not_available'; END IF;
  IF v_slug !~ '^[a-z0-9][a-z0-9-]{2,29}$' THEN RAISE EXCEPTION 'bad_name'; END IF;
  IF length(coalesce(p_password, '')) < 6 OR length(p_password) > 72 THEN RAISE EXCEPTION 'bad_password'; END IF;
  IF (SELECT count(*) FROM public.private_chats WHERE creator_id = auth.uid()) >= 50 THEN RAISE EXCEPTION 'too_many'; END IF;
  IF EXISTS (SELECT 1 FROM public.private_chats WHERE slug = v_slug) THEN RAISE EXCEPTION 'name_taken'; END IF;
  SELECT COALESCE(array_agg(DISTINCT lower(trim(e))), '{}') INTO v_allowed FROM unnest(coalesce(p_allowed, '{}')) e WHERE trim(e) <> '';
  IF array_length(v_allowed, 1) IS NOT NULL THEN  -- keep the creator able to get in
    SELECT lower(email) INTO v_me FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;
    IF v_me IS NOT NULL AND NOT (v_me = ANY (v_allowed)) THEN v_allowed := v_allowed || v_me; END IF;
  END IF;
  INSERT INTO public.private_chats (slug, title, password_hash, allowed_emails, creator_id)
  VALUES (v_slug, v_slug, crypt(p_password, gen_salt('bf')), v_allowed, auth.uid());
  RETURN v_slug;
END $$;

-- Shared check. Returns a status instead of raising so failed attempts are still recorded.
CREATE OR REPLACE FUNCTION public.chat_auth(p_slug text, p_password text, p_email text) RETURNS TABLE (chat_id uuid, title text, status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE c public.private_chats; v_email text := lower(trim(coalesce(p_email, ''))); v_hash text; v_ok boolean := false;
BEGIN
  IF NOT public.chat_feature_ok() THEN RETURN QUERY SELECT NULL::uuid, NULL::text, 'not_available'; RETURN; END IF;
  IF v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RETURN QUERY SELECT NULL::uuid, NULL::text, 'bad_email'; RETURN; END IF;
  IF (SELECT count(*) FROM public.private_chat_attempts WHERE slug = lower(p_slug) AND at > now() - interval '10 minutes') >= 10 THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, 'locked'; RETURN; END IF;
  SELECT * INTO c FROM public.private_chats WHERE slug = lower(p_slug);
  IF NOT FOUND THEN RETURN QUERY SELECT NULL::uuid, NULL::text, 'not_found'; RETURN; END IF;
  IF v_email = ANY (c.blocked_emails) THEN RETURN QUERY SELECT NULL::uuid, NULL::text, 'removed'; RETURN; END IF;
  SELECT password_hash INTO v_hash FROM public.private_chat_members WHERE private_chat_members.chat_id = c.id AND email = v_email;
  IF v_hash IS NOT NULL THEN v_ok := (v_hash = crypt(coalesce(p_password, ''), v_hash));
  ELSIF c.password_hash IS NOT NULL AND (array_length(c.allowed_emails, 1) IS NULL OR v_email = ANY (c.allowed_emails)) THEN
    v_ok := (c.password_hash = crypt(coalesce(p_password, ''), c.password_hash));  -- chats made before per-person passwords
  END IF;
  IF NOT v_ok THEN
    INSERT INTO public.private_chat_attempts (slug) VALUES (lower(p_slug));
    RETURN QUERY SELECT NULL::uuid, NULL::text, 'wrong_password'; RETURN;
  END IF;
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
  INSERT INTO public.private_chat_activity (chat_id, email, seconds) VALUES (a.chat_id, lower(trim(p_email)), 0)
  ON CONFLICT (chat_id, email) DO UPDATE SET
    seconds = private_chat_activity.seconds + CASE WHEN now() - private_chat_activity.last_seen <= interval '20 seconds'
      THEN LEAST(extract(epoch FROM now() - private_chat_activity.last_seen)::int, 20) ELSE 0 END,
    last_seen = now();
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

-- Creator (or admin) manages who may enter.
CREATE OR REPLACE FUNCTION public.chat_members(p_slug text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.private_chats;
BEGIN
  SELECT * INTO c FROM public.private_chats WHERE slug = lower(p_slug);
  IF NOT FOUND OR auth.uid() IS NULL OR (c.creator_id <> auth.uid() AND NOT public.has_role(auth.uid(), 'admin')) THEN RETURN '[]'::jsonb; END IF;
  RETURN COALESCE((SELECT jsonb_agg(e) FROM (SELECT email AS e FROM public.private_chat_members WHERE chat_id = c.id UNION SELECT unnest(c.allowed_emails)) u), '[]'::jsonb);
END $$;
CREATE OR REPLACE FUNCTION public.chat_set_member(p_slug text, p_email text, p_password text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE c public.private_chats; v_email text := lower(trim(coalesce(p_email, '')));
BEGIN
  SELECT * INTO c FROM public.private_chats WHERE slug = lower(p_slug);
  IF NOT FOUND OR auth.uid() IS NULL OR (c.creator_id <> auth.uid() AND NOT public.has_role(auth.uid(), 'admin')) THEN RAISE EXCEPTION 'not_allowed'; END IF;
  IF v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'bad_email'; END IF;
  IF length(coalesce(p_password, '')) < 6 OR length(p_password) > 72 THEN RAISE EXCEPTION 'bad_password'; END IF;
  IF (SELECT count(*) FROM public.private_chat_members WHERE chat_id = c.id) >= 20 AND NOT EXISTS (SELECT 1 FROM public.private_chat_members WHERE chat_id = c.id AND email = v_email) THEN RAISE EXCEPTION 'bad_members'; END IF;
  UPDATE public.private_chats SET blocked_emails = array_remove(blocked_emails, v_email) WHERE id = c.id;
  INSERT INTO public.private_chat_members (chat_id, email, password_hash) VALUES (c.id, v_email, crypt(p_password, gen_salt('bf')))
  ON CONFLICT (chat_id, email) DO UPDATE SET password_hash = excluded.password_hash;
  RETURN true;
END $$;
CREATE OR REPLACE FUNCTION public.chat_remove_member(p_slug text, p_email text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.private_chats;
BEGIN
  SELECT * INTO c FROM public.private_chats WHERE slug = lower(p_slug);
  IF NOT FOUND OR auth.uid() IS NULL OR (c.creator_id <> auth.uid() AND NOT public.has_role(auth.uid(), 'admin')) THEN RAISE EXCEPTION 'not_allowed'; END IF;
  -- Removing a person also blocks the email, so the shared password cannot bring them back.
  DELETE FROM public.private_chat_members WHERE chat_id = c.id AND email = lower(trim(p_email));
  UPDATE public.private_chats SET blocked_emails = (SELECT COALESCE(array_agg(DISTINCT x), '{}') FROM unnest(blocked_emails || lower(trim(p_email))) x),
    allowed_emails = array_remove(allowed_emails, lower(trim(p_email))) WHERE id = c.id;
  RETURN true;
END $$;

-- A new person creates their own login for this chat: they need the chat password from the sender, then choose
-- their own password. From then on only their own password works for their email.
CREATE OR REPLACE FUNCTION public.chat_join(p_slug text, p_chat_password text, p_email text, p_name text, p_own_password text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE c public.private_chats; v_email text := lower(trim(coalesce(p_email, '')));
BEGIN
  IF NOT public.chat_feature_ok() THEN RETURN jsonb_build_object('status', 'not_available'); END IF;
  IF v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RETURN jsonb_build_object('status', 'bad_email'); END IF;
  IF length(coalesce(p_own_password, '')) < 6 OR length(p_own_password) > 72 THEN RETURN jsonb_build_object('status', 'bad_password'); END IF;
  IF length(trim(coalesce(p_name, ''))) < 1 THEN RETURN jsonb_build_object('status', 'bad_name'); END IF;
  IF (SELECT count(*) FROM public.private_chat_attempts WHERE slug = lower(p_slug) AND at > now() - interval '10 minutes') >= 10 THEN
    RETURN jsonb_build_object('status', 'locked'); END IF;
  SELECT * INTO c FROM public.private_chats WHERE slug = lower(p_slug);
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'not_found'); END IF;
  IF v_email = ANY (c.blocked_emails) THEN RETURN jsonb_build_object('status', 'removed'); END IF;
  IF EXISTS (SELECT 1 FROM public.private_chat_members WHERE chat_id = c.id AND email = v_email) THEN RETURN jsonb_build_object('status', 'already_joined'); END IF;
  IF c.password_hash IS NULL OR c.password_hash <> crypt(coalesce(p_chat_password, ''), c.password_hash) THEN
    INSERT INTO public.private_chat_attempts (slug) VALUES (lower(p_slug));
    RETURN jsonb_build_object('status', 'wrong_chat_password'); END IF;
  IF array_length(c.allowed_emails, 1) IS NOT NULL AND NOT (v_email = ANY (c.allowed_emails)) THEN RETURN jsonb_build_object('status', 'not_allowed'); END IF;
  IF (SELECT count(*) FROM public.private_chat_members WHERE chat_id = c.id) >= 50 THEN RETURN jsonb_build_object('status', 'full'); END IF;
  INSERT INTO public.private_chat_members (chat_id, email, password_hash, name) VALUES (c.id, v_email, crypt(p_own_password, gen_salt('bf')), left(trim(p_name), 40));
  RETURN jsonb_build_object('status', 'ok');
END $$;

-- Admin overview: who created each chat, when, who is in it and how long each person has spent. No message text.
CREATE OR REPLACE FUNCTION public.chat_admin_list() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_allowed'; END IF;
  RETURN COALESCE((SELECT jsonb_agg(r ORDER BY r.created_at DESC) FROM (
    SELECT c.slug, c.created_at,
      (SELECT p.email FROM public.profiles p WHERE p.user_id = c.creator_id LIMIT 1) AS creator_email,
      (SELECT p.full_name FROM public.profiles p WHERE p.user_id = c.creator_id LIMIT 1) AS creator_name,
      (SELECT COALESCE(jsonb_agg(jsonb_build_object('email', u.e,
          'name', COALESCE((SELECT m.name FROM public.private_chat_members m WHERE m.chat_id = c.id AND m.email = u.e),
                           (SELECT x.sender_name FROM public.private_chat_messages x WHERE x.chat_id = c.id AND x.sender_email = u.e ORDER BY x.id DESC LIMIT 1)),
          'seconds', COALESCE(a.seconds, 0), 'first_seen', a.first_seen, 'last_seen', a.last_seen, 'joined', EXISTS (SELECT 1 FROM public.private_chat_members m WHERE m.chat_id = c.id AND m.email = u.e)) ORDER BY COALESCE(a.seconds, 0) DESC), '[]'::jsonb)
         FROM (SELECT m.email AS e FROM public.private_chat_members m WHERE m.chat_id = c.id
               UNION SELECT unnest(c.allowed_emails) UNION SELECT y.email FROM public.private_chat_activity y WHERE y.chat_id = c.id) u
         LEFT JOIN public.private_chat_activity a ON a.chat_id = c.id AND a.email = u.e) AS people,
      c.blocked_emails AS removed,
      (SELECT count(*) FROM public.private_chat_messages x WHERE x.chat_id = c.id) AS messages,
      (SELECT max(x.created_at) FROM public.private_chat_messages x WHERE x.chat_id = c.id) AS last_message_at
    FROM public.private_chats c) r), '[]'::jsonb);
END $$;

REVOKE ALL ON FUNCTION public.chat_feature_ok(), public.chat_create(text, text, text[]), public.chat_open(text, text, text),
  public.chat_messages(text, text, text, bigint), public.chat_send(text, text, text, text, text), public.chat_members(text),
  public.chat_set_member(text, text, text), public.chat_remove_member(text, text), public.chat_admin_list(),
  public.chat_join(text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.chat_feature_ok(), public.chat_open(text, text, text), public.chat_messages(text, text, text, bigint),
  public.chat_send(text, text, text, text, text), public.chat_join(text, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_create(text, text, text[]), public.chat_members(text), public.chat_set_member(text, text, text),
  public.chat_remove_member(text, text), public.chat_admin_list() TO authenticated;
