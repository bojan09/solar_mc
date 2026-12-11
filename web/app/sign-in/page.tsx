import type { Metadata } from 'next';
import Link from 'next/link';
import { Brand } from '@/components/Brand';
import { GoogleButton } from '@/components/GoogleButton';
import { LangToggle } from '@/components/LangToggle';
import { getDict, fill } from '@/lib/i18n';
import { safeNext } from '@/lib/safeNext';
import { supabaseConfigured } from '@/lib/supabase/env';
import { sendEmailLink, verifyCode } from './actions';

export const metadata: Metadata = { title: 'Sign in' };

export default async function SignIn({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { t } = await getDict();
  const next = safeNext(sp.next);
  const email = sp.email ?? '';
  const err = sp.error === 'email' ? t.errEmail : sp.error === 'code' ? t.errCode : sp.error === 'rate' ? t.errRate : sp.error === 'send' ? t.errEmailSend : sp.error ? t.errGeneric : '';
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-4">
      <header className="flex items-center justify-between py-4"><Brand /><LangToggle /></header>
      <section className="card mt-6 flex flex-col gap-4">
        <div><h1 className="text-2xl font-bold">{t.signInTitle}</h1><p className="mt-1 text-sm text-ink-2">{t.signInLead}</p></div>
        {!supabaseConfigured() && <p className="error">{t.notConfigured}</p>}
        {err && <p className="error" role="alert">{err}</p>}
        {sp.sent ? (
          <>
            <p className="ok" role="status">{fill(t.linkSent, { email })}</p>
            <form action={verifyCode} className="flex flex-col gap-3">
              <input type="hidden" name="email" value={email} /><input type="hidden" name="next" value={next} />
              <label className="label" htmlFor="code">{t.code}</label>
              <input className="input tracking-widest" id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,10}" required />
              <button className="btn btn-primary" type="submit">{t.verify}</button>
            </form>
            <Link className="text-sm text-brand" href={`/sign-in?next=${encodeURIComponent(next)}`}>{t.backToStart}</Link>
          </>
        ) : (
          <>
            <GoogleButton label={t.google} next={next} />
            <div className="flex items-center gap-3 text-xs text-ink-2"><span className="h-px flex-1 bg-line" />{t.or}<span className="h-px flex-1 bg-line" /></div>
            <form action={sendEmailLink} className="flex flex-col gap-3">
              <input type="hidden" name="next" value={next} />
              <label className="label" htmlFor="email">{t.email}</label>
              <input className="input" id="email" name="email" type="email" autoComplete="email" defaultValue={email} required />
              <button className="btn btn-primary" type="submit">{t.sendLink}</button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
