import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  FolderPlus,
  Heart,
  Lock,
  MessageSquare,
  Share2,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ArtworkImage } from './ArtworkImage.jsx';
import { exportArtworkAsDocx, exportArtworkAsPdf } from '../services/exportService.js';
import { safeFetchJson } from '../services/apiClient.js';

export function ArtworkDetailModal({
  artwork,
  allArtworks,
  isFavorite,
  onToggleFavorite,
  onClose,
  onSelectArtwork,
  onAskAssistant,
  collections,
  onAddToCollection,
  onRecordExport,
  user,
  onRequireAuth,
}) {
  const [zoomed, setZoomed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareNote, setShareNote] = useState('');
  const [insight, setInsight] = useState(null);
  const [insightLoading, setInsightLoading] = useState(false);
  const [insightError, setInsightError] = useState('');
  const [exportStatus, setExportStatus] = useState('');
  const [selectedCollectionId, setSelectedCollectionId] = useState('');

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    setZoomed(false);
    setInsight(null);
    setInsightError('');
    setShareNote('');
    setExportStatus('');

    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [artwork?.id, onClose]);

  useEffect(() => {
    if (!artwork?.id || !user?.uid) {
      setInsight(null);
      return;
    }
    const controller = new AbortController();
    safeFetchJson(`/api/artworks/${encodeURIComponent(artwork.id)}`, {
      signal: controller.signal,
      timeoutMs: 12000,
    })
      .then((data) => {
        if (data?.cachedInsight) {
          setInsight(data.cachedInsight);
        }
      })
      .catch(() => {
        // Non-fatal; cached insight stays empty until user requests generation
      });
    return () => controller.abort();
  }, [artwork?.id, user?.uid]);

  if (!artwork) return null;

  const relatedArtworks = (artwork.relatedIds || [])
    .map((id) => allArtworks.find((a) => a.id === id))
    .filter(Boolean);

  const shareUrl = `${window.location.origin}/?artwork=${encodeURIComponent(artwork.id)}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setShareNote(`Link ready: ${shareUrl}`);
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${artwork.title} — ${artwork.artist}`,
          text: `Explore ${artwork.title} (${artwork.date}) on ArtMind AI Portal`,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    await handleCopyLink();
    setShareNote('Direct artwork link copied to clipboard.');
  };

  const handleGenerateInsight = async () => {
    if (!user?.uid) {
      onRequireAuth?.({
        view: 'gallery',
        label: `AI Curatorial Commentary for "${artwork.title}"`,
        action: { type: 'inspect-artwork', artworkId: artwork.id },
      });
      return;
    }
    setInsightLoading(true);
    setInsightError('');
    try {
      const data = await safeFetchJson('/api/ai/artwork-insight', {
        method: 'POST',
        body: { artworkId: artwork.id },
        timeoutMs: 65000,
      });
      setInsight(data.insight);
    } catch (err) {
      setInsightError(err.message || 'Unable to contact AI curator.');
    } finally {
      setInsightLoading(false);
    }
  };

  const handleExportPdf = async () => {
    setExportStatus('Preparing PDF...');
    try {
      await exportArtworkAsPdf(artwork, insight);
      onRecordExport?.(artwork.id, 'PDF');
      setExportStatus('PDF downloaded.');
    } catch (err) {
      setExportStatus(err.message || 'PDF export failed.');
    }
  };

  const handleExportDocx = async () => {
    setExportStatus('Preparing Word document...');
    try {
      await exportArtworkAsDocx(artwork, insight);
      onRecordExport?.(artwork.id, 'DOCX');
      setExportStatus('Word document (.docx) downloaded.');
    } catch (err) {
      setExportStatus(err.message || 'Word export failed.');
    }
  };

  const handleCollectionAdd = async (colId) => {
    setSelectedCollectionId(colId);
    if (colId) {
      try {
        await onAddToCollection?.(colId, artwork.id);
        setShareNote('Added to your curated collection.');
        setTimeout(() => setShareNote(''), 2500);
      } catch (err) {
        setShareNote(err?.message || 'Unable to update collection.');
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1C1917]/80 backdrop-blur-xs overflow-y-auto p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="artwork-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="min-h-screen sm:min-h-0 max-w-[1220px] mx-auto bg-[#FBF9F5] sm:rounded-3xl border border-[#D6CEBE] shadow-2xl overflow-hidden animate-modal-in">
        {/* Dark Gallery Viewing Stage */}
        <div className="bg-gradient-to-br from-[#1C1917] via-[#1B1815] to-[#12100E] text-[#FBF9F5] relative">
          <div className="flex items-center justify-between gap-2 px-3.5 sm:px-8 py-3.5 sm:py-4 border-b border-white/10">
            <p className="font-mono-tabular text-[11px] sm:text-xs uppercase tracking-wider sm:tracking-widest text-[#A8A29E] truncate min-w-0 flex-1">
              Accession {artwork.accessionNumber} · {artwork.sourceName}
            </p>
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                className="px-2.5 sm:px-3 py-1.5 rounded-lg text-xs border border-white/20 text-[#E7E5E4] hover:bg-white/10 transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{zoomed ? 'Fit Canvas' : 'Inspect Zoom'}</span>
                <span className="sm:hidden">{zoomed ? 'Fit' : 'Zoom'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close artwork detail"
                className="p-2 rounded-lg text-[#E7E5E4] hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="p-3.5 sm:p-10 flex items-center justify-center overflow-auto max-h-[62vh] sm:max-h-[68vh]">
            <img
              src={artwork.imagePath}
              alt={`${artwork.title} by ${artwork.artist}`}
              referrerPolicy="no-referrer"
              onClick={() => setZoomed((z) => !z)}
              className={`rounded-lg transition-all duration-300 ease-gallery ${
                zoomed ? 'max-h-none w-[150%] max-w-none cursor-zoom-out self-start' : 'max-h-[50vh] sm:max-h-[56vh] w-auto object-contain cursor-zoom-in'
              }`}
            />
          </div>
        </div>

        {/* Archival Accession Metadata & Curatorial Reading */}
        <div className="p-4 sm:p-10 space-y-8 sm:space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5 sm:gap-6 border-b border-[#E5DFD3] pb-6 sm:pb-8">
            <div className="space-y-2 max-w-2xl min-w-0">
              <p className="text-xs uppercase tracking-widest text-[#9A3412] font-medium break-words">
                {(artwork.categories || [artwork.category]).join(' · ')}
              </p>
              <h1
                id="artwork-detail-title"
                className="font-display text-3xl sm:text-5xl font-medium text-[#1C1917] leading-tight text-balance break-words"
              >
                {artwork.title}
              </h1>
              <p className="text-base sm:text-lg text-[#44403C] break-words">
                {artwork.artistBio || artwork.artist} ·{' '}
                <span className="font-mono-tabular">{artwork.date}</span>
              </p>
            </div>

            {/* Action Toolbar */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 lg:shrink-0">
              <button
                type="button"
                onClick={() => onToggleFavorite(artwork)}
                aria-pressed={user ? isFavorite : false}
                className={`px-4 py-2.5 rounded-xl text-xs font-medium border transition-colors inline-flex items-center gap-2 cursor-pointer ${
                  user && isFavorite
                    ? 'bg-[#9A3412] text-[#FBF9F5] border-[#9A3412]'
                    : 'bg-[#F3EFE7] text-[#1C1917] border-[#D6CEBE] hover:bg-[#EBE6DF]'
                }`}
              >
                <Heart className={`w-4 h-4 ${user && isFavorite ? 'fill-current' : ''}`} />
                <span>
                  {!user ? 'Sign in to Favorite' : isFavorite ? 'Saved to Favorites' : 'Save to Favorites'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onAskAssistant(artwork)}
                className="px-4 py-2.5 rounded-xl text-xs font-medium bg-[#1E3A8A] text-[#FBF9F5] hover:bg-[#172554] transition-colors inline-flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <MessageSquare className="w-4 h-4" />
                <span>{user ? 'Ask ArtMind AI' : 'Sign in to Ask AI'}</span>
              </button>

              <button
                type="button"
                onClick={handleCopyLink}
                className="px-3.5 py-2.5 rounded-xl text-xs font-medium border border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#F3EFE7] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#14532D]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy Link'}</span>
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="px-3.5 py-2.5 rounded-xl text-xs font-medium border border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#F3EFE7] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
            </div>
          </div>

          {/* Two-Column Curatorial Body & Accession Specifications */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10">
            <div className="lg:col-span-7 min-w-0 space-y-8">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-widest text-[#78716C] mb-3">
                  Verified Archive Description
                </h2>
                <p className="text-[15px] text-[#292524] leading-relaxed max-w-prose">
                  {artwork.description}
                </p>
                <p className="text-xs text-[#78716C] mt-3">{artwork.historicalContext}</p>
              </div>

              {/* AI Curatorial Interpretation (Clearly Separated) */}
              <div className="rounded-2xl border border-[#D6CEBE] bg-[#F3EFE7]/80 p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-2xl font-medium text-[#1C1917]">
                      AI Curatorial Commentary
                    </h2>
                    <p className="text-xs text-[#78716C]">
                      Generated visual interpretation — distinct from verified museum archive facts above.
                    </p>
                  </div>
                  {!user ? (
                    <button
                      type="button"
                      onClick={handleGenerateInsight}
                      className="px-4 py-2 rounded-xl text-xs font-medium border border-[#1E3A8A] bg-white text-[#1E3A8A] hover:bg-[#1E3A8A] hover:text-[#FBF9F5] transition-colors inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Sign in for AI Commentary</span>
                    </button>
                  ) : (
                    !insight && (
                      <button
                        type="button"
                        onClick={handleGenerateInsight}
                        disabled={insightLoading}
                        className="px-4 py-2 rounded-xl text-xs font-medium bg-[#1E3A8A] text-[#FBF9F5] hover:bg-[#172554] disabled:opacity-60 transition-colors inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{insightLoading ? 'Generating…' : 'Generate AI Interpretation'}</span>
                      </button>
                    )
                  )}
                </div>

                {insightError && (
                  <p className="text-xs text-[#9A3412] bg-[#FEF2F2] border border-[#9A3412]/30 rounded-xl p-3" role="alert">
                    {insightError}
                  </p>
                )}

                {insight && (
                  <div className="space-y-4 text-sm text-[#292524] leading-relaxed">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#57534E] mb-1">
                        Visual Reading
                      </p>
                      <p>{insight.visualReading}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#57534E] mb-1">
                        Technique & Illumination
                      </p>
                      <p>{insight.techniqueAndLight}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#57534E] mb-1">
                        Art-Historical Context
                      </p>
                      <p>{insight.artHistoricalSignificance}</p>
                    </div>
                    {insight.viewingPrompts?.length > 0 && (
                      <div className="pt-2 border-t border-[#D6CEBE]">
                        <p className="text-xs font-semibold uppercase tracking-wider text-[#57534E] mb-1.5">
                          Details to Observe
                        </p>
                        <ul className="list-disc pl-5 space-y-1 text-xs text-[#44403C]">
                          {insight.viewingPrompts.map((p, i) => (
                            <li key={i}>{p}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <p className="text-[11px] text-[#78716C] italic">{insight.disclaimer}</p>
                  </div>
                )}
              </div>

              {/* Export & Collection Save Row */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#E5DFD3]">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleExportPdf}
                    className="px-4 py-2 rounded-xl text-xs font-medium border border-[#D6CEBE] bg-white hover:bg-[#F3EFE7] text-[#1C1917] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Export PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportDocx}
                    className="px-4 py-2 rounded-xl text-xs font-medium border border-[#D6CEBE] bg-white hover:bg-[#F3EFE7] text-[#1C1917] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Export Word (.docx)</span>
                  </button>
                  {exportStatus && <span className="text-xs text-[#57534E]">{exportStatus}</span>}
                </div>

                {user && collections?.length > 0 && (
                  <div className="flex items-center gap-2 min-w-0 max-w-full">
                    <FolderPlus className="w-4 h-4 text-[#78716C] shrink-0" aria-hidden="true" />
                    <label htmlFor="add-to-col-select" className="sr-only">
                      Add artwork to custom collection
                    </label>
                    <select
                      id="add-to-col-select"
                      value={selectedCollectionId}
                      onChange={(e) => handleCollectionAdd(e.target.value)}
                      className="text-xs rounded-xl border border-[#D6CEBE] bg-white px-3 py-2 text-[#1C1917] min-w-0 max-w-full"
                    >
                      <option value="">Add to collection…</option>
                      {collections.map((col) => (
                        <option key={col.id} value={col.id}>
                          {col.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              {shareNote && <p className="text-xs text-[#1E3A8A]">{shareNote}</p>}
            </div>

            {/* Right Column: Accession DL Grid & Palette */}
            <aside className="lg:col-span-5 min-w-0 space-y-6">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-widest text-[#78716C] mb-3">
                  Dominant Extracted Palette
                </h2>
                <div className="flex items-center gap-2 flex-wrap">
                  {(artwork.palette || []).map((hex) => (
                    <div
                      key={hex}
                      className="flex items-center gap-2 rounded-xl border border-[#E5DFD3] bg-white pr-2.5 overflow-hidden"
                    >
                      <span
                        className="w-7 h-7 block border-r border-[#E5DFD3]"
                        style={{ backgroundColor: hex }}
                        aria-hidden="true"
                      />
                      <span className="font-mono-tabular text-xs text-[#1C1917]">{hex}</span>
                    </div>
                  ))}
                </div>
                {artwork.colorFamilies?.length > 0 && (
                  <p className="text-xs text-[#78716C] mt-2">
                    Pigment families: {artwork.colorFamilies.join(' · ')}
                  </p>
                )}
              </div>

              <dl className="divide-y divide-[#E5DFD3] border-y border-[#E5DFD3] text-sm">
                <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-2">
                  <dt className="text-xs uppercase tracking-wider text-[#78716C]">Movement</dt>
                  <dd className="sm:col-span-2 text-[#1C1917] break-words">{artwork.style}</dd>
                </div>
                <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-2">
                  <dt className="text-xs uppercase tracking-wider text-[#78716C]">Medium</dt>
                  <dd className="sm:col-span-2 text-[#1C1917] break-words">{artwork.medium}</dd>
                </div>
                <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-2">
                  <dt className="text-xs uppercase tracking-wider text-[#78716C]">Support</dt>
                  <dd className="sm:col-span-2 text-[#1C1917] break-words">{artwork.support}</dd>
                </div>
                <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-2">
                  <dt className="text-xs uppercase tracking-wider text-[#78716C]">Dimensions</dt>
                  <dd className="sm:col-span-2 font-mono-tabular text-xs text-[#1C1917] break-words">
                    {artwork.dimensions}
                  </dd>
                </div>
                <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-2">
                  <dt className="text-xs uppercase tracking-wider text-[#78716C]">Department</dt>
                  <dd className="sm:col-span-2 text-[#1C1917] break-words">{artwork.department}</dd>
                </div>
                <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-2">
                  <dt className="text-xs uppercase tracking-wider text-[#78716C]">Attribution</dt>
                  <dd className="sm:col-span-2 text-[#1C1917] space-y-1 min-w-0">
                    <p>{artwork.sourceName}</p>
                    <p className="text-xs text-[#78716C]">{artwork.license}</p>
                    <a
                      href={artwork.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-[#1E3A8A] hover:underline break-all"
                    >
                      <span>View Museum Record</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </dd>
                </div>
              </dl>
            </aside>
          </div>

          {/* Related Works Strip */}
          {relatedArtworks.length > 0 && (
            <section className="pt-8 border-t border-[#E5DFD3]">
              <h2 className="font-display text-2xl font-medium text-[#1C1917] mb-5">
                Related Works in the Collection
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                {relatedArtworks.map((rel) => (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => onSelectArtwork(rel)}
                    className="text-left group cursor-pointer rounded-xl p-1.5 hover:bg-[#F3EFE7] transition-colors"
                  >
                    <ArtworkImage
                      src={rel.imagePath}
                      alt={`${rel.title} by ${rel.artist}`}
                      title={rel.title}
                      artist={rel.artist}
                      aspectRatio="4 / 3"
                      className="rounded-lg"
                      imgClassName="group-hover:scale-[1.04]"
                    />
                    <p className="font-display text-base font-medium text-[#1C1917] mt-2 leading-tight group-hover:text-[#1E3A8A] line-clamp-2">
                      {rel.title}
                    </p>
                    <p className="text-xs text-[#78716C] truncate">{rel.artist}</p>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
