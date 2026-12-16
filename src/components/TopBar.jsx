import { useEffect, useState } from 'react';
import { Lock, Menu, X } from 'lucide-react';

const NAV_ITEMS = [
  { id: 'gallery', label: 'Gallery', protected: false },
  { id: 'recognition', label: 'AI Recognition', protected: true },
  { id: 'assistant', label: 'Art Assistant', protected: true },
  { id: 'dashboard', label: 'Dashboard', protected: true },
  { id: 'analytics', label: 'Analytics', protected: true },
];

export function TopBar({ activeView, onNavigate, user, authReady, onSignIn, onSignOut }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const handleNav = (viewId) => {
    onNavigate(viewId);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FBF9F5]/95 backdrop-blur-md border-b border-[#E5DFD3]">
      <div className="max-w-[1400px] mx-auto px-3.5 sm:px-8 h-16 flex items-center justify-between gap-2 sm:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('gallery')}
          className="font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A]"
        >
          ArtMind
        </button>

        {/* Zone 2: 5 concise single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            const showLock = item.protected && authReady && !user;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                aria-current={isActive ? 'page' : undefined}
                title={showLock ? `${item.label} (Sign in required)` : item.label}
                className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors duration-150 inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A] ${
                  isActive
                    ? 'text-[#1E3A8A] border-[#1E3A8A]'
                    : 'text-[#57534E] border-transparent hover:text-[#1C1917] hover:border-[#D6CEBE]'
                }`}
              >
                <span>{item.label}</span>
                {showLock && <Lock className="w-3 h-3 opacity-60 shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action + mobile menu toggle */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0 min-w-0">
          {authReady && user ? (
            <button
              type="button"
              onClick={onSignOut}
              title={`Signed in as ${user.displayName || user.email}. Click to sign out.`}
              className="max-w-[125px] sm:max-w-none truncate px-3 sm:px-4 py-2 rounded-xl text-xs font-medium text-[#1C1917] border border-[#D6CEBE] bg-[#F3EFE7] hover:bg-[#EBE6DF] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
            >
              Sign Out ({(user.displayName || 'Collector').split(' ')[0]})
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              aria-current={activeView === 'signin' ? 'page' : undefined}
              className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] ${
                activeView === 'signin'
                  ? 'bg-[#1E3A8A] text-[#FBF9F5]'
                  : 'text-[#FBF9F5] bg-[#1C1917] hover:bg-[#1E3A8A]'
              }`}
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            className="md:hidden p-2.5 rounded-lg text-[#1C1917] hover:bg-[#F3EFE7] cursor-pointer"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          className="md:hidden border-t border-[#E5DFD3] bg-[#FBF9F5] px-4 py-3 flex flex-col gap-1"
          aria-label="Mobile navigation"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            const showLock = item.protected && authReady && !user;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`text-left px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                  isActive ? 'bg-[#F3EFE7] text-[#1E3A8A]' : 'text-[#57534E] hover:bg-[#F3EFE7]'
                }`}
              >
                <span>{item.label}</span>
                {showLock && <Lock className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
