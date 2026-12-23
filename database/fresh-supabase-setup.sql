-- =====================================================================
-- JobPortalFree + CodeXam  |  FRESH SUPABASE DATABASE SETUP  (step 1 of 3)
--
-- HOW TO USE
--   Supabase dashboard -> SQL Editor -> New query -> paste this whole file -> Run.
--   Then run database/seed-data.sql (step 2) and, optionally,
--   database/sample-jobs.sql (step 3).
--
-- Safe to run more than once. It creates every table, function, trigger,
-- row-level-security policy and the three storage buckets the app uses.
-- (Same schema as drizzle/migrations/0001_full_app_schema.sql, plus the
-- storage buckets, which the original migrations never created.)
-- =====================================================================

-- =====================================================================
-- JobPortalFree + CodeXam: full schema for a Supabase (Postgres) database
-- (same as database/upgrade-existing-database.sql, minus the old-data steps).
-- =====================================================================

-- 1) Reset access rules so they exactly match this version of the app.
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT schemaname, tablename, policyname FROM pg_policies WHERE schemaname = 'public' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
  FOR r IN SELECT policyname FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname IN (
    'users upload own resume','users update own resume','read own resume or staff','staff upload templates','read templates',
    'Exam clients upload recordings','Staff read exam recordings','Staff delete exam recordings') LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', r.policyname);
  END LOOP;
END $$;

