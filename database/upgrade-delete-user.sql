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
