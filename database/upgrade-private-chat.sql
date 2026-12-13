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
      COALESCE((SELECT p.email FROM public.profiles p WHERE p.user_id = c.creator_id LIMIT 1), c.creator_email) AS creator_email,
      COALESCE((SELECT p.full_name FROM public.profiles p WHERE p.user_id = c.creator_id LIMIT 1), (SELECT m.name FROM public.private_chat_members m WHERE m.chat_id = c.id AND m.email = c.creator_email)) AS creator_name,
      (SELECT COALESCE(jsonb_agg(jsonb_build_object('email', u.e,
          'name', COALESCE((SELECT m.name FROM public.private_chat_members m WHERE m.chat_id = c.id AND m.email = u.e),
                           (SELECT x.sender_name FROM public.private_chat_messages x WHERE x.chat_id = c.id AND x.sender_email = u.e ORDER BY x.id DESC LIMIT 1),
                           (SELECT p.full_name FROM public.profiles p WHERE lower(p.email) = u.e LIMIT 1)),
          'seconds', COALESCE(a.seconds, 0), 'first_seen', a.first_seen, 'last_seen', a.last_seen, 'joined', EXISTS (SELECT 1 FROM public.private_chat_members m WHERE m.chat_id = c.id AND m.email = u.e),
          'joined_at', (SELECT m.created_at FROM public.private_chat_members m WHERE m.chat_id = c.id AND m.email = u.e),
          'is_creator', u.e = COALESCE((SELECT lower(p.email) FROM public.profiles p WHERE p.user_id = c.creator_id LIMIT 1), c.creator_email)) ORDER BY COALESCE(a.seconds, 0) DESC), '[]'::jsonb)
         FROM (SELECT m.email AS e FROM public.private_chat_members m WHERE m.chat_id = c.id
               UNION SELECT unnest(c.allowed_emails) UNION SELECT y.email FROM public.private_chat_activity y WHERE y.chat_id = c.id
               UNION SELECT lower(p.email) FROM public.profiles p WHERE p.user_id = c.creator_id AND p.email IS NOT NULL
               UNION SELECT c.creator_email WHERE c.creator_email IS NOT NULL) u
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


-- ================= Private chat v2: emoji, GIFs, images, PDFs, replies, reactions, live view for admins =================
-- Safe to run more than once. Files are stored inside the database and can only be read through the functions below.
DROP FUNCTION IF EXISTS public.chat_send(text, text, text, text, text);
DROP FUNCTION IF EXISTS public.chat_messages(text, text, text, bigint);

ALTER TABLE public.private_chat_messages ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'text';
ALTER TABLE public.private_chat_messages ADD COLUMN IF NOT EXISTS attachment jsonb;
ALTER TABLE public.private_chat_messages ADD COLUMN IF NOT EXISTS reply_to bigint;
ALTER TABLE public.private_chat_messages ADD COLUMN IF NOT EXISTS reactions jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.private_chat_messages ADD COLUMN IF NOT EXISTS deleted boolean NOT NULL DEFAULT false;
ALTER TABLE public.private_chat_messages ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.private_chat_messages ADD COLUMN IF NOT EXISTS pinned boolean NOT NULL DEFAULT false;
ALTER TABLE public.private_chat_messages ADD COLUMN IF NOT EXISTS edited boolean NOT NULL DEFAULT false;
ALTER TABLE public.private_chat_activity ADD COLUMN IF NOT EXISTS typing_until timestamptz;

CREATE TABLE IF NOT EXISTS public.private_chat_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id uuid NOT NULL REFERENCES public.private_chats(id) ON DELETE CASCADE,
  uploader_email text NOT NULL,
  name text NOT NULL,
  mime text NOT NULL,
  size integer NOT NULL,
  data text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS private_chat_files_chat_idx ON public.private_chat_files (chat_id, created_at);
ALTER TABLE public.private_chat_files ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.private_chat_files FROM anon, authenticated;
GRANT ALL ON public.private_chat_files TO service_role;

CREATE OR REPLACE FUNCTION public.chat_person_name(p_chat uuid, p_email text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    (SELECT m.name FROM public.private_chat_members m WHERE m.chat_id = p_chat AND m.email = p_email AND m.name IS NOT NULL),
    (SELECT x.sender_name FROM public.private_chat_messages x WHERE x.chat_id = p_chat AND x.sender_email = p_email ORDER BY x.id DESC LIMIT 1),
    split_part(p_email, '@', 1));
$$;
REVOKE ALL ON FUNCTION public.chat_person_name(uuid, text) FROM PUBLIC, anon, authenticated;

-- Reading messages also marks the person as online, adds up their time, and returns who is online / typing and any
-- older messages that changed (reactions, deletions) since the last check.
CREATE OR REPLACE FUNCTION public.chat_messages(p_slug text, p_password text, p_email text, p_after bigint DEFAULT 0, p_since timestamptz DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a record; v jsonb; ch jsonb := '[]'::jsonb; onl jsonb; typ jsonb; v_me text := lower(trim(p_email));
BEGIN
  SELECT * INTO a FROM public.chat_auth(p_slug, p_password, p_email);
  IF a.status <> 'ok' THEN RETURN jsonb_build_object('status', a.status); END IF;
  INSERT INTO public.private_chat_activity (chat_id, email, seconds) VALUES (a.chat_id, v_me, 0)
  ON CONFLICT (chat_id, email) DO UPDATE SET
    seconds = private_chat_activity.seconds + CASE WHEN now() - private_chat_activity.last_seen <= interval '20 seconds'
      THEN LEAST(extract(epoch FROM now() - private_chat_activity.last_seen)::int, 20) ELSE 0 END,
    last_seen = now();
  SELECT COALESCE(jsonb_agg(m ORDER BY m.id), '[]'::jsonb) INTO v FROM (
    SELECT id, sender_name AS name, sender_email AS email, body, created_at AS at, kind, attachment, reply_to, reactions, deleted, pinned, edited
    FROM public.private_chat_messages WHERE chat_id = a.chat_id AND id > COALESCE(p_after, 0) ORDER BY id DESC LIMIT 200) m;
  IF p_since IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(m ORDER BY m.id), '[]'::jsonb) INTO ch FROM (
      SELECT id, sender_name AS name, sender_email AS email, body, created_at AS at, kind, attachment, reply_to, reactions, deleted, pinned, edited
      FROM public.private_chat_messages WHERE chat_id = a.chat_id AND id <= COALESCE(p_after, 0) AND updated_at > p_since ORDER BY id DESC LIMIT 100) m;
  END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object('email', y.email, 'name', public.chat_person_name(a.chat_id, y.email))), '[]'::jsonb) INTO onl
    FROM public.private_chat_activity y WHERE y.chat_id = a.chat_id AND y.last_seen > now() - interval '15 seconds';
  SELECT COALESCE(jsonb_agg(public.chat_person_name(a.chat_id, y.email)), '[]'::jsonb) INTO typ
    FROM public.private_chat_activity y WHERE y.chat_id = a.chat_id AND y.typing_until > now() AND y.email <> v_me;
  RETURN jsonb_build_object('status', 'ok', 'messages', v, 'changed', ch, 'online', onl, 'typing', typ, 'now', now());