-- 2) Tables, functions and access rules (same as the app's schema).
CREATE TABLE IF NOT EXISTS public.questions (id text PRIMARY KEY, title text NOT NULL DEFAULT '', description text DEFAULT '', difficulty text DEFAULT 'easy', default_public_count int DEFAULT 2, default_private_count int DEFAULT 3, languages jsonb DEFAULT '[]', time_limit int DEFAULT 2, max_marks int DEFAULT 10, sample_count int DEFAULT 3, sort_order int DEFAULT 0, public_test_cases jsonb DEFAULT '[]', private_test_cases jsonb DEFAULT '[]', created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS public.students (id text PRIMARY KEY, name text DEFAULT '', email text NOT NULL, is_blocked boolean DEFAULT false, tab_switch_count int DEFAULT 0, max_tab_switches int DEFAULT 3, exam_status text DEFAULT 'not_started', assigned_questions jsonb DEFAULT '[]', retake_exam_ids jsonb DEFAULT '[]', show_results text DEFAULT 'default', created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS public.submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id text NOT NULL, question_id text NOT NULL, language text, code text, passed_public int DEFAULT 0, total_public int DEFAULT 0, passed_private int DEFAULT 0, total_private int DEFAULT 0, submitted_at timestamptz DEFAULT now(), public_results jsonb DEFAULT '[]', private_results jsonb DEFAULT '[]', marks numeric DEFAULT 0, max_marks numeric DEFAULT 10);
CREATE TABLE IF NOT EXISTS public.exams (id text PRIMARY KEY, title text DEFAULT '', description text DEFAULT '', question_ids jsonb DEFAULT '[]', mcq_ids jsonb DEFAULT '[]', writing_ids jsonb DEFAULT '[]', fib_ids jsonb DEFAULT '[]', section_names jsonb, assigned_student_ids jsonb DEFAULT '[]', status text DEFAULT 'draft', scheduled_at timestamptz, started_at timestamptz, ended_at timestamptz, is_timed boolean DEFAULT false, start_buffer_minutes int DEFAULT 10, exam_duration_minutes int DEFAULT 60, allow_copy_paste boolean DEFAULT true, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS public.mcq_questions (id text PRIMARY KEY, question text DEFAULT '', options jsonb DEFAULT '[]', correct_index int DEFAULT 0, category text, difficulty text, marks numeric DEFAULT 1, explanation text, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS public.mcq_submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id text, exam_id text, mcq_id text, selected_index int, is_correct boolean, marks_awarded numeric DEFAULT 0, submitted_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS public.writing_questions (id text PRIMARY KEY, title text, prompt text, min_words int DEFAULT 0, max_words int DEFAULT 500, marks numeric DEFAULT 10, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS public.writing_submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id text, exam_id text, writing_id text, answer_text text, word_count int DEFAULT 0, marks_awarded numeric DEFAULT 0, max_marks numeric DEFAULT 0, submitted_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS public.fib_questions (id text PRIMARY KEY, sentence text, answers jsonb DEFAULT '[]', case_sensitive boolean DEFAULT false, marks numeric DEFAULT 1, difficulty text, explanation text, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS public.fib_submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id text, exam_id text, fib_id text, answers jsonb DEFAULT '[]', is_correct boolean, marks_awarded numeric DEFAULT 0, max_marks numeric DEFAULT 0, submitted_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS public.exam_feedback (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id text, exam_id text, rating int, comments text, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS public.reevaluation_requests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id text, student_name text, exam_id text, question_id text, question_type text, reason text, status text DEFAULT 'pending', admin_response text, resolved_at timestamptz, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS public.admin_notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), message text, target text DEFAULT 'all', target_student_ids jsonb DEFAULT '[]', duration_seconds int, expires_at timestamptz, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS public.registrations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, email text, phone text DEFAULT '', notes text DEFAULT '', status text DEFAULT 'pending', approved_at timestamptz, approved_student_id text, link_id text, link_title text, answers jsonb DEFAULT '{}', created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS public.codexam_settings (key text PRIMARY KEY, value jsonb, updated_at timestamptz DEFAULT now());
ALTER TABLE public.registrations ADD COLUMN IF NOT EXISTS client_id text UNIQUE;

DO $$ BEGIN CREATE TYPE public.app_role AS ENUM ('admin','subadmin','student'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE TABLE IF NOT EXISTS public.user_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, role public.app_role NOT NULL, UNIQUE(user_id, role));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_roles TO authenticated; GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.site_settings (key text PRIMARY KEY, value jsonb, updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.site_settings TO anon; GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_settings TO authenticated; GRANT ALL ON public.site_settings TO service_role;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.admin_login_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  session_id uuid NOT NULL UNIQUE,
  email text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','denied')),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);
GRANT SELECT ON public.admin_login_approvals TO authenticated;
GRANT ALL ON public.admin_login_approvals TO service_role;
ALTER TABLE public.admin_login_approvals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own approval" ON public.admin_login_approvals FOR SELECT TO authenticated
USING (user_id = auth.uid() AND session_id::text = auth.jwt()->>'session_id');

CREATE OR REPLACE FUNCTION public.admin_approval_identity() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('admin','subadmin'))
$$;
REVOKE ALL ON FUNCTION public.admin_approval_identity() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_approval_identity() TO authenticated;

-- Server access without the secret server key: the website's server sends the
-- CRON_SECRET in a private header; only its fingerprint is stored here. A signed-in
-- admin links it automatically (Admin Controls). It gives the server staff access only.
CREATE TABLE IF NOT EXISTS public.server_access (
  key_hash text PRIMARY KEY,
  label text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.server_access FROM anon, authenticated;
GRANT ALL ON public.server_access TO service_role;
ALTER TABLE public.server_access ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.server_request() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(length(h.k) >= 16 AND EXISTS (
    SELECT 1 FROM public.server_access a WHERE a.key_hash = encode(sha256(convert_to(h.k, 'UTF8')), 'hex')
  ), false)
  FROM (SELECT NULLIF(current_setting('request.headers', true), '')::json->>'x-server-key' AS k) h
$$;
REVOKE ALL ON FUNCTION public.server_request() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.server_request() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_session_is_approved() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT COALESCE((SELECT (value->>'enabled')::boolean FROM public.site_settings WHERE key = 'admin_login_approval'), false)
    OR EXISTS (SELECT 1 FROM public.admin_login_approvals
      WHERE user_id = auth.uid() AND session_id::text = auth.jwt()->>'session_id' AND status = 'approved')
$$;
REVOKE ALL ON FUNCTION public.admin_session_is_approved() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_session_is_approved() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (_user_id IS NULL AND _role IN ('admin','subadmin') AND public.server_request())
    OR (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
    AND (_role NOT IN ('admin','subadmin') OR (_user_id = auth.uid() AND public.admin_session_is_approved())))
$$;
CREATE OR REPLACE FUNCTION public.is_staff(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (_user_id IS NULL AND public.server_request())
    OR (_user_id = auth.uid() AND public.admin_session_is_approved()
    AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin','subadmin')))
$$;

CREATE OR REPLACE FUNCTION public.preserve_approval_settings_session() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.key = 'admin_login_approval' AND COALESCE((NEW.value->>'enabled')::boolean,false)
    AND auth.uid() IS NOT NULL AND public.admin_approval_identity() THEN
    INSERT INTO public.admin_login_approvals(user_id,session_id,email,status,token_hash,expires_at,decided_at)
    VALUES(auth.uid(),(auth.jwt()->>'session_id')::uuid,COALESCE(auth.jwt()->>'email',''),
      'approved',gen_random_uuid()::text || gen_random_uuid()::text,now(),now())
    ON CONFLICT (session_id) DO UPDATE SET status='approved',decided_at=now();
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS approval_setting_session ON public.site_settings;
CREATE TRIGGER approval_setting_session BEFORE INSERT OR UPDATE ON public.site_settings
FOR EACH ROW EXECUTE FUNCTION public.preserve_approval_settings_session();

CREATE POLICY "own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_staff(auth.uid()));
CREATE POLICY "admin manage roles" ON public.user_roles FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "read settings" ON public.site_settings FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "admin settings" ON public.site_settings FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE IF NOT EXISTS public.profiles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE, email text, full_name text, phone text, college text, degree text, graduation_year int, bio text, location text, skills text[], avatar_url text, resume_url text, github_url text, linkedin_url text, email_verified boolean NOT NULL DEFAULT true, verify_token text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated; GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own profile read" ON public.profiles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_staff(auth.uid()));
CREATE POLICY "own profile write" ON public.profiles FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "own profile update" ON public.profiles FOR UPDATE TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin profile delete" ON public.profiles FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE need boolean;
BEGIN
  SELECT COALESCE((value->>'requireEmailVerification')::boolean, false) INTO need FROM public.site_settings WHERE key = 'auth';
  need := COALESCE(need, false) AND lower(NEW.email) <> 'jobportalfreeofficial@gmail.com';
  INSERT INTO public.profiles (user_id, email, full_name, phone, college, degree, email_verified, verify_token)
  VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data->>'full_name', NULLIF(NEW.raw_user_meta_data->>'phone',''), NULLIF(NEW.raw_user_meta_data->>'college',''), NULLIF(NEW.raw_user_meta_data->>'degree',''),
          NOT need, CASE WHEN need THEN replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','') END)
  ON CONFLICT (user_id) DO NOTHING;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'student') ON CONFLICT DO NOTHING;
  IF lower(NEW.email) = 'jobportalfreeofficial@gmail.com' THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TABLE IF NOT EXISTS public.jobs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text, company text, description text, location text, job_type text, experience_level text, salary_range text, skills_required text[], deadline timestamptz, source_url text, scraped_content text, scheduled_publish_at timestamptz, is_active boolean NOT NULL DEFAULT true, posted_by uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS public.headlines (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), text text NOT NULL, is_active boolean NOT NULL DEFAULT true, created_by uuid, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS public.promo_banners (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL, subtitle text, link_url text, icon_type text NOT NULL DEFAULT 'sparkles', is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS public.resume_templates (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, description text, category text, download_url text NOT NULL DEFAULT '', preview_url text, source_url text, is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS public.interview_prep (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL, category text NOT NULL DEFAULT 'general', content text NOT NULL DEFAULT '', tips text[], is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
DO $$ DECLARE t text; BEGIN
FOREACH t IN ARRAY ARRAY['jobs','headlines','promo_banners','resume_templates','interview_prep'] LOOP
  EXECUTE format('GRANT SELECT ON public.%I TO anon', t);
  EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
  EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  EXECUTE format('CREATE POLICY "public read" ON public.%I FOR SELECT TO anon, authenticated USING (true)', t);
  EXECUTE format('CREATE POLICY "staff manage" ON public.%I FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()))', t);
END LOOP; END $$;

CREATE TABLE IF NOT EXISTS public.applications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE, user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE, cover_letter text, resume_url text, status text NOT NULL DEFAULT 'pending', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS public.saved_jobs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE, user_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(job_id, user_id));
CREATE TABLE IF NOT EXISTS public.job_preferences (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL UNIQUE, preferred_job_types text[], preferred_locations text[], preferred_skills text[], is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS public.notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, title text NOT NULL, message text, is_read boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS public.contact_messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sender_id uuid NOT NULL, subject text NOT NULL, message text NOT NULL, is_read boolean NOT NULL DEFAULT false, admin_reply text, replied_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS public.subadmin_requests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE, purpose text NOT NULL DEFAULT '', reason text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'pending', reviewed_by uuid, reviewed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS public.subadmin_permissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL UNIQUE, can_manage_jobs boolean NOT NULL DEFAULT false, can_view_applications boolean NOT NULL DEFAULT false, can_manage_templates boolean NOT NULL DEFAULT false, can_manage_headlines boolean NOT NULL DEFAULT false, can_manage_banners boolean NOT NULL DEFAULT false, can_view_messages boolean NOT NULL DEFAULT false, can_view_analytics boolean NOT NULL DEFAULT false, can_view_users boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS public.application_notes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), application_id uuid NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE, admin_id uuid NOT NULL, note text, rating int, created_at timestamptz NOT NULL DEFAULT now());
DO $$ DECLARE t text; BEGIN
FOREACH t IN ARRAY ARRAY['applications','saved_jobs','job_preferences','notifications','contact_messages','subadmin_requests','subadmin_permissions','application_notes'] LOOP
  EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
  EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  EXECUTE format('CREATE POLICY "staff all" ON public.%I FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()))', t);
END LOOP;
FOREACH t IN ARRAY ARRAY['applications','saved_jobs','job_preferences','notifications'] LOOP
  EXECUTE format('CREATE POLICY "own rows" ON public.%I FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())', t);
END LOOP;
FOREACH t IN ARRAY ARRAY['subadmin_requests','subadmin_permissions'] LOOP
  EXECUTE format('CREATE POLICY "own read" ON public.%I FOR SELECT TO authenticated USING (user_id = auth.uid())', t);
END LOOP; END $$;
CREATE POLICY "own request insert" ON public.subadmin_requests FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "own messages" ON public.contact_messages FOR SELECT TO authenticated USING (sender_id = auth.uid());
CREATE POLICY "send message" ON public.contact_messages FOR INSERT TO authenticated WITH CHECK (sender_id = auth.uid());
CREATE OR REPLACE FUNCTION public.cleanup_old_notifications() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$ DELETE FROM public.notifications WHERE created_at < now() - interval '30 days' $$;

CREATE OR REPLACE FUNCTION public.verify_email_token(_token text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  IF _token IS NULL OR length(_token) < 32 THEN RETURN false; END IF;
  UPDATE public.profiles SET email_verified = true, verify_token = NULL WHERE verify_token = _token;
  GET DIAGNOSTICS n = ROW_COUNT; RETURN n > 0;
END $$;
GRANT EXECUTE ON FUNCTION public.verify_email_token(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.pending_verify_token(_email text, _secret text DEFAULT NULL) RETURNS text LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT p.verify_token FROM public.profiles p
  WHERE public.server_request() AND lower(p.email) = lower(_email) AND p.email_verified = false AND p.created_at > now() - interval '1 day' LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.pending_verify_token(text, text) FROM PUBLIC, authenticated;
-- Callable by the website's server only: without the private header it returns nothing.
GRANT EXECUTE ON FUNCTION public.pending_verify_token(text, text) TO anon, service_role;

CREATE TABLE IF NOT EXISTS public.admin_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  email text,
  device text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  ended_at timestamptz
);
CREATE INDEX IF NOT EXISTS admin_sessions_created_idx ON public.admin_sessions (created_at DESC);
GRANT SELECT, INSERT, UPDATE ON public.admin_sessions TO authenticated;
GRANT ALL ON public.admin_sessions TO service_role;
ALTER TABLE public.admin_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff insert own session" ON public.admin_sessions FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND public.is_staff(auth.uid()));
CREATE POLICY "own or admin read sessions" ON public.admin_sessions FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "own or admin update sessions" ON public.admin_sessions FOR UPDATE TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin')) WITH CHECK (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

CREATE TABLE IF NOT EXISTS public.exam_recordings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id text NOT NULL,
  student_name text,
  student_email text,
  exam_title text,
  kind text NOT NULL CHECK (kind IN ('camera','screen')),
  path text NOT NULL UNIQUE,
  size_bytes bigint,
  started_at timestamptz NOT NULL,
  ended_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.exam_recordings TO anon;
GRANT INSERT, SELECT, DELETE ON public.exam_recordings TO authenticated;
GRANT ALL ON public.exam_recordings TO service_role;
ALTER TABLE public.exam_recordings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Exam clients can log recordings" ON public.exam_recordings FOR INSERT TO anon, authenticated
  WITH CHECK (path LIKE 'rec/%' AND kind IN ('camera','screen') AND length(student_id) BETWEEN 1 AND 200);
CREATE POLICY "Staff read recordings" ON public.exam_recordings FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Staff delete recordings" ON public.exam_recordings FOR DELETE TO authenticated USING (public.is_staff(auth.uid()));
CREATE INDEX IF NOT EXISTS exam_recordings_created_idx ON public.exam_recordings (created_at DESC);

CREATE TABLE IF NOT EXISTS public.student_credentials (
  student_id text PRIMARY KEY REFERENCES public.students(id) ON DELETE CASCADE,
  password text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.student_credentials TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_credentials TO authenticated;
GRANT ALL ON public.student_credentials TO service_role;
ALTER TABLE public.student_credentials ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff manage credentials" ON public.student_credentials FOR ALL TO authenticated
  USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));
CREATE POLICY "new student first password" ON public.student_credentials FOR INSERT TO anon
  WITH CHECK (length(password) BETWEEN 6 AND 100);

DO $$ DECLARE t text; BEGIN
FOREACH t IN ARRAY ARRAY['questions','mcq_questions','writing_questions','fib_questions','admin_notifications'] LOOP
  EXECUTE format('GRANT SELECT ON public.%I TO anon', t);
  EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
  EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  EXECUTE format('CREATE POLICY "exam read" ON public.%I FOR SELECT TO anon, authenticated USING (true)', t);
  EXECUTE format('CREATE POLICY "staff manage" ON public.%I FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()))', t);
END LOOP;
FOREACH t IN ARRAY ARRAY['exams','students','submissions','mcq_submissions','writing_submissions','fib_submissions','exam_feedback','reevaluation_requests','codexam_settings'] LOOP
  EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO anon, authenticated', t);
  EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  EXECUTE format('CREATE POLICY "exam read" ON public.%I FOR SELECT TO anon, authenticated USING (true)', t);
  EXECUTE format('CREATE POLICY "exam insert" ON public.%I FOR INSERT TO anon, authenticated WITH CHECK (true)', t);
  EXECUTE format('CREATE POLICY "exam update" ON public.%I FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true)', t);
  EXECUTE format('CREATE POLICY "staff delete" ON public.%I FOR DELETE TO authenticated USING (public.is_staff(auth.uid()))', t);
END LOOP;
FOREACH t IN ARRAY ARRAY['submissions','mcq_submissions','writing_submissions','fib_submissions'] LOOP
  EXECUTE format('CREATE POLICY "exam replace answer" ON public.%I FOR DELETE TO anon, authenticated USING (true)', t);
END LOOP; END $$;

GRANT INSERT ON public.registrations TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.registrations TO authenticated;
GRANT ALL ON public.registrations TO service_role;
ALTER TABLE public.registrations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "anyone can register" ON public.registrations FOR INSERT TO anon, authenticated WITH CHECK (status IN ('pending','approved'));
CREATE POLICY "staff manage registrations" ON public.registrations FOR ALL TO authenticated
  USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));

CREATE TABLE IF NOT EXISTS public.app_secrets (key text PRIMARY KEY, value text NOT NULL);
GRANT ALL ON public.app_secrets TO service_role;
ALTER TABLE public.app_secrets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users upload own resume" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'resumes' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "users update own resume" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'resumes' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "read own resume or staff" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'resumes' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_staff(auth.uid())));
CREATE POLICY "staff upload templates" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'templates' AND public.is_staff(auth.uid()));
CREATE POLICY "read templates" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'templates');
CREATE POLICY "Exam clients upload recordings" ON storage.objects FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'exam-recordings' AND (storage.foldername(name))[1] = 'rec');
CREATE POLICY "Staff read exam recordings" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'exam-recordings' AND public.is_staff(auth.uid()));
CREATE POLICY "Staff delete exam recordings" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'exam-recordings' AND public.is_staff(auth.uid()));

-- 5) Job alerts: the admin can switch alerts off for one person.
ALTER TABLE public.job_preferences ADD COLUMN IF NOT EXISTS admin_paused boolean NOT NULL DEFAULT false;
CREATE OR REPLACE FUNCTION public.guard_job_alert_pause() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Only staff may change the admin switch; a user saving their own alerts keeps the admin's choice.
  IF NOT public.is_staff(auth.uid()) THEN
    IF TG_OP = 'INSERT' THEN NEW.admin_paused := false;
    ELSE NEW.admin_paused := OLD.admin_paused; END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_job_alert_pause ON public.job_preferences;
CREATE TRIGGER guard_job_alert_pause BEFORE INSERT OR UPDATE ON public.job_preferences
FOR EACH ROW EXECUTE FUNCTION public.guard_job_alert_pause();

-- 6) Admin account: make sure jobportalfreeofficial@gmail.com is an admin.
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'::public.app_role FROM auth.users WHERE lower(email) = 'jobportalfreeofficial@gmail.com'
ON CONFLICT DO NOTHING;

