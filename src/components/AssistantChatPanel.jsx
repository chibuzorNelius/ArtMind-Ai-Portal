import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bot,
  Check,
  Copy,
  ImagePlus,
  Maximize2,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { FormattedMessage } from './FormattedMessage.jsx';

export const WELCOME_PROMPTS = [
  'Help me discover art I might love.',
  'Explain the meaning behind an artwork.',
  'Recommend art based on my interests.',
  'Analyze an artwork for me.',
];

const MessageRow = memo(function MessageRow({ msg, onOpenArtwork }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unsupported
    }
  };

  if (msg.role === 'user') {
    return (
      <div className="flex justify-end animate-fade-up">
        <div className="max-w-[88%] sm:max-w-[85%] min-w-0 [overflow-wrap:anywhere] rounded-2xl rounded-br-sm bg-gradient-to-br from-[#1E3A8A] to-[#2347A3] text-[#FBF9F5] px-4 py-3 shadow-xs">
          <FormattedMessage text={msg.text} isUser />
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2.5 animate-fade-up">
      <div
        className="w-7 h-7 rounded-full bg-[#1C1917] text-[#FBF9F5] flex items-center justify-center shrink-0 mt-0.5"
        aria-hidden="true"
      >
        <Bot className="w-3.5 h-3.5" />
      </div>

      <div className="flex-1 min-w-0 space-y-3">
        <div className="rounded-2xl rounded-tl-sm bg-white border border-[#E5DFD3] px-3.5 sm:px-4 py-3.5 shadow-[0_2px_10px_-6px_rgba(28,25,23,0.12)] space-y-2.5 min-w-0 [overflow-wrap:anywhere]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-tabular text-[11px] uppercase tracking-wider text-[#78716C]">
              ArtMind AI
            </span>
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy assistant response"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] text-[#78716C] hover:text-[#1C1917] hover:bg-[#F3EFE7] transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3 h-3 text-[#14532D]" />
                  <span className="text-[#14532D]">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          <FormattedMessage text={msg.text} />

          {msg.referencedArtworks?.length > 0 && (
            <div className="pt-3 border-t border-[#E5DFD3] space-y-2">
              <p className="text-[11px] font-medium text-[#78716C]">
                Related works in the catalogue:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {msg.referencedArtworks.map((art) => (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => onOpenArtwork(art)}
                    className="flex items-center gap-2.5 p-2 rounded-xl border border-[#E5DFD3] bg-[#FBF9F5] hover:border-[#1E3A8A] hover:bg-[#F3EFE7]/70 text-left transition-colors cursor-pointer group"
                  >
                    <img
                      src={art.imagePath}
                      alt={art.title}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-lg object-cover shrink-0 bg-[#EBE6DF]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-sm font-semibold text-[#1C1917] truncate group-hover:text-[#1E3A8A]">
                        {art.title}
                      </p>
                      <p className="text-[11px] text-[#57534E] truncate">
                        {art.artist} · {art.date}
                      </p>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-[#78716C] group-hover:text-[#1E3A8A] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

export const AssistantChatPanel = memo(function AssistantChatPanel({
  artworks = [],
  messages = [],
  loading = false,
  error = '',
  lastFailedPrompt = '',
  pinnedArtwork = null,
  onClearPinnedArtwork,
  onPinArtwork,
  onSendMessage,
  onRetry,
  onReset,
  onOpenArtwork,
  onNavigate,
  onClose,
  mode = 'drawer', // 'drawer' | 'page'
  inputRef: externalInputRef = null,
}) {
  const [draft, setDraft] = useState('');
  const scrollContainerRef = useRef(null);
  const localInputRef = useRef(null);
  const composerRef = externalInputRef || localInputRef;

  const showcasePicks = useMemo(() => {
    const ids = ['art-001', 'art-027', 'art-049'];
    const found = ids.map((id) => artworks.find((a) => a.id === id)).filter(Boolean);
    return found.length ? found : artworks.slice(0, 3);
  }, [artworks]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (messages.length === 0 && !loading && !error) {
      el.scrollTop = 0;
      return;
    }
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages.length, loading, error]);

  const handleSubmit = async (e) => {
    e?.preventDefault();
    const clean = draft.trim();
    if (!clean || loading) return;
    setDraft('');
    if (composerRef.current) {
      composerRef.current.style.height = 'auto';
    }
    await onSendMessage(clean);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleDraftChange = (e) => {
    setDraft(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(112, e.target.scrollHeight)}px`;
  };

  const statusText = loading
    ? 'Consulting museum records…'
    : error
      ? 'Connection issue'
      : 'Art Curator · Ready';

  return (
    <div
      className={`flex flex-col bg-[#FBF9F5] ${
        mode === 'drawer'
          ? 'h-full min-h-0'
          : 'h-[min(74dvh,640px)] min-h-[380px] sm:min-h-[540px] sm:h-[min(75dvh,680px)]'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 sm:gap-3 px-3.5 sm:px-4 py-3 sm:py-3.5 border-b border-[#E5DFD3] bg-gradient-to-r from-[#FBF9F5] via-[#F6F1E7] to-[#F3EFE7] shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#1E3A8A] to-[#9A3412] text-[#FBF9F5] flex items-center justify-center shrink-0 shadow-xs">
            <Bot className="w-4.5 h-4.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-xl font-semibold text-[#1C1917] leading-none truncate">
              ArtMind AI
            </h2>
            <p className="text-[11px] text-[#57534E] mt-1 truncate">
              {statusText}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onReset}
              disabled={loading}
              aria-label="Start new conversation"
              title="New conversation"
              className="p-2.5 sm:p-2 rounded-lg text-[#57534E] hover:text-[#1C1917] hover:bg-[#EBE6DF]/70 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}

          {mode === 'drawer' && onNavigate && (
            <button
              type="button"
              onClick={() => {
                onClose?.();
                onNavigate('assistant');
              }}
              aria-label="Open full AI Art Assistant workspace"
              title="Open full workspace"
              className="p-2.5 sm:p-2 rounded-lg text-[#57534E] hover:text-[#1E3A8A] hover:bg-[#EBE6DF]/70 transition-colors cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          )}

          {mode === 'drawer' && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Assistant"
              title="Close (Esc)"
              className="p-2.5 sm:p-2 rounded-lg text-[#57534E] hover:text-[#1C1917] hover:bg-[#EBE6DF]/70 transition-colors cursor-pointer"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          )}
        </div>
      </div>

      {/* Active Context Banner (when user inspected or pinned a painting) */}
      {pinnedArtwork && (
        <div className="px-4 py-2 bg-[#F3EFE7] border-b border-[#E5DFD3] flex items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenArtwork?.(pinnedArtwork)}
            className="flex items-center gap-2 min-w-0 text-left group cursor-pointer"
          >
            <img
              src={pinnedArtwork.imagePath}
              alt={pinnedArtwork.title}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-md object-cover shrink-0 bg-[#EBE6DF]"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#1E3A8A] truncate">
                Focused work: {pinnedArtwork.title}
              </p>
              <p className="text-[10px] text-[#57534E] truncate">{pinnedArtwork.artist}</p>
            </div>
          </button>
          {onClearPinnedArtwork && (
            <button
              type="button"
              onClick={onClearPinnedArtwork}
              aria-label="Clear focused artwork context"
              className="p-1 rounded text-[#78716C] hover:text-[#1C1917] cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Conversation Body / Welcome Screen */}
      <div
        ref={scrollContainerRef}
        className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-5 space-y-4 artmind-scroll"
      >
        {messages.length === 0 ? (
          <div className="space-y-5 py-1 sm:py-2 animate-fade-up">
            <div className="rounded-2xl bg-gradient-to-br from-[#F3EFE7] to-[#EFE8DA] border border-[#E5DFD3] p-4 sm:p-5 space-y-2.5">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#1E3A8A]">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Museum Guide & Visual Companion</span>
              </div>
              <h3 className="font-display text-xl sm:text-2xl font-semibold text-[#1C1917] leading-snug">
                Hello! I’m ArtMind AI. Let’s explore art together.
              </h3>
              <p className="text-xs text-[#57534E] leading-relaxed">
                Ask about brushwork, color harmonies, or historical meaning across{' '}
                {artworks.length ? `${artworks.length} public-domain paintings` : 'our public-domain paintings'}
                —or start with a question below.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#78716C]">
                Starter Prompts
              </p>
              <div className="grid grid-cols-1 gap-2">
                {WELCOME_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => onSendMessage(prompt)}
                    disabled={loading}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl border border-[#E5DFD3] bg-white hover:border-[#1E3A8A] hover:bg-[#F3EFE7]/60 text-xs font-medium text-[#1C1917] flex items-center justify-between gap-2 transition-all cursor-pointer group"
                  >
                    <span>{prompt}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#78716C] group-hover:text-[#1E3A8A] group-hover:translate-x-0.5 transition-transform shrink-0" />
                  </button>
                ))}
              </div>
            </div>

            {showcasePicks.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[#78716C]">
                    Quick Spotlight Context
                  </p>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose?.();
                        onNavigate('recognition');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E3A8A] hover:underline cursor-pointer shrink-0"
                    >
                      <ImagePlus className="w-3 h-3" />
                      <span>Upload image</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                  {showcasePicks.map((art) => (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() => {
                        onPinArtwork?.(art.id);
                        onSendMessage(`Tell me about "${art.title}" by ${art.artist} and what makes it notable.`);
                      }}
                      disabled={loading}
                      className="min-w-0 text-left group rounded-xl border border-[#E5DFD3] bg-white p-1.5 hover:border-[#1E3A8A] transition-colors cursor-pointer"
                    >
                      <img
                        src={art.imagePath}
                        alt={art.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-14 rounded-lg object-cover bg-[#EBE6DF]"
                      />
                      <p className="text-[11px] font-medium text-[#1C1917] mt-1.5 truncate group-hover:text-[#1E3A8A]">
                        {art.title}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          messages.map((msg, idx) => (
            <MessageRow key={msg.id || idx} msg={msg} onOpenArtwork={onOpenArtwork} />
          ))
        )}

        {loading && messages[messages.length - 1]?.role !== 'assistant' && (
          <div className="flex items-start gap-2.5 animate-fade-up" aria-live="polite">
            <div
              className="w-7 h-7 rounded-full bg-[#1C1917] text-[#FBF9F5] flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <Bot className="w-3.5 h-3.5" />
            </div>
            <div className="rounded-2xl rounded-tl-sm bg-white border border-[#E5DFD3] px-4 py-3 inline-flex items-center gap-2.5">
              <div className="flex items-center gap-1" aria-hidden="true">
                <span className="w-1.5 h-1.5 rounded-full bg-[#1E3A8A] typing-dot" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#1E3A8A] typing-dot" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#1E3A8A] typing-dot" />
              </div>
              <span className="text-xs text-[#57534E]">Exploring catalogue records…</span>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-[#9A3412]/35 bg-[#FEF2F2] p-3.5 text-xs text-[#9A3412] flex items-start justify-between gap-3 animate-fade-up"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">System Notice</p>
                <p className="leading-relaxed text-[#7C2D12]">{error}</p>
              </div>
            </div>
            {lastFailedPrompt && (
              <button
                type="button"
                onClick={onRetry}
                disabled={loading}
                className="px-3 py-1.5 rounded-lg border border-[#9A3412] text-[#9A3412] hover:bg-[#9A3412] hover:text-white inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Anchored Composer */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-[#E5DFD3] bg-[#F3EFE7]/75 p-3 sm:p-4 shrink-0 space-y-1.5"
      >
        <div className="flex items-end gap-2 bg-white border border-[#D6CEBE] rounded-xl px-3 py-2 focus-within:border-[#1E3A8A] transition-colors">
          <label htmlFor={`assistant-composer-${mode}`} className="sr-only">
            Message ArtMind AI
          </label>
          <textarea
            ref={composerRef}
            id={`assistant-composer-${mode}`}
            rows={1}
            value={draft}
            onChange={handleDraftChange}
            onKeyDown={handleKeyDown}
            placeholder="Ask about a painting or style…"
            className="flex-1 resize-none bg-transparent text-sm text-[#1C1917] placeholder:text-[#78716C] focus:outline-none max-h-28 leading-snug py-1"
          />
          <button
            type="submit"
            disabled={loading || !draft.trim()}
            aria-label="Send message"
            className="w-9 h-9 rounded-lg bg-[#1E3A8A] text-[#FBF9F5] hover:bg-[#172554] disabled:opacity-40 transition-colors flex items-center justify-center shrink-0 cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
        <p className="hidden sm:block text-[10px] text-[#78716C] px-1">
          Press Enter to send · Shift+Enter for a new line
        </p>
      </form>
    </div>
  );
});
