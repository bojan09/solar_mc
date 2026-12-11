import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDict, fill } from '@/lib/i18n';
import { currentUser, createClient } from '@/lib/supabase/server';
import { membershipIn, teamOf } from '@/lib/data';
import { RoleBadge } from '@/components/RoleBadge';

export default async function CompanyHome({ params, searchParams }: { params: Promise<{ orgId: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { orgId } = await params;
  const sp = await searchParams;
  const user = (await currentUser())!;
  const me = await membershipIn(orgId, user.id);
  if (!me || me.status !== 'active') notFound();
  const { t } = await getDict();
  const supabase = await createClient();
  const { data: org } = await supabase.from('organizations').select('name').eq('id', orgId).single();
  const team = await teamOf(orgId);
  const pending = team.filter((m) => m.status === 'pending').length;
  return (
    <div className="flex flex-col gap-5">
      {sp.joined && <p className="ok" role="status">{fill(t.joinActive, { org: org?.name ?? '' })}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-bold">{org?.name}</h1><div className="mt-1 flex items-center gap-2 text-sm text-ink-2">{t.role}: <RoleBadge role={me.role} label={t.roles[me.role]} /></div></div>
        <Link className="btn btn-sm" href="/app?new=1">{t.switchCompany}</Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="card"><div className="text-sm text-ink-2">{t.members}</div><div className="text-3xl font-bold">{team.filter((m) => m.status === 'active').length}</div></div>
        {me.role === 'owner' && (
          <Link href={`/app/${orgId}/team`} className="card hover:border-brand">
            <div className="text-sm text-ink-2">{t.waitingApproval}</div>
            <div className={`text-3xl font-bold ${pending ? 'text-amber-700' : ''}`}>{pending}</div>
            <div className="mt-2 text-sm font-semibold text-brand">{t.team} →</div>
          </Link>
        )}
      </div>
      <p className="notice">{t.phase2}</p>
    </div>
  );
}
