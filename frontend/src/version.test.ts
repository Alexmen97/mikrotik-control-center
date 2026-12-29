import { describe, it, expect } from 'vitest';
import { docsUrl } from './version';

describe('docsUrl', () => {
  const root = 'https://github.com/Alexmen97/mikrotik-control-center/blob/main/docs';

  it('opens the project documentation index', () => {
    expect(docsUrl()).toBe(root + '/README.md');
  });

  it('opens the Markdown document with or without a leading slash', () => {
    expect(docsUrl('adoption/')).toBe(root + '/adoption.md');
    expect(docsUrl('/adoption/')).toBe(root + '/adoption.md');
  });

  it('retains the section link', () => {
    expect(docsUrl('change-guard/#settings')).toBe(root + '/change-guard.md#settings');
  });
});
