'use strict';

// Resolve the native preference before the first paint. Keep the chosen mode
// separate from the current palette so an OS change never overrides a fixed theme.
const appearance = (() => {
  const root = document.documentElement;
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  const modes = new Map([['system', 'Sistema'], ['light', 'Chiaro'], ['dark', 'Scuro']]);

  function apply() {
    const mode = root.dataset.themeMode;
    root.dataset.theme = mode === 'system' ? (systemDark.matches ? 'dark' : 'light') : mode;
  }

  function select(mode) {
    root.dataset.themeMode = modes.has(mode) ? mode : 'system';
    apply();
  }

  select(window.__mccTheme);
  systemDark.addEventListener('change', () => {
    if (root.dataset.themeMode === 'system') apply();
  });
  return { modes, select, get current() { return root.dataset.themeMode; } };
})();