-- 8) Website server access (works with only the Brevo key + CRON_SECRET on Cloudflare).
CREATE OR REPLACE FUNCTION public.register_server_key(_hash text, _label text DEFAULT '') RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admin required'; END IF;
  IF _hash !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Invalid key'; END IF;
  INSERT INTO public.server_access(key_hash, label) VALUES (_hash, left(coalesce(_label, ''), 60))
  ON CONFLICT (key_hash) DO NOTHING;
  -- Keep only the newest few linked servers (e.g. live site + preview).
  DELETE FROM public.server_access WHERE key_hash NOT IN (SELECT key_hash FROM public.server_access ORDER BY created_at DESC LIMIT 4);
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.register_server_key(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_server_key(text, text) TO authenticated;

DO $$ DECLARE t record; BEGIN
  FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity AND c.relname <> 'server_access' LOOP
    EXECUTE format('DROP POLICY IF EXISTS "website server" ON public.%I', t.relname);
    EXECUTE format('CREATE POLICY "website server" ON public.%I FOR ALL TO anon USING ((SELECT public.server_request())) WITH CHECK ((SELECT public.server_request()))', t.relname);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO anon', t.relname);
  END LOOP;
END $$;

-- 9) Storage buckets (the migrations above only added policies for them).
--    All three are private: the app hands out signed URLs.
INSERT INTO storage.buckets (id, name, public) VALUES
  ('resumes',         'resumes',         false),
  ('templates',       'templates',       false),
  ('exam-recordings', 'exam-recordings', false)
