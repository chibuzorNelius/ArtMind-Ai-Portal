import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { safeFetchJson } from '../services/apiClient.js';

export function AnalyticsView({ onOpenArtwork }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const json = await safeFetchJson('/api/analytics', { signal, timeoutMs: 12000 });
      setData(json);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setError(err.message || 'Unable to load analytics.');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadAnalytics(controller.signal);
    return () => controller.abort();
  }, [loadAnalytics]);

  const maxCatViews = Math.max(1, ...(data?.categoryBreakdown || []).map((c) => c.views));

  return (
    <main className="max-w-[1320px] mx-auto px-4 sm:px-8 pt-8 sm:pt-10 pb-16 space-y-10">
      <header className="border-b border-[#E5DFD3] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono-tabular text-xs uppercase tracking-[0.2em] text-[#78716C] mb-2">
            Verified Interaction Telemetry
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-medium text-[#1C1917] break-words">
            Collection Analytics
          </h1>
          {data && (
            <p className="text-xs text-[#57534E] mt-2 font-mono-tabular break-words">
              Source: {data.source} · Window: {new Date(data.startedAt).toLocaleString()} —{' '}
              {new Date(data.lastUpdatedAt).toLocaleString()}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => loadAnalytics()}
          disabled={loading}
          className="px-4 py-2.5 rounded-xl text-xs font-medium border border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#F3EFE7] inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Metrics</span>
        </button>
      </header>

      {error && (
        <div className="rounded-xl border border-[#9A3412]/40 bg-[#FEF2F2] p-5 text-sm text-[#9A3412]" role="alert">
          {error}
        </div>
      )}

      {data && (
        <>
          {/* Recorded Totals */}
          <section
            aria-label="Recorded Event Totals"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-px rounded-2xl overflow-hidden border border-[#E5DFD3] bg-[#E5DFD3]"
          >
            <div className="p-3.5 sm:p-5 bg-[#F3EFE7]/90 min-w-0">
              <p className="text-xs text-[#78716C]">Artwork Views</p>
              <p className="font-mono-tabular text-2xl sm:text-3xl font-medium text-[#1C1917] mt-1">
                {data.totals.views}
              </p>
            </div>
            <div className="p-3.5 sm:p-5 bg-[#F3EFE7]/90 min-w-0">
              <p className="text-xs text-[#78716C]">Favorites Added</p>
              <p className="font-mono-tabular text-2xl sm:text-3xl font-medium text-[#1C1917] mt-1">
                {data.totals.favorites}
              </p>
            </div>
            <div className="p-3.5 sm:p-5 bg-[#F3EFE7]/90 min-w-0">
              <p className="text-xs text-[#78716C]">Search Queries</p>
              <p className="font-mono-tabular text-2xl sm:text-3xl font-medium text-[#1C1917] mt-1">
                {data.totals.searches}
              </p>
            </div>
            <div className="p-3.5 sm:p-5 bg-[#F3EFE7]/90 min-w-0">
              <p className="text-xs text-[#78716C]">AI Analyses</p>
              <p className="font-mono-tabular text-2xl sm:text-3xl font-medium text-[#1C1917] mt-1">
                {data.totals.analyses}
              </p>
            </div>
            <div className="p-3.5 sm:p-5 bg-[#F3EFE7]/90 min-w-0">
              <p className="text-xs text-[#78716C]">Assistant Turns</p>
              <p className="font-mono-tabular text-2xl sm:text-3xl font-medium text-[#1C1917] mt-1">
                {data.totals.assistantMessages}
              </p>
            </div>
            <div className="p-3.5 sm:p-5 bg-[#F3EFE7]/90 min-w-0">
              <p className="text-xs text-[#78716C]">Document Exports</p>
              <p className="font-mono-tabular text-2xl sm:text-3xl font-medium text-[#1C1917] mt-1">
                {data.totals.exports}
              </p>
            </div>
          </section>

          {/* Category Breakdown & Most Viewed */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <section className="lg:col-span-6 min-w-0 rounded-2xl border border-[#E5DFD3] bg-white p-4 sm:p-6 space-y-5">
              <div>
                <h2 className="font-display text-2xl font-medium text-[#1C1917]">
                  Category Distribution & Recorded Views
                </h2>
                <p className="text-xs text-[#78716C] mt-0.5">
                  Comparing verified catalogue holdings against live recorded user views.
                </p>
              </div>
              <div className="space-y-4">
                {data.categoryBreakdown.map((row) => (
                  <div key={row.category} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-medium text-[#1C1917]">{row.category}</span>
                      <span className="font-mono-tabular text-[#57534E]">
                        {row.views} views · {row.catalogCount} works
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#EBE6DF] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#1E3A8A] transition-all duration-300"
                        style={{ width: `${row.views ? Math.max(6, (row.views / maxCatViews) * 100) : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="lg:col-span-6 min-w-0 rounded-2xl border border-[#E5DFD3] bg-white p-4 sm:p-6 space-y-5">
              <h2 className="font-display text-2xl font-medium text-[#1C1917]">
                Most Viewed Works (Recorded)
              </h2>
              {data.topViewed.length === 0 ? (
                <p className="text-sm text-[#78716C]">
                  No artwork views have been recorded yet in this window. Open paintings in the Gallery
                  to populate real engagement data.
                </p>
              ) : (
                <div className="divide-y divide-[#E5DFD3]">
                  {data.topViewed.map(({ artwork, count }) => (
                    <button
                      key={artwork.id}
                      type="button"
                      onClick={() => onOpenArtwork(artwork)}
                      className="w-full py-2.5 flex items-center justify-between gap-4 text-left hover:bg-[#F3EFE7]/70 px-2 rounded-lg cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-lg font-medium text-[#1C1917] truncate">
                          {artwork.title}
                        </p>
                        <p className="text-xs text-[#78716C] truncate">
                          {artwork.artist} · {artwork.category}
                        </p>
                      </div>
                      <span className="font-mono-tabular text-xs font-medium text-[#1E3A8A] shrink-0">
                        {count} views
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Recent Searches & Event Log */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <section className="lg:col-span-5 min-w-0 rounded-2xl border border-[#E5DFD3] bg-white p-4 sm:p-6 space-y-4">
              <h2 className="font-display text-2xl font-medium text-[#1C1917]">
                Recent Search Queries
              </h2>
              {data.recentSearches.length === 0 ? (
                <p className="text-sm text-[#78716C]">No search queries logged yet.</p>
              ) : (
                <ul className="divide-y divide-[#E5DFD3] text-xs">
                  {data.recentSearches.map((s, idx) => (
                    <li key={idx} className="py-2.5 flex items-center justify-between gap-3">
                      <span className="text-[#1C1917] min-w-0 break-words">“{s.query}”</span>
                      <span className="font-mono-tabular text-[#78716C] shrink-0">
                        {new Date(s.timestamp).toLocaleTimeString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="lg:col-span-7 min-w-0 rounded-2xl border border-[#E5DFD3] bg-white p-4 sm:p-6 space-y-4">
              <h2 className="font-display text-2xl font-medium text-[#1C1917]">
                Recent Interaction Events
              </h2>
              {data.recentEvents.length === 0 ? (
                <p className="text-sm text-[#78716C]">No interactions logged yet.</p>
              ) : (
                <div className="overflow-x-auto -mx-1 px-1">
                  <table className="w-full min-w-[340px] text-left text-xs">
                    <thead className="border-b border-[#E5DFD3] text-[#78716C]">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Event</th>
                        <th className="py-2 pr-3 font-medium">Subject</th>
                        <th className="py-2 font-medium text-right">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5DFD3]">
                      {data.recentEvents.slice(0, 12).map((ev, idx) => (
                        <tr key={idx}>
                          <td className="py-2 pr-3 font-mono-tabular uppercase text-[#1E3A8A] whitespace-nowrap">
                            {ev.type}
                          </td>
                          <td className="py-2 pr-3 text-[#1C1917] break-words">
                            {ev.artworkTitle || ev.detail || '—'}
                          </td>
                          <td className="py-2 font-mono-tabular text-[#78716C] text-right whitespace-nowrap">
                            {new Date(ev.timestamp).toLocaleTimeString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </main>
  );
}
