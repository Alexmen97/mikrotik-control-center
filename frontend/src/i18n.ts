import italian from './it.json';

const storageKey = 'mikrotik-language';
type Language = 'it' | 'en';

function readLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  try {
    return localStorage.getItem(storageKey) === 'en' ? 'en' : 'it';
  } catch {
    return 'it';
  }
}

export const language = readLanguage();
export const locale = language === 'it' ? 'it-IT' : undefined;

export function changeLanguage(next: Language) {
  if (next === language) return;
  localStorage.setItem(storageKey, next);
  // Reload so module-level menu entries and formatters use the same language.
  window.location.reload();
}

// Only look up interface copy. Interpolate device values after translation.
export function uiText(message: string, ...values: unknown[]): string {
  const text = language === 'it' && Object.prototype.hasOwnProperty.call(italian, message)
    ? italian[message as keyof typeof italian] : message;
  if (!values.length) return text;
  return text.replace(/\{\{(\d+)\}\}/g, (_, index) => String(values[Number(index)]));
}
