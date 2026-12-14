import { useEffect, useState } from 'react';
import { ArrowRight, Loader2, RefreshCw, Send, Sparkles } from 'lucide-react';
import { ArtworkImage } from './ArtworkImage.jsx';

const STARTER_PROMPTS = [
  'Compare Impressionist brushwork with Baroque chiaroscuro using examples from ArtMind.',
  'Recommend peaceful mountain landscapes in the collection.',
  'What distinguishes Piet Mondrian’s De Stijl abstraction?',
  'Explain what tempera on wood panel means in early Renaissance religious paintings.',
];

export function ArtAssistantView({
  artworks,
  initialContextArtwork,
  onOpenArtwork,
}) {
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Welcome to the ArtMind Curatorial Desk. Ask about painting movements, artistic materials, or select up to two works below to compare them side by side.',
      referencedArtworks: [],
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastFailedPrompt, setLastFailedPrompt] = useState('');
  const [compareA, setCompareA] = useState(initialContextArtwork?.id || '');
  const [compareB, setCompareB] = useState('');

  useEffect(() => {
    if (initialContextArtwork?.id) {
      setCompareA(initialContextArtwork.id);
    }
  }, [initialContextArtwork?.id]);

  const selectedWorks = [compareA, compareB]
    .filter(Boolean)
    .map((id) => artworks.find((a) => a.id === id))
    .filter(Boolean);

  const sendMessage = async (promptText) => {
    const trimmed = String(promptText || '').trim();
    if (!trimmed || loading) return;

    setError('');
    setLastFailedPrompt('');
    const userMsg = { role: 'user', text: trimmed, referencedArtworks: [] };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
          contextArtworkIds: [compareA, compareB].filter(Boolean),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Assistant could not respond.');
      }

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.reply,
          referencedArtworks: data.referencedArtworks || [],
        },
      ]);
    } catch (err) {
      setError(err.message || 'Unable to reach AI Art Assistant.');
      setLastFailedPrompt(trimmed);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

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
    <main className="max-w-[1280px] mx-auto px-4 sm:px-8 pt-10 pb-16 space-y-8">
      <header className="border-b border-[#E5DFD3] pb-6 max-w-3xl">
        <p className="font-mono-tabular text-xs uppercase tracking-[0.2em] text-[#78716C] mb-2">
          Grounded Art-Historical Inquiry
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-medium text-[#1C1917] text-balance">
          AI Art Assistant
        </h1>
        <p className="text-[15px] text-[#57534E] mt-2 leading-relaxed">
          Explore techniques, compare paintings, and navigate ArtMind’s 100-work catalogue.
          Verified archive facts are grounded in retrieved museum records and distinguished from AI
          commentary.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Context / Comparison Sidebar */}
        <aside className="lg:col-span-4 border border-[#E5DFD3] bg-[#F3EFE7]/70 p-5 space-y-5">
          <div>
            <h2 className="font-display text-2xl font-medium text-[#1C1917]">
              Painting Comparison Context
            </h2>
            <p className="text-xs text-[#78716C] mt-1">
              Pin one or two works from the catalogue to ask focused questions or compare them.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="compare-a" className="block text-xs font-medium text-[#57534E] mb-1">
                Primary Painting
              </label>
              <select
                id="compare-a"
                value={compareA}
                onChange={(e) => setCompareA(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#FBF9F5] border border-[#D6CEBE] text-[#1C1917]"
              >
                <option value="">None selected</option>
                {artworks.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} — {a.artist}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="compare-b" className="block text-xs font-medium text-[#57534E] mb-1">
                Comparison Painting (Optional)
              </label>
              <select
                id="compare-b"
                value={compareB}
                onChange={(e) => setCompareB(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#FBF9F5] border border-[#D6CEBE] text-[#1C1917]"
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
                <div className="grid grid-cols-2 gap-2">
                  {selectedWorks.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onOpenArtwork(w)}
                      className="text-left group cursor-pointer"
                    >
                      <ArtworkImage
                        src={w.imagePath}
                        alt={w.title}
                        title={w.title}
                        aspectRatio="4 / 3"
                      />
                      <p className="text-[11px] font-medium text-[#1C1917] mt-1 line-clamp-1 group-hover:text-[#1E3A8A]">
                        {w.title}
                      </p>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={triggerComparison}
                  disabled={loading}
                  className="w-full px-4 py-2.5 text-xs font-medium bg-[#1C1917] text-[#FBF9F5] hover:bg-[#1E3A8A] transition-colors cursor-pointer"
                >
                  {selectedWorks.length === 2 ? 'Compare Selected Paintings' : 'Discuss Selected Painting'}
                </button>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[#D6CEBE] space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-[#78716C]">
              Suggested Questions
            </p>
            <div className="space-y-2">
              {STARTER_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(q)}
                  disabled={loading}
                  className="block w-full text-left text-xs text-[#44403C] hover:text-[#1E3A8A] py-1.5 border-b border-[#E5DFD3] last:border-b-0 transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Conversation Panel */}
        <section className="lg:col-span-8 border border-[#E5DFD3] bg-[#FBF9F5] flex flex-col min-h-[540px]" aria-label="Curator Conversation">
          <div className="flex-1 p-6 space-y-6 overflow-y-auto max-h-[600px]">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`space-y-3 ${
                  msg.role === 'user' ? 'ml-auto max-w-xl bg-[#1C1917] text-[#FBF9F5] p-4' : 'max-w-2xl'
                }`}
              >
                {msg.role === 'assistant' && (
                  <p className="font-mono-tabular text-[11px] uppercase tracking-widest text-[#78716C] flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3 text-[#1E3A8A]" aria-hidden="true" />
                    <span>ArtMind Curator</span>
                  </p>
                )}

                <div className="text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</div>

                {msg.referencedArtworks?.length > 0 && (
                  <div className="pt-3 border-t border-[#E5DFD3]">
                    <p className="text-xs text-[#78716C] mb-2.5">
                      Referenced Works in ArtMind:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {msg.referencedArtworks.map((art) => (
                        <button
                          key={art.id}
                          type="button"
                          onClick={() => onOpenArtwork(art)}
                          className="flex items-center gap-3 p-2 border border-[#E5DFD3] bg-[#F3EFE7]/70 hover:border-[#1E3A8A] text-left transition-colors cursor-pointer"
                        >
                          <img
                            src={art.imagePath}
                            alt={art.title}
                            referrerPolicy="no-referrer"
                            className="w-14 h-14 object-cover shrink-0 bg-[#EBE6DF]"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-display text-base font-medium text-[#1C1917] truncate">
                              {art.title}
                            </p>
                            <p className="text-xs text-[#57534E] truncate">
                              {art.artist} · {art.date}
                            </p>
                          </div>
                          <ArrowRight className="w-4 h-4 text-[#78716C] shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-[#57534E]">
                <Loader2 className="w-4 h-4 animate-spin text-[#1E3A8A]" />
                <span>Consulting ArtMind catalogue records...</span>
              </div>
            )}

            {error && (
              <div className="border border-[#9A3412]/40 bg-[#9A3412]/5 p-4 text-xs text-[#9A3412] flex items-center justify-between gap-4" role="alert">
                <span>{error}</span>
                {lastFailedPrompt && (
                  <button
                    type="button"
                    onClick={() => sendMessage(lastFailedPrompt)}
                    className="px-3 py-1.5 border border-[#9A3412] text-[#9A3412] hover:bg-[#9A3412] hover:text-white inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="border-t border-[#E5DFD3] p-4 bg-[#F3EFE7]/50 flex gap-3">
            <label htmlFor="assistant-input" className="sr-only">
              Ask the ArtMind Art Assistant a question
            </label>
            <input
              id="assistant-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about a painting, technique, movement, or comparison..."
              className="flex-1 px-4 py-3 text-sm bg-[#FBF9F5] border border-[#D6CEBE] text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:border-[#1E3A8A]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-5 py-3 text-xs font-medium bg-[#1E3A8A] text-[#FBF9F5] hover:bg-[#172554] disabled:opacity-50 transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Ask</span>
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