ON CONFLICT (id) DO NOTHING;

-- 10) Index for the most common job-list query.
CREATE INDEX IF NOT EXISTS jobs_active_created_idx ON public.jobs (is_active, created_at DESC);
CREATE INDEX IF NOT EXISTS applications_user_idx ON public.applications (user_id);
CREATE INDEX IF NOT EXISTS applications_job_idx ON public.applications (job_id);

-- ===== New features: application tracker + resume builder =====
-- ---- Application tracker ----------------------------------------------
ALTER TABLE public.applications ALTER COLUMN status SET DEFAULT 'applied';
UPDATE public.applications SET status = 'applied' WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public.application_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS application_status_history_app_idx
  ON public.application_status_history (application_id, created_at);
ALTER TABLE public.application_status_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own or staff read status history" ON public.application_status_history;
CREATE POLICY "own or staff read status history" ON public.application_status_history
  FOR SELECT TO authenticated USING (
    public.is_staff(auth.uid())
    OR EXISTS (SELECT 1 FROM public.applications a WHERE a.id = application_id AND a.user_id = auth.uid())
  );

CREATE OR REPLACE FUNCTION public.track_application_status() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE job_title text;
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.application_status_history (application_id, status) VALUES (NEW.id, NEW.status);
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    SELECT title INTO job_title FROM public.jobs WHERE id = NEW.job_id;
    INSERT INTO public.notifications (user_id, title, message)
    VALUES (NEW.user_id, 'Application update',
            'Your application for ' || COALESCE(job_title, 'a job') || ' is now: ' || NEW.status);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS applications_track_status ON public.applications;
