import { Languages } from 'lucide-react';
import { changeLanguage, language } from '../i18n';

export default function LanguageSelector() {
  return (
    <label className="relative flex items-center rounded-lg border border-slate-400/40 bg-white/80 text-slate-800 dark:bg-slate-800 dark:text-white">
      <Languages size={15} aria-hidden="true" className="pointer-events-none absolute left-2" />
      <select
        aria-label={language === 'it' ? 'Lingua' : 'Language'}
        className="cursor-pointer rounded-lg bg-transparent py-1.5 pl-7 pr-1 text-xs font-medium dark:bg-slate-800"
        value={language}
        onChange={event => changeLanguage(event.target.value === 'en' ? 'en' : 'it')}
      >
        <option value="it" lang="it">IT</option>
        <option value="en" lang="en">EN</option>
      </select>
    </label>
  );
}
