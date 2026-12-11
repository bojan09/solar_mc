import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Brand } from '@/components/Brand';
import { LangToggle } from '@/components/LangToggle';
import { getDict } from '@/lib/i18n';
import { currentUser } from '@/lib/supabase/server';
import { supabaseConfigured } from '@/lib/supabase/env';

export default async function Home() {
  const { t } = await getDict();
  if (supabaseConfigured() && (await currentUser())) redirect('/app');
  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col px-4">
      <header className="flex items-center justify-between py-4"><Brand /><div className="flex gap-2"><LangToggle /><Link className="btn btn-primary btn-sm" href="/sign-in">{t.signIn}</Link></div></header>
      <section className="flex flex-1 flex-col justify-center gap-6 py-12">
        <p className="badge w-fit bg-brand-soft text-brand">{t.brandTag}</p>
        <h1 className="max-w-2xl text-4xl font-bold leading-tight md:text-5xl">{t.landTitle}</h1>
        <p className="max-w-xl text-lg text-ink-2">{t.landLead}</p>
        <div className="flex flex-wrap gap-3">
          <Link className="btn btn-primary" href="/sign-in">{t.signIn}</Link>
          <a className="btn" href="https://solarmc.vercel.app/">{t.tryDemo}</a>
        </div>
        <p className="text-sm text-ink-2">{t.demoNote}</p>
      </section>
    </main>
  );
}
