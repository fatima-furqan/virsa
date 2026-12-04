import type { User } from 'firebase/auth';

export type ActiveSection = 'browse' | 'ask' | 'submit' | 'about';

interface HeaderProps {
  activeSection: ActiveSection;
  onNavigate: (section: ActiveSection) => void;
  user: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function Header({
  activeSection,
  onNavigate,
  user,
  authLoading,
  onSignIn,
  onSignOut,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#F7F4EE]/95 backdrop-blur-sm border-b border-stone-300/80">
      <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('browse')}
          className="font-display text-2xl font-semibold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1E3A8A]"
        >
          Virsa
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600"
        >
          <button
            type="button"
            onClick={() => onNavigate('browse')}
            className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
              activeSection === 'browse'
                ? 'text-[#1C1917] border-b border-[#1C1917]'
                : 'hover:text-[#1C1917]'
            }`}
          >
            Browse Archive
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ask')}
            className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
              activeSection === 'ask'
                ? 'text-[#1C1917] border-b border-[#1C1917]'
                : 'hover:text-[#1C1917]'
            }`}
          >
            Ask the Archive
          </button>
          <button
            type="button"
            onClick={() => onNavigate('submit')}
            className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
              activeSection === 'submit'
                ? 'text-[#1C1917] border-b border-[#1C1917]'
                : 'hover:text-[#1C1917]'
            }`}
          >
            Submit Heritage
          </button>
          <button
            type="button"
            onClick={() => onNavigate('about')}
            className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
              activeSection === 'about'
                ? 'text-[#1C1917] border-b border-[#1C1917]'
                : 'hover:text-[#1C1917]'
            }`}
          >
            About
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              disabled={authLoading}
              title={`Signed in as ${user.displayName || user.email || 'Contributor'}`}
              className="px-4 py-2 text-xs font-medium text-[#1C1917] border border-stone-400 rounded-md hover:bg-[#EFEAE0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign out ({(user.displayName || 'Contributor').split(' ')[0]})
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authLoading}
              className="px-4 py-2 text-xs font-medium text-[#F7F4EE] bg-[#1E3A8A] rounded-md hover:bg-[#172E6E] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {authLoading ? 'Connecting...' : 'Sign in'}
            </button>
          )}
        </div>
      </div>

      {/* Compact mobile nav row */}
      <nav
        aria-label="Mobile"
        className="flex md:hidden items-center gap-5 px-6 pb-3 text-xs font-medium text-stone-600 overflow-x-auto"
      >
        <button
          type="button"
          onClick={() => onNavigate('browse')}
          className={`whitespace-nowrap shrink-0 ${activeSection === 'browse' ? 'text-[#1C1917] underline underline-offset-4' : ''}`}
        >
          Browse Archive
        </button>
        <button
          type="button"
          onClick={() => onNavigate('ask')}
          className={`whitespace-nowrap shrink-0 ${activeSection === 'ask' ? 'text-[#1C1917] underline underline-offset-4' : ''}`}
        >
          Ask the Archive
        </button>
        <button
          type="button"
          onClick={() => onNavigate('submit')}
          className={`whitespace-nowrap shrink-0 ${activeSection === 'submit' ? 'text-[#1C1917] underline underline-offset-4' : ''}`}
        >
          Submit Heritage
        </button>
        <button
          type="button"
          onClick={() => onNavigate('about')}
          className={`whitespace-nowrap shrink-0 ${activeSection === 'about' ? 'text-[#1C1917] underline underline-offset-4' : ''}`}
        >
          About
        </button>
      </nav>
    </header>
  );
}
