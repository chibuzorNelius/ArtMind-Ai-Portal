import { useEffect, useState } from 'react';
import { Bot, X } from 'lucide-react';
import { AssistantChatPanel } from './AssistantChatPanel.jsx';

export function FloatingAiAssistant({
  isOpen,
  onToggle,
  onClose,
  activeView,
  modalOpen,
  artworks,
  pinnedArtwork,
  onClearPinnedArtwork,
  onPinArtwork,
  chatState,
  onOpenArtwork,
  onNavigate,
  onFocusPageComposer,
}) {
  const [showTooltip, setShowTooltip] = useState(false);
  const [mobileViewportStyle, setMobileViewportStyle] = useState(undefined);

  // Close drawer with Escape (unless an artwork modal is stacked on top)
  useEffect(() => {
    if (!isOpen || modalOpen) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, modalOpen, onClose]);

  // Adapt mobile drawer height/offset when virtual keyboard resizes visualViewport
  useEffect(() => {
    if (!isOpen || activeView === 'assistant' || typeof window === 'undefined') {
      setMobileViewportStyle(undefined);
      return;
    }

    const updateViewportBox = () => {
      if (window.innerWidth >= 640) {
        setMobileViewportStyle(undefined);
        return;
      }
      const vv = window.visualViewport;
      if (!vv) {
        setMobileViewportStyle(undefined);
        return;
      }
      const pad = 8;
      setMobileViewportStyle({
        top: `${Math.max(pad, Math.round(vv.offsetTop + pad))}px`,
        height: `${Math.max(260, Math.round(vv.height - pad * 2))}px`,
        bottom: 'auto',
      });
    };

    updateViewportBox();
    window.addEventListener('resize', updateViewportBox);
    window.visualViewport?.addEventListener('resize', updateViewportBox);
    window.visualViewport?.addEventListener('scroll', updateViewportBox);
    return () => {
      window.removeEventListener('resize', updateViewportBox);
      window.visualViewport?.removeEventListener('resize', updateViewportBox);
      window.visualViewport?.removeEventListener('scroll', updateViewportBox);
    };
  }, [isOpen, activeView]);

  const handleLauncherClick = () => {
    if (activeView === 'assistant') {
      // Prevent duplicate chat windows on the dedicated AI Assistant page
      onFocusPageComposer?.();
      return;
    }
    onToggle();
  };

  const unreadBadge = chatState.messages.length > 0 && !isOpen && activeView !== 'assistant';

  return (
    <>
      {/* Floating Chat Drawer (not shown on dedicated Assistant page to prevent duplicate panels) */}
      {isOpen && activeView !== 'assistant' && (
        <section
          id="artmind-assistant-drawer"
          role="dialog"
          aria-modal="false"
          aria-label="ArtMind AI Assistant"
          style={mobileViewportStyle}
          className="fixed z-[48] inset-2 sm:inset-auto sm:bottom-24 sm:right-6 sm:w-[min(430px,calc(100vw-3rem))] sm:h-[min(640px,calc(100dvh-7.5rem))] bg-[#FBF9F5] rounded-2xl border border-[#D6CEBE] shadow-[0_24px_60px_-15px_rgba(28,25,23,0.28)] overflow-hidden animate-drawer-in flex flex-col"
        >
          <AssistantChatPanel
            mode="drawer"
            artworks={artworks}
            messages={chatState.messages}
            loading={chatState.loading}
            error={chatState.error}
            lastFailedPrompt={chatState.lastFailedPrompt}
            pinnedArtwork={pinnedArtwork}
            onClearPinnedArtwork={onClearPinnedArtwork}
            onPinArtwork={onPinArtwork}
            onSendMessage={chatState.sendMessage}
            onRetry={chatState.retryLast}
            onReset={chatState.resetChat}
            onOpenArtwork={(art) => {
              onClose();
              onOpenArtwork(art);
            }}
            onNavigate={onNavigate}
            onClose={onClose}
          />
        </section>
      )}

      {/* Fixed-position Floating Launcher on Every Page */}
      <div
        className={`fixed z-[48] bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-[max(1.25rem,env(safe-area-inset-right))] flex items-center gap-2.5 ${
          isOpen && activeView !== 'assistant' ? 'hidden sm:flex' : 'flex'
        }`}
      >
        {showTooltip && !isOpen && (
          <div
            role="tooltip"
            className="hidden sm:block px-3 py-1.5 rounded-lg bg-[#1C1917] text-[#FBF9F5] text-xs font-medium shadow-md whitespace-nowrap pointer-events-none"
          >
            {activeView === 'assistant' ? 'Focus ArtMind AI' : 'Ask ArtMind AI'}
          </div>
        )}

        <button
          type="button"
          onClick={handleLauncherClick}
          onMouseEnter={() => setShowTooltip(true)}
          onMouseLeave={() => setShowTooltip(false)}
          onFocus={() => setShowTooltip(true)}
          onBlur={() => setShowTooltip(false)}
          aria-label={
            isOpen && activeView !== 'assistant' ? 'Close ArtMind AI Assistant' : 'Ask ArtMind AI'
          }
          aria-expanded={activeView === 'assistant' ? true : isOpen}
          aria-controls={activeView === 'assistant' ? undefined : 'artmind-assistant-drawer'}
          title={activeView === 'assistant' ? 'ArtMind AI Assistant active' : 'Ask ArtMind AI'}
          className="relative w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#1E3A8A] via-[#24449F] to-[#9A3412] text-[#FBF9F5] shadow-[0_12px_28px_-6px_rgba(30,58,138,0.45)] hover:shadow-[0_16px_34px_-6px_rgba(30,58,138,0.55)] hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A]"
        >
          {!isOpen && (
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-2xl border border-[#1E3A8A]/45 launcher-halo pointer-events-none"
            />
          )}
          {isOpen && activeView !== 'assistant' ? (
            <X className="w-5 h-5" aria-hidden="true" />
          ) : (
            <Bot className="w-6 h-6" aria-hidden="true" />
          )}
          {unreadBadge && (
            <span
              className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-[#9A3412] text-[#FBF9F5] font-mono-tabular text-[10px] font-semibold flex items-center justify-center border-2 border-[#FBF9F5]"
              aria-label={`${chatState.messages.length} conversation messages`}
            >
              {chatState.messages.length}
            </span>
          )}
        </button>
      </div>
    </>
  );
}
