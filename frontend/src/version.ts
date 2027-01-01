export const APP_VERSION = 'v1.0.2';

const DOCS_BASE = 'https://github.com/Alexmen97/mikrotik-control-center/blob/main/docs';

export function docsUrl(path = ''): string {
  const [page, anchor] = path.split('#');
  const file = page.replace(/^\/|\/$/g, '') || 'README';
  return `${DOCS_BASE}/${file}.md${anchor ? '#' + anchor : ''}`;
}
