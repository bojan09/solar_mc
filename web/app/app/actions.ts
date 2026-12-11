'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import QRCode from 'qrcode';
import { createClient } from '@/lib/supabase/server';

const ROLES = ['owner', 'technician', 'viewer'];
const errCode = (e: { message?: string } | null) => (e?.message && /^[a-z_]+$/.test(e.message) ? e.message : 'generic');

async function origin() {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  return `${h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')}://${host}`;
}

export async function createCompany(formData: FormData) {
  const name = String(formData.get('name') ?? '').trim();
  if (name.length < 2 || name.length > 120) redirect('/app?error=name');
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_organization', { p_name: name });
  if (error || !data?.[0]) redirect(`/app?error=${errCode(error)}`);
  redirect(`/app/${data[0].org_id}`);
}

// A pasted invitation link (…/join/<token>) or the bare token.
export async function goToInvite(formData: FormData) {
  const raw = String(formData.get('invite') ?? '').trim();
  const token = raw.match(/join\/([a-f0-9]{48})/i)?.[1] ?? raw.match(/^[a-f0-9]{48}$/i)?.[0];
  if (!token) redirect('/app?error=invitation_invalid');
  redirect(`/join/${token.toLowerCase()}`);
}

export async function acceptInvite(formData: FormData) {
  const token = String(formData.get('token') ?? '');
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('accept_invitation', { p_token: token });
  if (error || !data?.[0]) redirect(`/join/${encodeURIComponent(token)}?error=${errCode(error)}`);
  const r = data[0];
  redirect(r.status === 'active' ? `/app/${r.org_id}?joined=1` : `/app?pending=${r.org_id}`);
}

// Owner: approve / change role / remove. RLS allows only Owners; the database keeps at least one Owner.
export async function updateMember(formData: FormData) {
  const orgId = String(formData.get('orgId'));
  const userId = String(formData.get('userId'));
  const op = String(formData.get('op'));
  const role = String(formData.get('role') ?? '');
  const patch = op === 'approve' ? { status: 'active', ...(ROLES.includes(role) ? { role } : {}) }
    : op === 'role' && ROLES.includes(role) ? { role }
    : op === 'remove' ? { status: 'removed' } : null;
  if (!patch) return;
  const supabase = await createClient();
  const { error, count } = await supabase.from('memberships').update(patch, { count: 'exact' }).eq('org_id', orgId).eq('user_id', userId);
  revalidatePath(`/app/${orgId}/team`);
  if (error || !count) redirect(`/app/${orgId}/team?error=${error ? errCode(error) : 'forbidden'}`);
}

export async function revokeInvite(formData: FormData) {
  const orgId = String(formData.get('orgId'));
  const supabase = await createClient();
  await supabase.from('invitations').update({ revoked_at: new Date().toISOString() }).eq('id', String(formData.get('id'))).eq('org_id', orgId);
  revalidatePath(`/app/${orgId}/team`);
}

export type InviteResult = { ok: true; link: string; qr: string; kind: 'email' | 'link'; email?: string } | { ok: false; error: string } | null;

// Owner creates a QR/link or an email invitation. The token comes back once and is shown only now.
export async function createInvite(_prev: InviteResult, formData: FormData): Promise<InviteResult> {
  const orgId = String(formData.get('orgId'));
  const kind = formData.get('kind') === 'email' ? 'email' : 'link';
  const role = String(formData.get('role'));
  const email = String(formData.get('email') ?? '').trim();
  const days = Math.min(30, Math.max(1, Number(formData.get('days')) || 7));
  const maxUsesRaw = String(formData.get('maxUses') ?? '').trim();
  const maxUses = maxUsesRaw ? Math.max(1, Number(maxUsesRaw) || 1) : undefined;
  if (!ROLES.includes(role) || (kind === 'link' && role === 'owner')) return { ok: false, error: 'forbidden' };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_invitation', { p_org: orgId, p_kind: kind, p_role: role, ...(kind === 'email' ? { p_email: email } : {}), p_days: days, ...(maxUses && kind === 'link' ? { p_max_uses: maxUses } : {}) });
  if (error || !data?.[0]) return { ok: false, error: errCode(error) };
  const link = `${await origin()}/join/${data[0].token}`;
  const qr = await QRCode.toString(link, { type: 'svg', errorCorrectionLevel: 'M', margin: 2, width: 240 });
  revalidatePath(`/app/${orgId}/team`);
  return { ok: true, link, qr, kind, email: kind === 'email' ? email : undefined };
}
