import { useMemo } from 'react';
import { ArrowRight, Layers, Sparkles } from 'lucide-react';
import { ArtworkImage } from './ArtworkImage.jsx';
import { AssistantChatPanel } from './AssistantChatPanel.jsx';

const COMPARISON_PROMPTS = [
  'Compare Impressionist brushwork with Baroque chiaroscuro using examples from ArtMind.',
  'What distinguishes Piet Mondrian’s De Stijl abstraction?',
  'Explain what tempera on wood panel means in early Renaissance religious paintings.',
  'Recommend peaceful mountain landscapes in the collection.',
];

export function ArtAssistantView({
  artworks,
  chatState,
  onOpenArtwork,
  onNavigate,
  composerInputRef,
}) {
  const { compareA, compareB, setCompareA, setCompareB, loading, sendMessage } = chatState;

  const selectedWorks = useMemo(
    () =>
      [compareA, compareB]
        .filter(Boolean)
        .map((id) => artworks.find((a) => a.id === id))
        .filter(Boolean),
    [compareA, compareB, artworks],
  );

  const triggerComparison = () => {
    if (selectedWorks.length === 2) {
      sendMessage(
        `Compare "${selectedWorks[0].title}" by ${selectedWorks[0].artist} and "${selectedWorks[1].title}" by ${selectedWorks[1].artist} across composition, medium, palette, and period context.`,
      );
    } else if (selectedWorks.length === 1) {
      sendMessage(
        `Tell me about "${selectedWorks[0].title}" by ${selectedWorks[0].artist}: its technique, composition, and historical context.`,
      );
    }
  };

  return (
    <main className="max-w-[1320px] mx-auto px-4 sm:px-8 pt-8 sm:pt-10 pb-20 space-y-8">
      <header className="border-b border-[#E5DFD3] pb-7 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="max-w-3xl min-w-0">
          <p className="font-mono-tabular text-xs uppercase tracking-[0.2em] text-[#78716C] mb-2">
            Grounded Art-Historical Inquiry
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-medium text-[#1C1917] text-balance break-words">
            AI Art Assistant
          </h1>
          <p className="text-[15px] text-[#57534E] mt-2 leading-relaxed">
            Explore painting techniques, compare two works side by side, and ask art-historical
            questions grounded in ArtMind’s{' '}
            {artworks.length ? `${artworks.length}-work ` : ''}verified catalogue.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate?.('recognition')}
          className="px-4 py-2.5 rounded-xl text-xs font-medium border border-[#D6CEBE] bg-[#F3EFE7] text-[#1C1917] hover:border-[#1E3A8A] hover:text-[#1E3A8A] transition-colors inline-flex items-center gap-2 self-start lg:self-auto cursor-pointer sm:whitespace-nowrap shrink-0"
        >
          <span>Open AI Recognition Studio</span>
          <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Context / Comparison Sidebar */}
        <aside className="lg:col-span-4 min-w-0 rounded-2xl border border-[#E5DFD3] bg-[#F3EFE7]/75 p-4 sm:p-6 space-y-5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#1E3A8A]/10 text-[#1E3A8A] flex items-center justify-center shrink-0 mt-0.5">
              <Layers className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-medium text-[#1C1917] leading-tight">
                Painting Comparison Context
              </h2>
              <p className="text-xs text-[#57534E] mt-1">
                Pin one or two works from the catalogue to ask focused questions or compare them.
              </p>
            </div>
          </div>

          <div className="space-y-3 min-w-0">
            <div className="min-w-0">
              <label htmlFor="compare-a" className="block text-xs font-medium text-[#44403C] mb-1.5">
                Primary Painting
              </label>
              <select
                id="compare-a"
                value={compareA}
                onChange={(e) => setCompareA(e.target.value)}
                className="w-full min-w-0 max-w-full px-3 py-2.5 rounded-xl text-xs bg-white border border-[#D6CEBE] text-[#1C1917] focus:outline-none focus:border-[#1E3A8A]"
              >
                <option value="">None selected</option>
                {artworks.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} — {a.artist}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label htmlFor="compare-b" className="block text-xs font-medium text-[#44403C] mb-1.5">
                Comparison Painting (Optional)
              </label>
              <select
                id="compare-b"
                value={compareB}
                onChange={(e) => setCompareB(e.target.value)}
                className="w-full min-w-0 max-w-full px-3 py-2.5 rounded-xl text-xs bg-white border border-[#D6CEBE] text-[#1C1917] focus:outline-none focus:border-[#1E3A8A]"
              >
                <option value="">None selected</option>
                {artworks.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} — {a.artist}
                  </option>
                ))}
              </select>
            </div>

            {selectedWorks.length > 0 && (
              <div className="space-y-3 pt-2">
                <div className="grid grid-cols-2 gap-2.5">
                  {selectedWorks.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onOpenArtwork(w)}
                      className="min-w-0 text-left group cursor-pointer rounded-xl overflow-hidden border border-[#E5DFD3] bg-white p-1.5 hover:border-[#1E3A8A] transition-colors"
                    >
                      <ArtworkImage
                        src={w.imagePath}
                        alt={w.title}
                        title={w.title}
                        aspectRatio="4 / 3"
                        className="rounded-lg"
                      />
                      <p className="text-[11px] font-medium text-[#1C1917] mt-1.5 px-0.5 line-clamp-1 group-hover:text-[#1E3A8A]">
                        {w.title}
                      </p>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={triggerComparison}
                  disabled={loading}
                  className="w-full px-4 py-2.5 rounded-xl text-xs font-medium bg-[#1C1917] text-[#FBF9F5] hover:bg-[#1E3A8A] disabled:opacity-50 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {selectedWorks.length === 2 ? 'Compare Selected Paintings' : 'Discuss Selected Painting'}
                  </span>
                </button>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[#D6CEBE] space-y-2.5">
            <p className="text-xs font-medium uppercase tracking-wider text-[#78716C]">
              Curatorial Inquiries
            </p>
            <div className="space-y-2">
              {COMPARISON_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(q)}
                  disabled={loading}
                  className="w-full text-left text-xs text-[#44403C] hover:text-[#1E3A8A] bg-white/70 hover:bg-white px-3 py-2 rounded-xl border border-[#E5DFD3] hover:border-[#1E3A8A]/50 transition-all cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Shared Modern Conversation Panel */}
        <section
          className="lg:col-span-8 min-w-0 rounded-2xl border border-[#D6CEBE] overflow-hidden shadow-[0_14px_38px_-18px_rgba(28,25,23,0.16)]"
          aria-label="Curator Conversation"
        >
          <AssistantChatPanel
            mode="page"
            artworks={artworks}
            messages={chatState.messages}
            loading={chatState.loading}
            error={chatState.error}
            lastFailedPrompt={chatState.lastFailedPrompt}
            pinnedArtwork={selectedWorks[0] || null}
            onClearPinnedArtwork={selectedWorks[0] ? () => setCompareA('') : undefined}
            onPinArtwork={chatState.pinPrimaryArtwork}
            onSendMessage={chatState.sendMessage}
            onRetry={chatState.retryLast}
            onReset={chatState.resetChat}
            onOpenArtwork={onOpenArtwork}
            onNavigate={onNavigate}
            inputRef={composerInputRef}
          />
        </section>
      </div>
    </main>
  );
}
