import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getDict, fill } from '@/lib/i18n';
import { currentUser } from '@/lib/supabase/server';
import { myCompanies } from '@/lib/data';
import { RoleBadge } from '@/components/RoleBadge';
import { createCompany, goToInvite } from './actions';

export const metadata: Metadata = { title: 'Companies' };

export default async function AppHome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = (await currentUser())!;
  const { t } = await getDict();
  const list = await myCompanies(user.id);
  const active = list.filter((c) => c.status === 'active');
  const pending = list.filter((c) => c.status === 'pending');
  // One company and nothing to decide: go straight in.
  if (active.length === 1 && !pending.length && !sp.error && !sp.new) redirect(`/app/${active[0].orgId}`);
  const err = sp.error ? (t.errInvite[sp.error] ?? t.errGeneric) : '';
  return (
    <div className="flex flex-col gap-6">
      {err && <p className="error" role="alert">{err}</p>}
      {pending.map((c) => <div key={c.orgId} className="notice" role="status"><b>{t.pendingTitle}</b> · {fill(t.pendingLead, { org: c.name })}</div>)}
      {active.length > 0 ? (
        <section>
          <h1 className="mb-3 text-2xl font-bold">{t.myCompanies}</h1>
          <ul className="grid gap-3 sm:grid-cols-2">
            {active.map((c) => (
              <li key={c.orgId}><Link href={`/app/${c.orgId}`} className="card flex items-center justify-between gap-3 hover:border-brand">
                <span className="font-semibold">{c.name}</span><RoleBadge role={c.role} label={t.roles[c.role]} /></Link></li>
            ))}
          </ul>
        </section>
      ) : (
        <section><h1 className="text-2xl font-bold">{t.noCompanyTitle}</h1><p className="mt-1 max-w-2xl text-ink-2">{t.noCompanyLead}</p></section>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <form action={createCompany} className="card flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{t.createCompany}</h2>
          <p className="text-sm text-ink-2">{t.youBecomeOwner}</p>
          <label className="label" htmlFor="name">{t.companyName}</label>
          <input className="input" id="name" name="name" minLength={2} maxLength={120} required placeholder="Сонце Енергија ДООЕЛ" />
          <button className="btn btn-primary" type="submit">{t.create}</button>
        </form>
        <form action={goToInvite} className="card flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{t.haveInvite}</h2>
          <label className="label" htmlFor="invite">{t.inviteCode}</label>
          <input className="input" id="invite" name="invite" required autoComplete="off" />
          <button className="btn" type="submit">{t.join}</button>
        </form>
      </div>
    </div>
  );
}