END $$;

CREATE OR REPLACE FUNCTION public.chat_upload(p_slug text, p_password text, p_email text, p_file_name text, p_mime text, p_data text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a record; v_me text := lower(trim(p_email)); v_id uuid;
BEGIN
  SELECT * INTO a FROM public.chat_auth(p_slug, p_password, p_email);
  IF a.status <> 'ok' THEN RETURN jsonb_build_object('status', a.status); END IF;
  IF p_mime NOT IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf') THEN RETURN jsonb_build_object('status', 'bad_file_type'); END IF;
  IF (p_mime = 'application/pdf' AND NOT public.chat_opt('pdfs')) OR (p_mime = 'image/gif' AND NOT public.chat_opt('gifs'))
     OR (p_mime IN ('image/jpeg', 'image/png', 'image/webp') AND NOT public.chat_opt('photos')) THEN RETURN jsonb_build_object('status', 'disabled'); END IF;
  IF p_data IS NULL OR length(p_data) < 20 OR length(p_data) > 3400000 THEN RETURN jsonb_build_object('status', 'file_too_big'); END IF;
  IF left(p_data, 4000) !~ '^[A-Za-z0-9+/=]+$' THEN RETURN jsonb_build_object('status', 'bad_file'); END IF;
  IF (SELECT count(*) FROM public.private_chat_files WHERE chat_id = a.chat_id AND uploader_email = v_me AND created_at > now() - interval '1 minute') >= 10 THEN
    RETURN jsonb_build_object('status', 'slow_down'); END IF;
  IF (SELECT COALESCE(sum(length(data)), 0) FROM public.private_chat_files WHERE chat_id = a.chat_id) + length(p_data) > 60000000 THEN
    RETURN jsonb_build_object('status', 'chat_files_full'); END IF;
  INSERT INTO public.private_chat_files (chat_id, uploader_email, name, mime, size, data)
  VALUES (a.chat_id, v_me, left(regexp_replace(coalesce(nullif(trim(p_file_name), ''), 'file'), '[^A-Za-z0-9 ._()-]', '_', 'g'), 80), p_mime, (length(p_data) * 3 / 4)::int, p_data)
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('status', 'ok', 'file_id', v_id);
END $$;

CREATE OR REPLACE FUNCTION public.chat_file(p_slug text, p_password text, p_email text, p_file_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a record; f record;
BEGIN
  SELECT * INTO a FROM public.chat_auth(p_slug, p_password, p_email);
  IF a.status <> 'ok' THEN RETURN jsonb_build_object('status', a.status); END IF;
  SELECT name, mime, data INTO f FROM public.private_chat_files WHERE id = p_file_id AND chat_id = a.chat_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'not_found'); END IF;
  RETURN jsonb_build_object('status', 'ok', 'name', f.name, 'mime', f.mime, 'data', f.data);
END $$;

CREATE OR REPLACE FUNCTION public.chat_send(p_slug text, p_password text, p_email text, p_name text, p_body text,
  p_kind text DEFAULT 'text', p_attachment jsonb DEFAULT NULL, p_reply_to bigint DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a record; v_body text := trim(coalesce(p_body, '')); v_kind text := coalesce(p_kind, 'text'); v_att jsonb := NULL; v_fid text; f record; v_id bigint; v_reply bigint := p_reply_to;
BEGIN
  SELECT * INTO a FROM public.chat_auth(p_slug, p_password, p_email);
  IF a.status <> 'ok' THEN RETURN jsonb_build_object('status', a.status); END IF;
  IF v_kind NOT IN ('text', 'image', 'file', 'gif') THEN RETURN jsonb_build_object('status', 'bad_message'); END IF;
  IF v_kind = 'text' AND (length(v_body) = 0 OR length(v_body) > 2000) THEN RETURN jsonb_build_object('status', 'bad_message'); END IF;
  IF v_kind <> 'text' AND length(v_body) > 500 THEN RETURN jsonb_build_object('status', 'bad_message'); END IF;
  IF (SELECT count(*) FROM public.private_chat_messages WHERE chat_id = a.chat_id AND sender_email = lower(trim(p_email)) AND created_at > now() - interval '1 minute') >= 30 THEN
    RETURN jsonb_build_object('status', 'slow_down'); END IF;
  IF (v_kind = 'gif' AND NOT public.chat_opt('gifs')) OR (v_kind = 'file' AND NOT public.chat_opt('pdfs')) THEN RETURN jsonb_build_object('status', 'disabled'); END IF;
  IF v_kind IN ('image', 'file') THEN
    v_fid := p_attachment->>'file_id';
    IF v_fid IS NULL OR v_fid !~ '^[0-9a-fA-F-]{36}$' THEN RETURN jsonb_build_object('status', 'bad_attachment'); END IF;
    SELECT id, name, mime, size INTO f FROM public.private_chat_files WHERE id = v_fid::uuid AND chat_id = a.chat_id;
    IF NOT FOUND OR (v_kind = 'image' AND f.mime NOT LIKE 'image/%') OR (v_kind = 'file' AND f.mime <> 'application/pdf') THEN RETURN jsonb_build_object('status', 'bad_attachment'); END IF;
    IF v_kind = 'image' AND ((f.mime = 'image/gif' AND NOT public.chat_opt('gifs')) OR (f.mime <> 'image/gif' AND NOT public.chat_opt('photos'))) THEN RETURN jsonb_build_object('status', 'disabled'); END IF;
    v_att := jsonb_build_object('file_id', f.id, 'name', f.name, 'mime', f.mime, 'size', f.size);
  ELSIF v_kind = 'gif' THEN
    IF coalesce(p_attachment->>'url', '') !~ '^https://(media[0-9]*|i)\.giphy\.com/[A-Za-z0-9_./%-]+$' THEN RETURN jsonb_build_object('status', 'bad_attachment'); END IF;
    v_att := jsonb_build_object('url', p_attachment->>'url');
  END IF;
  IF NOT public.chat_opt('replies') THEN v_reply := NULL; END IF;
  IF v_reply IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.private_chat_messages WHERE id = v_reply AND chat_id = a.chat_id) THEN v_reply := NULL; END IF;
  INSERT INTO public.private_chat_messages (chat_id, sender_name, sender_email, body, kind, attachment, reply_to)
  VALUES (a.chat_id, left(trim(coalesce(nullif(p_name, ''), split_part(p_email, '@', 1))), 40), lower(trim(p_email)), v_body, v_kind, v_att, v_reply)
  RETURNING id INTO v_id;
  UPDATE public.private_chat_activity SET typing_until = NULL WHERE chat_id = a.chat_id AND email = lower(trim(p_email));
  RETURN jsonb_build_object('status', 'ok', 'id', v_id);
END $$;

CREATE OR REPLACE FUNCTION public.chat_react(p_slug text, p_password text, p_email text, p_msg bigint, p_emoji text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a record; m record; v_me text := lower(trim(p_email)); v_list jsonb; v_new jsonb;
BEGIN
  SELECT * INTO a FROM public.chat_auth(p_slug, p_password, p_email);
  IF a.status <> 'ok' THEN RETURN jsonb_build_object('status', a.status); END IF;
  IF NOT public.chat_opt('reactions') THEN RETURN jsonb_build_object('status', 'disabled'); END IF;
  IF p_emoji IS NULL OR length(p_emoji) < 1 OR length(p_emoji) > 16 THEN RETURN jsonb_build_object('status', 'bad_message'); END IF;
  SELECT id, reactions INTO m FROM public.private_chat_messages WHERE id = p_msg AND chat_id = a.chat_id AND NOT deleted;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'bad_message'); END IF;
  v_list := COALESCE(m.reactions -> p_emoji, '[]'::jsonb);
  IF v_list ? v_me THEN
    v_list := COALESCE((SELECT jsonb_agg(x) FROM jsonb_array_elements_text(v_list) x WHERE x <> v_me), '[]'::jsonb);
  ELSE
    IF jsonb_array_length(v_list) = 0 AND (SELECT count(*) FROM jsonb_object_keys(m.reactions)) >= 12 THEN RETURN jsonb_build_object('status', 'bad_message'); END IF;
    v_list := v_list || to_jsonb(v_me);
  END IF;
  IF jsonb_array_length(v_list) = 0 THEN v_new := m.reactions - p_emoji; ELSE v_new := jsonb_set(m.reactions, ARRAY[p_emoji], v_list, true); END IF;
  UPDATE public.private_chat_messages SET reactions = v_new, updated_at = now() WHERE id = m.id;
  RETURN jsonb_build_object('status', 'ok');
END $$;

CREATE OR REPLACE FUNCTION public.chat_delete(p_slug text, p_password text, p_email text, p_msg bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a record;
BEGIN
  SELECT * INTO a FROM public.chat_auth(p_slug, p_password, p_email);
  IF a.status <> 'ok' THEN RETURN jsonb_build_object('status', a.status); END IF;
  IF NOT public.chat_opt('delete') THEN RETURN jsonb_build_object('status', 'disabled'); END IF;
  UPDATE public.private_chat_messages SET deleted = true, body = '', attachment = NULL, reactions = '{}'::jsonb, updated_at = now()
   WHERE id = p_msg AND chat_id = a.chat_id AND sender_email = lower(trim(p_email));
  RETURN jsonb_build_object('status', 'ok');
END $$;

CREATE OR REPLACE FUNCTION public.chat_typing(p_slug text, p_password text, p_email text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a record;
BEGIN
  SELECT * INTO a FROM public.chat_auth(p_slug, p_password, p_email);
  IF a.status <> 'ok' THEN RETURN jsonb_build_object('status', a.status); END IF;
  UPDATE public.private_chat_activity SET typing_until = now() + interval '5 seconds' WHERE chat_id = a.chat_id AND email = lower(trim(p_email));
  RETURN jsonb_build_object('status', 'ok');
END $$;

-- Admin: live overview. Shows who created chats, who joined, who is online right now and what is happening.
-- The live view of a chat (chat_admin_messages) is read-only, and chat pages tell people that the site admin can monitor chats.
CREATE OR REPLACE FUNCTION public.chat_admin_live() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_allowed'; END IF;
  RETURN jsonb_build_object('now', now(),
    'chats', COALESCE((SELECT jsonb_agg(r) FROM (
      SELECT c.slug, c.created_at,
        COALESCE((SELECT jsonb_agg(jsonb_build_object('email', y.email, 'name', public.chat_person_name(c.id, y.email), 'last_seen', y.last_seen))
                  FROM public.private_chat_activity y WHERE y.chat_id = c.id AND y.last_seen > now() - interval '20 seconds'), '[]'::jsonb) AS online,
        (SELECT count(*) FROM public.private_chat_messages x WHERE x.chat_id = c.id AND x.created_at > now() - interval '24 hours') AS messages_24h,
        (SELECT max(x.created_at) FROM public.private_chat_messages x WHERE x.chat_id = c.id) AS last_message_at
      FROM public.private_chats c
      ORDER BY COALESCE((SELECT max(x.created_at) FROM public.private_chat_messages x WHERE x.chat_id = c.id), c.created_at) DESC LIMIT 60) r), '[]'::jsonb),
    'events', COALESCE((SELECT jsonb_agg(e ORDER BY e.at DESC) FROM (
      SELECT * FROM (
        SELECT c.created_at AS at, 'created'::text AS type, c.slug AS slug, COALESCE(p.full_name, p.email, c.creator_email, 'someone') AS who, COALESCE(p.email, c.creator_email) AS email, NULL::text AS detail
          FROM public.private_chats c LEFT JOIN public.profiles p ON p.user_id = c.creator_id
        UNION ALL
        SELECT m.created_at, 'joined', c.slug, COALESCE(m.name, split_part(m.email, '@', 1)), m.email, NULL::text
          FROM public.private_chat_members m JOIN public.private_chats c ON c.id = m.chat_id
        UNION ALL
        SELECT x.created_at, 'message', c.slug, x.sender_name, x.sender_email, x.kind
          FROM public.private_chat_messages x JOIN public.private_chats c ON c.id = x.chat_id
      ) u ORDER BY at DESC LIMIT 60) e), '[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.chat_admin_messages(p_slug text, p_after bigint DEFAULT 0, p_since timestamptz DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.private_chats; v jsonb; ch jsonb := '[]'::jsonb; onl jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_allowed'; END IF;
  SELECT * INTO c FROM public.private_chats WHERE slug = lower(p_slug);
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'not_found'); END IF;
  SELECT COALESCE(jsonb_agg(m ORDER BY m.id), '[]'::jsonb) INTO v FROM (
    SELECT id, sender_name AS name, sender_email AS email, body, created_at AS at, kind, attachment, reply_to, reactions, deleted, pinned, edited
    FROM public.private_chat_messages WHERE chat_id = c.id AND id > COALESCE(p_after, 0) ORDER BY id DESC LIMIT 200) m;
  IF p_since IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(m ORDER BY m.id), '[]'::jsonb) INTO ch FROM (
      SELECT id, sender_name AS name, sender_email AS email, body, created_at AS at, kind, attachment, reply_to, reactions, deleted, pinned, edited
      FROM public.private_chat_messages WHERE chat_id = c.id AND id <= COALESCE(p_after, 0) AND updated_at > p_since ORDER BY id DESC LIMIT 100) m;
  END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object('email', y.email, 'name', public.chat_person_name(c.id, y.email))), '[]'::jsonb) INTO onl
    FROM public.private_chat_activity y WHERE y.chat_id = c.id AND y.last_seen > now() - interval '20 seconds';
  RETURN jsonb_build_object('status', 'ok', 'messages', v, 'changed', ch, 'online', onl, 'now', now());
END $$;

CREATE OR REPLACE FUNCTION public.chat_admin_file(p_file_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE f record;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_allowed'; END IF;
  SELECT name, mime, data INTO f FROM public.private_chat_files WHERE id = p_file_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'not_found'); END IF;
  RETURN jsonb_build_object('status', 'ok', 'name', f.name, 'mime', f.mime, 'data', f.data);
END $$;

REVOKE ALL ON FUNCTION public.chat_messages(text, text, text, bigint, timestamptz), public.chat_upload(text, text, text, text, text, text),
  public.chat_file(text, text, text, uuid), public.chat_send(text, text, text, text, text, text, jsonb, bigint),
  public.chat_react(text, text, text, bigint, text), public.chat_delete(text, text, text, bigint), public.chat_typing(text, text, text),
  public.chat_admin_live(), public.chat_admin_messages(text, bigint, timestamptz), public.chat_admin_file(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.chat_messages(text, text, text, bigint, timestamptz), public.chat_upload(text, text, text, text, text, text),
  public.chat_file(text, text, text, uuid), public.chat_send(text, text, text, text, text, text, jsonb, bigint),
  public.chat_react(text, text, text, bigint, text), public.chat_delete(text, text, text, bigint), public.chat_typing(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_admin_live(), public.chat_admin_messages(text, bigint, timestamptz), public.chat_admin_file(uuid) TO authenticated;


-- Everyone in a chat with when they were last seen (shown when someone taps the chat name).
CREATE OR REPLACE FUNCTION public.chat_people(p_slug text, p_password text, p_email text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a record;
BEGIN
  SELECT * INTO a FROM public.chat_auth(p_slug, p_password, p_email);
  IF a.status <> 'ok' THEN RETURN jsonb_build_object('status', a.status); END IF;
  RETURN jsonb_build_object('status', 'ok', 'now', now(), 'people', COALESCE((SELECT jsonb_agg(r ORDER BY r.online DESC, r.last_seen DESC NULLS LAST) FROM (
    SELECT u.e AS email, public.chat_person_name(a.chat_id, u.e) AS name, y.last_seen, COALESCE(y.last_seen > now() - interval '15 seconds', false) AS online
    FROM (SELECT m.email AS e FROM public.private_chat_members m WHERE m.chat_id = a.chat_id
          UNION SELECT z.email FROM public.private_chat_activity z WHERE z.chat_id = a.chat_id
          UNION SELECT x.sender_email FROM public.private_chat_messages x WHERE x.chat_id = a.chat_id) u
    LEFT JOIN public.private_chat_activity y ON y.chat_id = a.chat_id AND y.email = u.e) r), '[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.chat_people(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.chat_people(text, text, text) TO anon, authenticated;


-- ================= Chat v3: admin switches, channels created from inside a chat, owner tools =================
ALTER TABLE public.private_chats ALTER COLUMN creator_id DROP NOT NULL;
ALTER TABLE public.private_chats ADD COLUMN IF NOT EXISTS creator_email text;

-- Admin on/off switches live in site_settings key 'chat_options'. A missing switch means ON.
CREATE OR REPLACE FUNCTION public.chat_opt(p_key text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT (value ->> p_key)::boolean FROM public.site_settings WHERE key = 'chat_options'), true);
$$;
CREATE OR REPLACE FUNCTION public.chat_is_owner(p_chat uuid, p_email text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.private_chats c WHERE c.id = p_chat AND (
    c.creator_email = lower(trim(p_email))
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = c.creator_id AND lower(p.email) = lower(trim(p_email)))));
$$;
REVOKE ALL ON FUNCTION public.chat_opt(text), public.chat_is_owner(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_opt(text) TO anon, authenticated;

-- A person already inside one chat makes a NEW chat (no site account needed). They become its owner and keep the same password.
CREATE OR REPLACE FUNCTION public.chat_create_from(p_slug text, p_password text, p_email text, p_new_name text, p_new_password text, p_allowed text[] DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a record; v_me text := lower(trim(p_email)); v_slug text := lower(trim(coalesce(p_new_name, ''))); v_allowed text[]; v_id uuid; v_name text;
BEGIN
  SELECT * INTO a FROM public.chat_auth(p_slug, p_password, p_email);
  IF a.status <> 'ok' THEN RETURN jsonb_build_object('status', a.status); END IF;
  IF NOT public.chat_opt('create_channels') THEN RETURN jsonb_build_object('status', 'disabled'); END IF;
  IF v_slug !~ '^[a-z0-9][a-z0-9-]{2,29}$' THEN RETURN jsonb_build_object('status', 'bad_chat_name'); END IF;
  IF length(coalesce(p_new_password, '')) < 6 OR length(p_new_password) > 72 THEN RETURN jsonb_build_object('status', 'bad_chat_password'); END IF;
  IF (SELECT count(*) FROM public.private_chats WHERE creator_email = v_me) >= 20 THEN RETURN jsonb_build_object('status', 'too_many'); END IF;
  IF EXISTS (SELECT 1 FROM public.private_chats WHERE slug = v_slug) THEN RETURN jsonb_build_object('status', 'name_taken'); END IF;
  SELECT COALESCE(array_agg(DISTINCT lower(trim(e))), '{}') INTO v_allowed FROM unnest(coalesce(p_allowed, '{}')) e WHERE trim(e) <> '';
  IF array_length(v_allowed, 1) IS NOT NULL AND NOT (v_me = ANY (v_allowed)) THEN v_allowed := v_allowed || v_me; END IF;
  v_name := public.chat_person_name(a.chat_id, v_me);
  INSERT INTO public.private_chats (slug, title, password_hash, allowed_emails, creator_id, creator_email)
  VALUES (v_slug, v_slug, crypt(p_new_password, gen_salt('bf')), v_allowed, NULL, v_me) RETURNING id INTO v_id;
  INSERT INTO public.private_chat_members (chat_id, email, password_hash, name) VALUES (v_id, v_me, crypt(p_password, gen_salt('bf')), v_name);
  RETURN jsonb_build_object('status', 'ok', 'slug', v_slug);
END $$;

-- Owner tools, used from inside the chat.
CREATE OR REPLACE FUNCTION public.chat_owner_info(p_slug text, p_password text, p_email text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a record;
BEGIN
  SELECT * INTO a FROM public.chat_auth(p_slug, p_password, p_email);
  IF a.status <> 'ok' THEN RETURN jsonb_build_object('status', a.status); END IF;
  IF NOT public.chat_opt('manage_people') OR NOT public.chat_is_owner(a.chat_id, p_email) THEN RETURN jsonb_build_object('status', 'ok', 'owner', false); END IF;
  RETURN jsonb_build_object('status', 'ok', 'owner', true,
    'members', COALESCE((SELECT jsonb_agg(jsonb_build_object('email', m.email, 'name', m.name) ORDER BY m.created_at) FROM public.private_chat_members m WHERE m.chat_id = a.chat_id), '[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.chat_owner_add(p_slug text, p_password text, p_email text, p_new_email text, p_new_name text, p_new_password text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a record; v_new text := lower(trim(coalesce(p_new_email, '')));
BEGIN
  SELECT * INTO a FROM public.chat_auth(p_slug, p_password, p_email);
  IF a.status <> 'ok' THEN RETURN jsonb_build_object('status', a.status); END IF;
  IF NOT public.chat_opt('manage_people') THEN RETURN jsonb_build_object('status', 'disabled'); END IF;
  IF NOT public.chat_is_owner(a.chat_id, p_email) THEN RETURN jsonb_build_object('status', 'not_owner'); END IF;
  IF v_new !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RETURN jsonb_build_object('status', 'bad_email'); END IF;
  IF length(coalesce(p_new_password, '')) < 6 OR length(p_new_password) > 72 THEN RETURN jsonb_build_object('status', 'bad_password'); END IF;
  IF length(trim(coalesce(p_new_name, ''))) < 1 THEN RETURN jsonb_build_object('status', 'bad_name'); END IF;
  IF (SELECT count(*) FROM public.private_chat_members WHERE chat_id = a.chat_id) >= 50
     AND NOT EXISTS (SELECT 1 FROM public.private_chat_members WHERE chat_id = a.chat_id AND email = v_new) THEN RETURN jsonb_build_object('status', 'full'); END IF;
  UPDATE public.private_chats SET blocked_emails = array_remove(blocked_emails, v_new) WHERE id = a.chat_id;
  INSERT INTO public.private_chat_members (chat_id, email, password_hash, name) VALUES (a.chat_id, v_new, crypt(p_new_password, gen_salt('bf')), left(trim(p_new_name), 40))
  ON CONFLICT (chat_id, email) DO UPDATE SET password_hash = excluded.password_hash, name = excluded.name;
  RETURN jsonb_build_object('status', 'ok');
END $$;

CREATE OR REPLACE FUNCTION public.chat_owner_remove(p_slug text, p_password text, p_email text, p_target text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a record; v_t text := lower(trim(coalesce(p_target, '')));
BEGIN
  SELECT * INTO a FROM public.chat_auth(p_slug, p_password, p_email);
  IF a.status <> 'ok' THEN RETURN jsonb_build_object('status', a.status); END IF;
  IF NOT public.chat_opt('manage_people') THEN RETURN jsonb_build_object('status', 'disabled'); END IF;
  IF NOT public.chat_is_owner(a.chat_id, p_email) THEN RETURN jsonb_build_object('status', 'not_owner'); END IF;
  IF v_t = lower(trim(p_email)) OR public.chat_is_owner(a.chat_id, v_t) THEN RETURN jsonb_build_object('status', 'bad_message'); END IF;
  DELETE FROM public.private_chat_members WHERE chat_id = a.chat_id AND email = v_t;
  UPDATE public.private_chats SET blocked_emails = (SELECT COALESCE(array_agg(DISTINCT x), '{}') FROM unnest(blocked_emails || v_t) x),
    allowed_emails = array_remove(allowed_emails, v_t) WHERE id = a.chat_id;
  RETURN jsonb_build_object('status', 'ok');
END $$;

CREATE OR REPLACE FUNCTION public.chat_owner_password(p_slug text, p_password text, p_email text, p_new_password text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a record;
BEGIN
  SELECT * INTO a FROM public.chat_auth(p_slug, p_password, p_email);
  IF a.status <> 'ok' THEN RETURN jsonb_build_object('status', a.status); END IF;
  IF NOT public.chat_opt('manage_people') THEN RETURN jsonb_build_object('status', 'disabled'); END IF;
  IF NOT public.chat_is_owner(a.chat_id, p_email) THEN RETURN jsonb_build_object('status', 'not_owner'); END IF;
  IF length(coalesce(p_new_password, '')) < 6 OR length(p_new_password) > 72 THEN RETURN jsonb_build_object('status', 'bad_password'); END IF;
  UPDATE public.private_chats SET password_hash = crypt(p_new_password, gen_salt('bf')) WHERE id = a.chat_id;
  RETURN jsonb_build_object('status', 'ok');
END $$;

REVOKE ALL ON FUNCTION public.chat_create_from(text, text, text, text, text, text[]), public.chat_owner_info(text, text, text),
  public.chat_owner_add(text, text, text, text, text, text), public.chat_owner_remove(text, text, text, text), public.chat_owner_password(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.chat_create_from(text, text, text, text, text, text[]), public.chat_owner_info(text, text, text),
  public.chat_owner_add(text, text, text, text, text, text), public.chat_owner_remove(text, text, text, text), public.chat_owner_password(text, text, text, text) TO anon, authenticated;


-- ================= Chat v4: pin and edit messages =================
-- The chat owner pins a message to the top. People can edit their own text messages.
CREATE OR REPLACE FUNCTION public.chat_pin(p_slug text, p_password text, p_email text, p_msg bigint, p_pin boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a record;
BEGIN
  SELECT * INTO a FROM public.chat_auth(p_slug, p_password, p_email);
  IF a.status <> 'ok' THEN RETURN jsonb_build_object('status', a.status); END IF;
  IF NOT public.chat_opt('pins') THEN RETURN jsonb_build_object('status', 'disabled'); END IF;
  IF NOT public.chat_is_owner(a.chat_id, p_email) THEN RETURN jsonb_build_object('status', 'not_owner'); END IF;
  IF p_pin THEN UPDATE public.private_chat_messages SET pinned = false, updated_at = now() WHERE chat_id = a.chat_id AND pinned AND id <> p_msg; END IF;
  UPDATE public.private_chat_messages SET pinned = coalesce(p_pin, false), updated_at = now() WHERE id = p_msg AND chat_id = a.chat_id AND NOT deleted;
  RETURN jsonb_build_object('status', 'ok');
END $$;

CREATE OR REPLACE FUNCTION public.chat_edit(p_slug text, p_password text, p_email text, p_msg bigint, p_body text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a record; v_body text := trim(coalesce(p_body, ''));
BEGIN
  SELECT * INTO a FROM public.chat_auth(p_slug, p_password, p_email);
  IF a.status <> 'ok' THEN RETURN jsonb_build_object('status', a.status); END IF;
  IF NOT public.chat_opt('edit') THEN RETURN jsonb_build_object('status', 'disabled'); END IF;
  IF length(v_body) = 0 OR length(v_body) > 2000 THEN RETURN jsonb_build_object('status', 'bad_message'); END IF;
  UPDATE public.private_chat_messages SET body = v_body, edited = true, updated_at = now()
   WHERE id = p_msg AND chat_id = a.chat_id AND sender_email = lower(trim(p_email)) AND kind = 'text' AND NOT deleted AND created_at > now() - interval '1 day';
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'bad_message'); END IF;
  RETURN jsonb_build_object('status', 'ok');
END $$;

REVOKE ALL ON FUNCTION public.chat_pin(text, text, text, bigint, boolean), public.chat_edit(text, text, text, bigint, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.chat_pin(text, text, text, bigint, boolean), public.chat_edit(text, text, text, bigint, text) TO anon, authenticated;
