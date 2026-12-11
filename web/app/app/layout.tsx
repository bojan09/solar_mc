import { redirect } from 'next/navigation';
import { Brand } from '@/components/Brand';
import { LangToggle } from '@/components/LangToggle';
import { getDict } from '@/lib/i18n';
import { currentUser } from '@/lib/supabase/server';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect('/sign-in?next=/app');
  const { t } = await getDict();
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Brand href="/app" />
          <div className="flex items-center gap-2">
            <span className="hidden text-sm text-ink-2 sm:inline">{user.email}</span>
            <LangToggle />
            <form action="/auth/sign-out" method="post"><button className="btn btn-sm" type="submit">{t.signOut}</button></form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </div>
  );
}
