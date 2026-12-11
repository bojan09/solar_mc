'use client';
import { useActionState } from 'react';
import { createInvite, type InviteResult } from '../../actions';
import { CopyButton } from '@/components/CopyButton';

type L = Record<string, string>;
export function InviteForms({ orgId, t, roles, errors }: { orgId: string; t: L; roles: Record<string, string>; errors: Record<string, string> }) {
  const [res, act, busy] = useActionState<InviteResult, FormData>(createInvite, null);
  return (
    <div className="flex flex-col gap-4">
      {res && !res.ok && <p className="error" role="alert">{errors[res.error] ?? t.errGeneric}</p>}
      {res?.ok && (
        <div className="card flex flex-col items-center gap-3 border-brand text-center sm:flex-row sm:text-left" data-testid="invite-result">
          {res.kind === 'link' && <div className="shrink-0 rounded-lg bg-white p-1" dangerouslySetInnerHTML={{ __html: res.qr }} aria-label="QR" />}
          <div className="flex min-w-0 flex-col gap-2">
            <p className="text-sm font-semibold">{t.linkOnce}</p>
            <code className="break-all rounded bg-slate-100 px-2 py-1 text-xs" data-testid="invite-link">{res.link}</code>
            <div><CopyButton text={res.link} label={t.copy} done={t.copied} /></div>
            {res.kind === 'email' && <p className="text-xs text-ink-2">{t.emailNotSent}</p>}
          </div>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <form action={act} className="card flex flex-col gap-3">
          <input type="hidden" name="orgId" value={orgId} /><input type="hidden" name="kind" value="link" />
          <h3 className="font-semibold">{t.newLink}</h3><p className="text-sm text-ink-2">{t.newLinkLead}</p>
          <label className="label" htmlFor="l-role">{t.role}</label>
          <select className="input" id="l-role" name="role" defaultValue="technician"><option value="technician">{roles.technician}</option><option value="viewer">{roles.viewer}</option></select>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="l-days">{t.days}</label><input className="input" id="l-days" name="days" type="number" min={1} max={30} defaultValue={7} /></div>
            <div><label className="label" htmlFor="l-max">{t.maxUses}</label><input className="input" id="l-max" name="maxUses" type="number" min={1} /></div>
          </div>
          <button className="btn btn-primary" type="submit" disabled={busy}>{t.createLink}</button>
        </form>
        <form action={act} className="card flex flex-col gap-3">
          <input type="hidden" name="orgId" value={orgId} /><input type="hidden" name="kind" value="email" />
          <h3 className="font-semibold">{t.newEmail}</h3><p className="text-sm text-ink-2">{t.newEmailLead}</p>
          <label className="label" htmlFor="e-email">{t.email}</label><input className="input" id="e-email" name="email" type="email" required />
          <label className="label" htmlFor="e-role">{t.role}</label>
          <select className="input" id="e-role" name="role" defaultValue="technician"><option value="technician">{roles.technician}</option><option value="viewer">{roles.viewer}</option><option value="owner">{roles.owner}</option></select>
          <input type="hidden" name="days" value="7" />
          <button className="btn" type="submit" disabled={busy}>{t.createEmailInvite}</button>
        </form>
      </div>
    </div>
  );
}
