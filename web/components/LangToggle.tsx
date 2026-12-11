import { setLang } from '@/app/actions';
import { getDict } from '@/lib/i18n';

export async function LangToggle() {
  const { t, lang } = await getDict();
  return (
    <form action={setLang}>
      <input type="hidden" name="lang" value={lang === 'mk' ? 'en' : 'mk'} />
      <button className="btn btn-sm" type="submit">{t.language}</button>
    </form>
  );
}
