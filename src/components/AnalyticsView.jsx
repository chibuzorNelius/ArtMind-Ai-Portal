import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';

export function AnalyticsView({ onOpenArtwork }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/analytics');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load analytics.');
      setData(json);
    } catch (err) {
      setError(err.message || 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  const maxCatViews = Math.max(1, ...(data?.categoryBreakdown || []).map((c) => c.views));

  return (
    <main className="max-w-[1320px] mx-auto px-4 sm:px-8 pt-10 pb-16 space-y-10">
      <header className="border-b border-[#E5DFD3] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono-tabular text-xs uppercase tracking-[0.2em] text-[#78716C] mb-2">
            Verified Interaction Telemetry
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-medium text-[#1C1917]">
            Collection Analytics
          </h1>
          {data && (
            <p className="text-xs text-[#57534E] mt-2 font-mono-tabular">
              Source: {data.source} · Window: {new Date(data.startedAt).toLocaleString()} —{' '}
              {new Date(data.lastUpdatedAt).toLocaleString()}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={loadAnalytics}
          disabled={loading}
          className="px-4 py-2 text-xs font-medium border border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-[#F3EFE7] inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Metrics</span>
        </button>
      </header>

      {error && (
        <div className="border border-[#9A3412]/40 bg-[#9A3412]/5 p-5 text-sm text-[#9A3412]" role="alert">
          {error}
        </div>
      )}

      {data && (
        <>
          {/* Recorded Totals */}
          <section
            aria-label="Recorded Event Totals"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border border-[#E5DFD3] divide-y sm:divide-y-0 sm:divide-x divide-[#E5DFD3] bg-[#F3EFE7]/50"
          >
            <div className="p-5">
              <p className="text-xs text-[#78716C]">Artwork Views</p>
              <p className="font-mono-tabular text-3xl font-medium text-[#1C1917] mt-1">
                {data.totals.views}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#78716C]">Favorites Added</p>
              <p className="font-mono-tabular text-3xl font-medium text-[#1C1917] mt-1">
                {data.totals.favorites}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#78716C]">Search Queries</p>
              <p className="font-mono-tabular text-3xl font-medium text-[#1C1917] mt-1">
                {data.totals.searches}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#78716C]">AI Analyses</p>
              <p className="font-mono-tabular text-3xl font-medium text-[#1C1917] mt-1">
                {data.totals.analyses}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#78716C]">Assistant Turns</p>
              <p className="font-mono-tabular text-3xl font-medium text-[#1C1917] mt-1">
                {data.totals.assistantMessages}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#78716C]">Document Exports</p>
              <p className="font-mono-tabular text-3xl font-medium text-[#1C1917] mt-1">
                {data.totals.exports}
              </p>
            </div>
          </section>

          {/* Category Breakdown & Most Viewed */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <section className="lg:col-span-6 border border-[#E5DFD3] bg-[#FBF9F5] p-6 space-y-5">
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
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#1C1917]">{row.category}</span>
                      <span className="font-mono-tabular text-[#57534E]">
                        {row.views} views · {row.catalogCount} works
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#EBE6DF] overflow-hidden">
                      <div
                        className="h-full bg-[#1E3A8A] transition-all duration-300"
                        style={{ width: `${row.views ? Math.max(6, (row.views / maxCatViews) * 100) : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="lg:col-span-6 border border-[#E5DFD3] bg-[#FBF9F5] p-6 space-y-5">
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
                      className="w-full py-2.5 flex items-center justify-between gap-4 text-left hover:bg-[#F3EFE7]/70 px-2 cursor-pointer"
                    >
                      <div className="min-w-0">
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
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <section className="lg:col-span-5 border border-[#E5DFD3] bg-[#FBF9F5] p-6 space-y-4">
              <h2 className="font-display text-2xl font-medium text-[#1C1917]">
                Recent Search Queries
              </h2>
              {data.recentSearches.length === 0 ? (
                <p className="text-sm text-[#78716C]">No search queries logged yet.</p>
              ) : (
                <ul className="divide-y divide-[#E5DFD3] text-xs">
                  {data.recentSearches.map((s, idx) => (
                    <li key={idx} className="py-2.5 flex items-center justify-between gap-3">
                      <span className="text-[#1C1917]">“{s.query}”</span>
                      <span className="font-mono-tabular text-[#78716C] shrink-0">
                        {new Date(s.timestamp).toLocaleTimeString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="lg:col-span-7 border border-[#E5DFD3] bg-[#FBF9F5] p-6 space-y-4">
              <h2 className="font-display text-2xl font-medium text-[#1C1917]">
                Recent Interaction Events
              </h2>
              {data.recentEvents.length === 0 ? (
                <p className="text-sm text-[#78716C]">No interactions logged yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E5DFD3] text-[#78716C]">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Event</th>
                        <th className="py-2 pr-4 font-medium">Subject</th>
                        <th className="py-2 font-medium text-right">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5DFD3]">
                      {data.recentEvents.slice(0, 12).map((ev, idx) => (
                        <tr key={idx}>
                          <td className="py-2 pr-4 font-mono-tabular uppercase text-[#1E3A8A]">
                            {ev.type}
                          </td>
                          <td className="py-2 pr-4 text-[#1C1917]">
                            {ev.artworkTitle || ev.detail || '—'}
                          </td>
                          <td className="py-2 font-mono-tabular text-[#78716C] text-right">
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
