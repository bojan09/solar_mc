-- Access tests for 20261211114820_tenancy_core.sql. Run inside a transaction that is rolled back:
--   begin; <migration if not applied>; <this file>; rollback;
-- Fictitious users; every check raises an exception on failure.
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
  v_org uuid; v_link text; v_mail text; v_mail2 text; v_n int; v_status text; v_err text;
  procedure_as text;
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data, created_at, updated_at) values
    (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'owner@test.example', now(), '{"full_name":"Owner A"}', now(), now()),
    (b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tech@test.example', now(), '{"name":"Tech B"}', now(), now()),
    (c, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'viewer@test.example', now(), '{}', now(), now());
  if (select count(*) from public.profiles where id in (a, b, c)) <> 3 then raise exception 'T0 profiles not created'; end if;

  -- A creates a company and is its Owner
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  select org_id into v_org from public.create_organization('Сонце Енергија ДООЕЛ');
  if (select count(*) from public.organizations) <> 1 then raise exception 'T1 owner should see the company'; end if;
  if (select role || '/' || status from public.memberships where user_id = a) <> 'owner/active' then raise exception 'T1 owner membership'; end if;
  select token into v_link from public.create_invitation(v_org, 'link', 'technician', null, 7, null);
  select token into v_mail from public.create_invitation(v_org, 'email', 'viewer', 'someone.else@test.example');
  select token into v_mail2 from public.create_invitation(v_org, 'email', 'viewer', 'Viewer@Test.example');
  begin perform public.create_invitation(v_org, 'link', 'owner'); raise exception 'T2 link for owner allowed'; exception when check_violation then null; end;
  if (select count(*) from public.invitations where token_hash = v_link) <> 0 then raise exception 'T2 plaintext token stored'; end if;
  execute 'reset role';

  -- B (not a member) sees nothing, joins by link → pending, still sees no company data
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  if (select count(*) from public.organizations) <> 0 then raise exception 'T3 stranger sees a company'; end if;
  if (select count(*) from public.invitations) <> 0 then raise exception 'T3 stranger sees invitations'; end if;
  select status into v_status from public.accept_invitation(v_link);
  if v_status <> 'pending' then raise exception 'T3 link join should be pending, got %', v_status; end if;
  -- since 20261211115715: a pending applicant sees the company name, nothing else
  if (select count(*) from public.organizations) <> 1 then raise exception 'T3 pending applicant should see the company name'; end if;
  if (select count(*) from public.profiles where id = a) <> 0 then raise exception 'T3 pending applicant sees owner profile'; end if;
  if (select count(*) from public.memberships) <> 1 then raise exception 'T3 pending member should see only own row'; end if;
  update public.memberships set status = 'active' where user_id = b; get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'T4 member approved themselves'; end if;
  begin perform public.create_invitation(v_org, 'link', 'viewer'); raise exception 'T4 non-owner created invitation'; exception when others then if sqlerrm <> 'forbidden' then raise; end if; end;
  execute 'reset role';

  -- A approves B; B now sees the company and A's profile, but cannot rename the company or invite
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  if (select full_name from public.profiles where id = b) is distinct from 'Tech B' then raise exception 'T5 owner should see applicant profile'; end if;
  update public.memberships set status = 'active' where user_id = b and org_id = v_org; get diagnostics v_n = row_count;
  if v_n <> 1 then raise exception 'T5 owner could not approve'; end if;
  begin update public.memberships set user_id = c where user_id = b; raise exception 'T5 membership key changed'; exception when insufficient_privilege then null; end;
  execute 'reset role';
  if (select approved_by from public.memberships where user_id = b) is distinct from a then raise exception 'T5 approved_by not recorded'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  if (select count(*) from public.organizations) <> 1 then raise exception 'T6 approved member should see the company'; end if;
  if (select full_name from public.profiles where id = a) is distinct from 'Owner A' then raise exception 'T6 member should see co-member profile'; end if;
  update public.organizations set name = 'Hijack' where id = v_org; get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'T6 technician renamed the company'; end if;
  execute 'reset role';

  -- C: email invitation for another address is refused; their own (case-insensitive) works and is single use
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  begin perform public.accept_invitation(v_mail); raise exception 'T7 other email accepted'; exception when others then if sqlerrm <> 'invitation_other_email' then raise; end if; end;
  select status into v_status from public.accept_invitation(v_mail2);
  if v_status <> 'active' then raise exception 'T7 email invite should be active, got %', v_status; end if;
  begin perform public.accept_invitation('not-a-token'); raise exception 'T7 bad token accepted'; exception when others then if sqlerrm <> 'invitation_invalid' then raise; end if; end;
  execute 'reset role';
  update public.memberships set status = 'removed' where user_id = c;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  begin perform public.accept_invitation(v_mail2); raise exception 'T8 email invite reused'; exception when others then if sqlerrm <> 'invitation_used' then raise; end if; end;
  if (select count(*) from public.organizations) <> 0 then raise exception 'T8 removed member sees the company'; end if;
  execute 'reset role';

  -- Expired and revoked links
  update public.invitations set expires_at = now() - interval '1 minute' where token_hash = encode(extensions.digest(v_link, 'sha256'), 'hex');
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  begin perform public.accept_invitation(v_link); raise exception 'T9 expired link accepted'; exception when others then if sqlerrm <> 'invitation_expired' then raise; end if; end;
  execute 'reset role';

  -- The last Owner cannot leave or be demoted
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  begin update public.memberships set role = 'viewer' where user_id = a; raise exception 'T10 last owner demoted'; exception when others then if sqlerrm <> 'last_owner' then raise; end if; end;
  update public.memberships set role = 'owner' where user_id = b; -- a second Owner
  update public.memberships set role = 'viewer' where user_id = a; get diagnostics v_n = row_count;
  if v_n <> 1 then raise exception 'T10 owner could not step down with a second owner'; end if;
  execute 'reset role';

  -- Anonymous visitors and the private schema
  if has_table_privilege('anon', 'public.memberships', 'select') or has_table_privilege('anon', 'public.organizations', 'select')
     or has_table_privilege('anon', 'public.invitations', 'select') or has_table_privilege('anon', 'public.profiles', 'select') then raise exception 'T11 anon can read a table'; end if;
  if has_schema_privilege('anon', 'private', 'usage') then raise exception 'T11 anon can use private schema'; end if;
  if has_function_privilege('anon', 'public.accept_invitation(text)', 'execute') then raise exception 'T11 anon can call accept_invitation'; end if;
  raise notice 'tenancy tests: all passed';
end $$;
select 'tenancy tests: all passed' as result;
