import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDict } from '@/lib/i18n';
import { currentUser, createClient } from '@/lib/supabase/server';
import { membershipIn, teamOf, invitationsOf } from '@/lib/data';
import { RoleBadge } from '@/components/RoleBadge';
import { updateMember, revokeInvite } from '../../actions';
import { InviteForms } from './InviteForms';
import type { Role } from '@/lib/database.types';

export const metadata: Metadata = { title: 'Team' };
const ROLES: Role[] = ['owner', 'technician', 'viewer'];

export default async function Team({ params, searchParams }: { params: Promise<{ orgId: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { orgId } = await params;
  const sp = await searchParams;
  const user = (await currentUser())!;
  const me = await membershipIn(orgId, user.id);
  if (!me || me.status !== 'active' || me.role !== 'owner') notFound();
  const { t, lang } = await getDict();
  const supabase = await createClient();
  const { data: org } = await supabase.from('organizations').select('name').eq('id', orgId).single();
  const team = await teamOf(orgId);
  const invites = await invitationsOf(orgId);
  const fmt = (d: string) => new Intl.DateTimeFormat(lang === 'mk' ? 'mk-MK' : 'en-GB', { dateStyle: 'medium' }).format(new Date(d));
  const who = (m: (typeof team)[number]) => m.name || m.email || '—';
  const via = (v: string) => (v === 'link' ? t.viaLink : v === 'email_invite' ? t.viaEmail : t.viaCreated);
  const pending = team.filter((m) => m.status === 'pending');
  const active = team.filter((m) => m.status === 'active');
  const roleSelect = (m: (typeof team)[number], op: 'approve' | 'role') => (
    <select className="input py-1.5 text-sm" name="role" defaultValue={m.role} aria-label={t.role}>{ROLES.filter((r) => op === 'role' || r !== 'owner').map((r) => <option key={r} value={r}>{t.roles[r]}</option>)}</select>
  );
  return (
    <div className="flex flex-col gap-6">
      <div><Link className="text-sm text-brand" href={`/app/${orgId}`}>← {org?.name}</Link><h1 className="mt-1 text-2xl font-bold">{t.team}</h1></div>
      {sp.error && <p className="error" role="alert">{t.errInvite[sp.error] ?? t.errGeneric}</p>}

      <section className="card" aria-labelledby="pending-h">
        <h2 id="pending-h" className="mb-3 text-lg font-semibold">{t.waitingApproval} <span className="badge bg-amber-100 text-amber-800">{pending.length}</span></h2>
        {pending.length ? <ul className="divide-y divide-line" data-testid="pending-list">{pending.map((m) => (
          <li key={m.userId} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div><div className="font-semibold">{who(m)}</div><div className="text-xs text-ink-2">{m.email} · {via(m.joinedVia)} · {fmt(m.createdAt)}</div></div>
            <div className="flex flex-wrap items-center gap-2">
              <form action={updateMember} className="flex items-center gap-2"><input type="hidden" name="orgId" value={orgId} /><input type="hidden" name="userId" value={m.userId} /><input type="hidden" name="op" value="approve" />{roleSelect(m, 'approve')}<button className="btn btn-primary btn-sm" type="submit">{t.approve}</button></form>
              <form action={updateMember}><input type="hidden" name="orgId" value={orgId} /><input type="hidden" name="userId" value={m.userId} /><input type="hidden" name="op" value="remove" /><button className="btn btn-sm btn-danger" type="submit">{t.reject}</button></form>
            </div>
          </li>))}</ul> : <p className="text-sm text-ink-2">{t.noPending}</p>}
      </section>

      <section className="card" aria-labelledby="members-h">
        <h2 id="members-h" className="mb-3 text-lg font-semibold">{t.members} <span className="badge bg-slate-100 text-slate-700">{active.length}</span></h2>
        <ul className="divide-y divide-line" data-testid="member-list">{active.map((m) => (
          <li key={m.userId} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div><div className="font-semibold">{who(m)}{m.userId === user.id && <span className="text-ink-2"> ({t.you})</span>}</div><div className="text-xs text-ink-2">{m.email}{m.phone ? ` · ${m.phone}` : ''} · {via(m.joinedVia)}</div></div>
            {m.userId === user.id ? <RoleBadge role={m.role} label={t.roles[m.role]} /> : (
              <div className="flex flex-wrap items-center gap-2">
                <form action={updateMember} className="flex items-center gap-2"><input type="hidden" name="orgId" value={orgId} /><input type="hidden" name="userId" value={m.userId} /><input type="hidden" name="op" value="role" />{roleSelect(m, 'role')}<button className="btn btn-sm" type="submit">{t.makeRole}</button></form>
                <form action={updateMember}><input type="hidden" name="orgId" value={orgId} /><input type="hidden" name="userId" value={m.userId} /><input type="hidden" name="op" value="remove" /><button className="btn btn-sm btn-danger" type="submit">{t.remove}</button></form>
              </div>
            )}
          </li>))}</ul>
      </section>

      <section aria-labelledby="inv-h" className="flex flex-col gap-4">
        <h2 id="inv-h" className="text-lg font-semibold">{t.invites}</h2>
        <InviteForms orgId={orgId} t={t as unknown as Record<string, string>} roles={t.roles} errors={t.errInvite} />
        <div className="card">
          <h3 className="mb-2 font-semibold">{t.activeInvites}</h3>
          {invites.length ? <ul className="divide-y divide-line" data-testid="invite-list">{invites.map((i) => {
            const state = i.revoked_at ? t.revoked : i.expired ? t.expired : i.max_uses && i.uses >= i.max_uses ? t.used : '';
            return (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                <div><b>{i.kind === 'link' ? 'QR / link' : `${t.forEmail} ${i.email}`}</b> · {t.roles[i.role as Role]} · {t.expires} {fmt(i.expires_at)} · {t.uses} {i.uses}{i.max_uses ? `/${i.max_uses}` : ''}</div>
                {state ? <span className="badge bg-slate-100 text-slate-600">{state}</span> : (
                  <form action={revokeInvite}><input type="hidden" name="orgId" value={orgId} /><input type="hidden" name="id" value={i.id} /><button className="btn btn-sm btn-danger" type="submit">{t.revoke}</button></form>
                )}
              </li>
            );
          })}</ul> : <p className="text-sm text-ink-2">{t.noInvites}</p>}
        </div>
      </section>
    </div>
  );
}
