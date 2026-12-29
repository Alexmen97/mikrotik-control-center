import { describe, expect, it } from 'vitest';
import { uiText } from './i18n';
import italian from './it.json';

describe('interface translations', () => {
  it('preserves every interpolation in Italian', () => {
    const slots = (text: string) => (text.match(/\{\{\d+\}\}/g) ?? []).sort();
    const broken = Object.entries(italian).filter(([key, value]) =>
      !value.trim() || slots(key).join() !== slots(value).join());
    expect(broken).toEqual([]);
  });

  it('inserts device values only once and keeps literal dollar signs', () => {
    expect(uiText('{{1}} / {{0}}', '$&', '{{0}}')).toBe('{{0}} / $&');
  });
});
