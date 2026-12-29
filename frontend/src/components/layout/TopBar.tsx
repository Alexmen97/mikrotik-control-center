import { uiText } from '../../i18n';
import { useNavigate } from 'react-router-dom';
import { Sun, Moon, LogOut, Menu, BookOpen } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useThemeStore } from '../../store/themeStore';
import GlobalSearch from './GlobalSearch';
import LanguageSelector from '../LanguageSelector';
import { docsUrl } from '../../version';
import { useQuery } from '@tanstack/react-query';
import { settingsApi, signOut } from '../../services/api';

interface TopBarProps {
  onMenuClick: () => void;
}

export default function TopBar({ onMenuClick }: TopBarProps) {
  const { user } = useAuthStore();
  const { data: appSettings } = useQuery({
    queryKey: ['app-settings'],
    queryFn: () => settingsApi.get().then((r) => r.data),
    staleTime: 300_000,
  });
  const docsEnabled = appSettings?.['docs_link_enabled'] !== false;
  const { theme, toggleTheme } = useThemeStore();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  const initial = (user?.username?.[0] ?? 'A').toUpperCase();

  return (
    <header
      className="h-[54px] flex-shrink-0 flex items-center gap-1 px-2 sm:gap-3 sm:px-[22px]"
      style={{ background: 'var(--bg)', borderBottom: '1px solid var(--line)' }}
    >
      {/* Hamburger — mobile only */}
      <button
        onClick={onMenuClick}
        className="md:hidden p-2 rounded-lg transition-colors flex-shrink-0"
        style={{ color: 'var(--ink-3)' }}
        aria-label={uiText("Open menu")}
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Search */}
      <div className="min-w-0 flex-1">
        <GlobalSearch />
      </div>

      <div className="flex items-center sm:gap-2 flex-shrink-0">
        <LanguageSelector />
        {/* Theme toggle */}
        <button
          onClick={toggleTheme}
          className="p-[7px] rounded-lg transition-colors"
          style={{ color: 'var(--ink-3)' }}
          title={theme === 'light' ? uiText('Switch to dark mode') : uiText('Switch to light mode')}
        >
          {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
        </button>

        {/* User chip */}
        <div
          className="flex items-center gap-[8px] px-[10px] py-[4px] rounded-[6px]"
          style={{ background: 'var(--surface-2)' }}
        >
          <div
            className="w-[22px] h-[22px] rounded-full flex items-center justify-center text-[11px] font-bold flex-shrink-0"
            style={{
              background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
              color: 'var(--accent-fg)',
            }}
          >
            {initial}
          </div>
          <span className="hidden sm:inline text-[13px] font-medium" style={{ color: 'var(--ink-2)' }}>
            {user?.username}
          </span>
        </div>

        {/* Documentation. Points at the series this build belongs to rather than
            "latest", so the pages describe the version actually running. Hidden
            in Dark Site Mode, where the site cannot be reached. */}
        {docsEnabled && (
        <a
          href={docsUrl()}
          target="_blank"
          rel="noopener noreferrer"
          className="p-[7px] rounded-lg transition-colors hover:text-accent"
          style={{ color: 'var(--ink-4)' }}
          title={uiText("Documentation")}
          aria-label={uiText("Open the documentation in a new tab")}
        >
          <BookOpen className="w-4 h-4" />
        </a>
        )}

        {/* Logout */}
        <button
          onClick={handleLogout}
          className="p-[7px] rounded-lg transition-colors hover:text-bad"
          style={{ color: 'var(--ink-4)' }}
          title={uiText("Logout")}
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
