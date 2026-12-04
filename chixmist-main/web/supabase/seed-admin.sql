-- ChixMist: create the default admin account.
-- Run AFTER schema.sql, in Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
--
--   Email:    admin@chixmist.com
--   Password: ChixMist@2026
--
-- Sign in, then change the password right away in Settings -> Change Password.
-- (This file is in your GitHub repo, so anyone who reads it knows the default.)
--
-- Safe to re-run: if the account already exists it is only made admin again;
-- its password is NOT reset.

do $$
declare
  v_email    text := 'admin@chixmist.com';
  v_password text := 'ChixMist@2026';
  v_name     text := 'ChixMist Admin';
  v_id       uuid;
begin
  select id into v_id from auth.users where email = v_email;

  if v_id is null then
    v_id := gen_random_uuid();

    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new
    ) values (
      '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
      v_email, extensions.crypt(v_password, extensions.gen_salt('bf')),
      now(),
      jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'role', 'admin'),
      jsonb_build_object('full_name', v_name),
      now(), now(),
      '', '', '', ''
    );

    insert into auth.identities (
      id, user_id, provider_id, provider, identity_data,
      last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), v_id, v_id::text, 'email',
      jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
      now(), now(), now()
    );
  end if;

  -- The sign-up trigger normally creates the profile; make sure it exists and is admin.
  insert into public.profiles (id, email, full_name, role)
  values (v_id, v_email, v_name, 'admin')
  on conflict (id) do update set role = 'admin';
end $$;

select id, email, role from public.profiles where role = 'admin';
