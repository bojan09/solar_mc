// Reads through the signed-in user's session: Row Level Security decides what comes back.
import { createClient } from '@/lib/supabase/server';
import type { Role, MembershipStatus } from '@/lib/database.types';

export type MyCompany = { orgId: string; name: string; role: Role; status: MembershipStatus };

export async function myCompanies(userId: string): Promise<MyCompany[]> {
  const supabase = await createClient();
  const { data: ms } = await supabase.from('memberships').select('org_id, role, status').eq('user_id', userId).neq('status', 'removed');
  if (!ms?.length) return [];
  const { data: orgs } = await supabase.from('organizations').select('id, name').in('id', ms.map((m) => m.org_id));
  const names = new Map((orgs ?? []).map((o) => [o.id, o.name]));
  return ms.map((m) => ({ orgId: m.org_id, name: names.get(m.org_id) ?? '—', role: m.role as Role, status: m.status as MembershipStatus }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function membershipIn(orgId: string, userId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from('memberships').select('role, status').eq('org_id', orgId).eq('user_id', userId).maybeSingle();
  return data ? { role: data.role as Role, status: data.status as MembershipStatus } : null;
}

export type Member = { userId: string; role: Role; status: MembershipStatus; joinedVia: string; createdAt: string; name: string | null; email: string | null; phone: string | null };

export async function teamOf(orgId: string): Promise<Member[]> {
  const supabase = await createClient();
  const { data: ms } = await supabase.from('memberships').select('user_id, role, status, joined_via, created_at').eq('org_id', orgId).order('created_at');
  if (!ms?.length) return [];
  const { data: ps } = await supabase.from('profiles').select('id, full_name, email, phone').in('id', ms.map((m) => m.user_id));
  const prof = new Map((ps ?? []).map((p) => [p.id, p]));
  return ms.map((m) => ({ userId: m.user_id, role: m.role as Role, status: m.status as MembershipStatus, joinedVia: m.joined_via, createdAt: m.created_at,
    name: prof.get(m.user_id)?.full_name ?? null, email: prof.get(m.user_id)?.email ?? null, phone: prof.get(m.user_id)?.phone ?? null }));
}

export async function invitationsOf(orgId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from('invitations').select('id, kind, role, email, expires_at, max_uses, uses, revoked_at, created_at').eq('org_id', orgId).order('created_at', { ascending: false }).limit(50);
  const now = Date.now();
  return (data ?? []).map((i) => ({ ...i, expired: new Date(i.expires_at).getTime() < now }));
}