CREATE TRIGGER applications_track_status AFTER INSERT OR UPDATE OF status ON public.applications
  FOR EACH ROW EXECUTE FUNCTION public.track_application_status();

-- Give existing applications a starting point in the timeline.
INSERT INTO public.application_status_history (application_id, status, created_at)
SELECT a.id, a.status, a.created_at FROM public.applications a
WHERE NOT EXISTS (SELECT 1 FROM public.application_status_history h WHERE h.application_id = a.id);

-- ---- Resume builder ---------------------------------------------------
CREATE TABLE IF NOT EXISTS public.resumes (
  user_id uuid PRIMARY KEY,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  template text NOT NULL DEFAULT 'classic',
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.resumes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own resume select" ON public.resumes;
DROP POLICY IF EXISTS "own resume insert" ON public.resumes;
DROP POLICY IF EXISTS "own resume update" ON public.resumes;
CREATE POLICY "own resume select" ON public.resumes FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "own resume insert" ON public.resumes FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "own resume update" ON public.resumes FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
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
-- Lets an admin fully delete a login (so the email can be used to sign up again).
-- Run once in Supabase -> SQL Editor. Safe to run again.
CREATE OR REPLACE FUNCTION public.admin_delete_user(_user_id uuid DEFAULT NULL, _email text DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE uid uuid; n int := 0;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  FOR uid IN SELECT id FROM auth.users WHERE (_user_id IS NOT NULL AND id = _user_id) OR (_email IS NOT NULL AND lower(email) = lower(_email)) LOOP
    IF uid = auth.uid() THEN RAISE EXCEPTION 'You cannot delete your own account'; END IF;
    IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = uid AND role = 'admin') THEN RAISE EXCEPTION 'Remove the admin role first, then delete'; END IF;
    DELETE FROM auth.users WHERE id = uid;   -- profile, roles, applications etc. follow through ON DELETE CASCADE
    n := n + 1;
  END LOOP;
  -- also remove a leftover profile row with that email
  IF _email IS NOT NULL THEN DELETE FROM public.profiles WHERE lower(email) = lower(_email); END IF;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.admin_delete_user(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(uuid, text) TO authenticated;
