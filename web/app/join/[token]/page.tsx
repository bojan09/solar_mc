import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Brand } from '@/components/Brand';
import { LangToggle } from '@/components/LangToggle';
import { getDict } from '@/lib/i18n';
import { currentUser } from '@/lib/supabase/server';
import { acceptInvite } from '@/app/app/actions';

export const metadata: Metadata = { title: 'Invitation' };

// Opened from the QR code or the invitation link. Accepting is an explicit button press (no action on page load).
export default async function Join({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { token } = await params;
  const sp = await searchParams;
  const user = await currentUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(`/join/${token}`)}`);
  const { t } = await getDict();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-4">
      <header className="flex items-center justify-between py-4"><Brand href="/app" /><LangToggle /></header>
      <section className="card mt-6 flex flex-col gap-4">
        <h1 className="text-2xl font-bold">{t.joinTitle}</h1>
        <p className="text-ink-2">{t.joinLead}</p>
        {sp.error && <p className="error" role="alert">{t.errInvite[sp.error] ?? t.errGeneric}</p>}
        <form action={acceptInvite}><input type="hidden" name="token" value={token} /><button className="btn btn-primary w-full" type="submit">{t.accept}</button></form>
        <p className="text-xs text-ink-2">{user.email}</p>
      </section>
    </main>
  );
}
