-- People waiting for approval see the name of the company they asked to join (nothing else of it).
drop policy org_select on public.organizations;
create policy org_select on public.organizations for select to authenticated using (
  (select private.is_member(id))
  or exists (select 1 from public.memberships m where m.org_id = id and m.user_id = (select auth.uid()) and m.status = 'pending')
);

-- Owners recognise applicants by email: profiles keep a copy of the account email (kept in sync by triggers).
alter table public.profiles add column email text;
update public.profiles p set email = lower(u.email) from auth.users u where u.id = p.id;

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, nullif(left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 120), ''), lower(new.email))
  on conflict (id) do nothing;
  return new;
end;
$$;

create or replace function private.handle_user_email_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = lower(new.email) where id = new.id;
  return new;
end;
$$;
create trigger on_auth_user_email_changed after update of email on auth.users for each row
  when (old.email is distinct from new.email) execute function private.handle_user_email_change();
