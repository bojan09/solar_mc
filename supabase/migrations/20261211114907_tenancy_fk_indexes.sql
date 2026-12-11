-- Indexes for foreign keys to auth.users (Supabase advisor 0001): keep user deletion and "created by" lookups fast.
create index invitations_created_by_idx on public.invitations (created_by);
create index memberships_approved_by_idx on public.memberships (approved_by);
create index organizations_created_by_idx on public.organizations (created_by);
