import { useEffect, useRef, useState } from 'react';
import { AlertCircle, BookmarkCheck, ImagePlus, Loader2, Sparkles, Upload } from 'lucide-react';
import { ArtworkImage } from './ArtworkImage.jsx';
import { safeFetchJson } from '../services/apiClient.js';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BYTES = 6 * 1024 * 1024;

async function encodeImageForAnalysis(file) {
  const readRaw = () =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const str = String(reader.result || '');
        const comma = str.indexOf(',');
        resolve({ base64: comma >= 0 ? str.slice(comma + 1) : str, mimeType: file.type });
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  // Resize large photos (>300KB) down to max 1024px JPEG so upload & Gemini Vision run in a few seconds
  if (file.size <= 300 * 1024) {
    return readRaw();
  }

  try {
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = imgUrl;
      });

      const maxEdge = 1024;
      const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(1, Math.round((img.naturalWidth || maxEdge) * scale));
      const h = Math.max(1, Math.round((img.naturalHeight || maxEdge) * scale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return readRaw();
      ctx.drawImage(img, 0, 0, w, h);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
      const comma = dataUrl.indexOf(',');
      return {
        base64: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl,
        mimeType: 'image/jpeg',
      };
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  } catch {
    return readRaw();
  }
}

export function AiRecognitionView({ artworks, onOpenArtwork, onSaveAnalysis }) {
  const fileInputRef = useRef(null);
  const analysisAbortRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [validationError, setValidationError] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);
  const [apiError, setApiError] = useState('');
  const [result, setResult] = useState(null);
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      analysisAbortRef.current?.abort();
    };
  }, []);

  const loadFile = (file) => {
    setValidationError('');
    setApiError('');
    setSavedNotice('');
    setResult(null);

    if (!file) return;
    if (!ALLOWED_TYPES.has(file.type)) {
      setValidationError('Unsupported file type. Please choose a JPEG, PNG, or WebP painting image.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setValidationError('File exceeds 6 MB. Please select a smaller painting image.');
      return;
    }

    const url = URL.createObjectURL(file);
    setSelectedFile(file);
    setPreviewUrl(url);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) loadFile(file);
  };

  const handleTestSample = async () => {
    if (sampleLoading || analyzing) return;
    const sample = artworks.find((a) => a.id === 'art-034') || artworks[0];
    if (!sample) return;
    setSampleLoading(true);
    setValidationError('');
    setApiError('');
    setSavedNotice('');
    setResult(null);
    try {
      const res = await fetch(sample.imagePath);
      if (!res.ok) throw new Error('Unable to fetch sample image.');
      const blob = await res.blob();
      const file = new File([blob], `${sample.slug}.jpg`, { type: 'image/jpeg' });
      loadFile(file);
    } catch {
      setValidationError('Could not load sample painting.');
    } finally {
      setSampleLoading(false);
    }
  };

  const runAnalysis = async () => {
    if (!selectedFile || analyzing) return;
    analysisAbortRef.current?.abort();
    const controller = new AbortController();
    analysisAbortRef.current = controller;

    setAnalyzing(true);
    setApiError('');
    setSavedNotice('');

    try {
      const { base64, mimeType } = await encodeImageForAnalysis(selectedFile);
      if (controller.signal.aborted) return;

      const data = await safeFetchJson('/api/ai/analyze-image', {
        method: 'POST',
        signal: controller.signal,
        timeoutMs: 65000,
        body: {
          imageBase64: base64,
          mimeType,
          fileName: selectedFile.name,
        },
      });
      setResult(data);
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      setApiError(err.message || 'Unable to analyze painting image.');
    } finally {
      if (analysisAbortRef.current === controller) {
        analysisAbortRef.current = null;
      }
      setAnalyzing(false);
    }
  };

  const handleSaveRecord = async () => {
    if (!result?.analysis) return;
    setSavedNotice('');
    setApiError('');
    try {
      await onSaveAnalysis?.({
        fileName: selectedFile?.name || 'uploaded-painting',
        likelyStyle: result.analysis.likelyStyle,
        likelyCategory: result.analysis.likelyCategory,
        explanation: result.analysis.conciseExplanation,
        similarArtworkIds: (result.similarArtworks || []).map((s) => s.artwork.id),
      });
      setSavedNotice('Analysis saved to your Collector Dashboard.');
    } catch (err) {
      setApiError(err?.message || 'Unable to save analysis record.');
    }
  };

  return (
    <main className="max-w-[1280px] mx-auto px-4 sm:px-8 pt-10 pb-16 space-y-12">
      <header className="border-b border-[#E5DFD3] pb-8 max-w-3xl">
        <p className="font-mono-tabular text-xs uppercase tracking-[0.2em] text-[#78716C] mb-3">
          Multimodal Vision & Visual Retrieval
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-medium text-[#1C1917] leading-tight text-balance mb-3">
          AI Painting Recognition Studio
        </h1>
        <p className="text-[15px] text-[#57534E] leading-relaxed">
          Upload a painting photograph or study to analyze likely stylistic movement, subject
          category, dominant pigments, and brushwork characteristics, then retrieve visually and
          thematically related works from the ArtMind museum catalogue.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 items-start">
        {/* Upload & Preview Column */}
        <section className="lg:col-span-5 min-w-0 space-y-5" aria-label="Upload Painting Image">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
              dragActive
                ? 'border-[#1E3A8A] bg-[#1E3A8A]/5'
                : 'border-[#C7BFA9] bg-[#F3EFE7]/75'
            }`}
          >
            <input
              ref={fileInputRef}
              id="painting-upload-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => loadFile(e.target.files?.[0])}
              className="sr-only"
            />

            {!previewUrl ? (
              <div className="space-y-4 py-6">
                <Upload className="w-8 h-8 mx-auto text-[#57534E]" aria-hidden="true" />
                <div>
                  <p className="font-display text-2xl text-[#1C1917]">
                    Drop a painting image here
                  </p>
                  <p className="text-xs text-[#78716C] mt-1">
                    JPEG, PNG, or WebP · Maximum 6 MB
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-5 py-2.5 rounded-xl text-xs font-medium bg-[#1C1917] text-[#FBF9F5] hover:bg-[#1E3A8A] transition-colors cursor-pointer"
                  >
                    Choose File
                  </button>
                  <button
                    type="button"
                    onClick={handleTestSample}
                    disabled={sampleLoading}
                    className="px-4 py-2.5 rounded-xl text-xs font-medium border border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#EBE6DF] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {sampleLoading ? 'Loading Sample…' : 'Load Sample Painting'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl bg-[#141210] p-3 sm:p-4 flex items-center justify-center">
                  <img
                    src={previewUrl}
                    alt="Uploaded painting preview"
                    className="max-h-64 sm:max-h-72 w-auto object-contain rounded"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-[#57534E] min-w-0">
                  <span className="truncate min-w-0 flex-1 text-left">{selectedFile?.name}</span>
                  <span className="font-mono-tabular shrink-0">
                    {((selectedFile?.size || 0) / 1024).toFixed(0)} KB
                  </span>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={runAnalysis}
                    disabled={analyzing}
                    className="flex-1 px-5 py-3 rounded-xl text-xs font-medium bg-[#1E3A8A] text-[#FBF9F5] hover:bg-[#172554] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {analyzing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Analyzing Painting...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>Analyze Painting</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={analyzing}
                    className="px-4 py-3 rounded-xl text-xs font-medium border border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#EBE6DF] transition-colors cursor-pointer"
                  >
                    Replace
                  </button>
                </div>
              </div>
            )}
          </div>

          {validationError && (
            <div className="rounded-xl border border-[#9A3412]/40 bg-[#FEF2F2] p-4 text-xs text-[#9A3412] flex items-start gap-2.5" role="alert">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{validationError}</span>
            </div>
          )}

          {apiError && (
            <div className="rounded-xl border border-[#9A3412]/40 bg-[#FEF2F2] p-4 text-xs text-[#9A3412] flex items-start gap-2.5" role="alert">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Analysis Unavailable</p>
                <p className="mt-0.5">{apiError}</p>
              </div>
            </div>
          )}
        </section>

        {/* Results Column */}
        <section className="lg:col-span-7 min-w-0 space-y-8" aria-label="Analysis Results">
          {!result && !analyzing && (
            <div className="rounded-2xl border border-[#E5DFD3] bg-[#F3EFE7]/50 p-8 sm:p-10 text-center space-y-3">
              <ImagePlus className="w-8 h-8 mx-auto text-[#78716C]" aria-hidden="true" />
              <h2 className="font-display text-2xl text-[#1C1917]">
                Ready to inspect a canvas
              </h2>
              <p className="text-sm text-[#57534E] max-w-md mx-auto leading-relaxed">
                Select or drop an artwork image on the left and click Analyze Painting. Results
                report probabilistic visual predictions alongside similar museum works.
              </p>
            </div>
          )}

          {analyzing && (
            <div className="rounded-2xl border border-[#E5DFD3] bg-[#F3EFE7]/60 p-8 sm:p-10 space-y-4 animate-pulse" aria-busy="true">
              <p className="font-display text-2xl text-[#1C1917]">
                Evaluating style, pigment harmonies, and catalogue embeddings...
              </p>
              <div className="h-3 rounded bg-[#E5DFD3] w-3/4" />
              <div className="h-3 rounded bg-[#E5DFD3] w-2/3" />
              <div className="h-3 rounded bg-[#E5DFD3] w-1/2" />
            </div>
          )}

          {result?.analysis && (
            <div className="space-y-8">
              <div className="rounded-2xl border border-[#D6CEBE] bg-[#F3EFE7]/70 p-5 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#D6CEBE] pb-5">
                  <div className="min-w-0">
                    <p className="font-mono-tabular text-xs uppercase tracking-widest text-[#78716C]">
                      Visual Classification Estimate · {result.model}
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#1C1917] mt-1 break-words">
                      {result.analysis.likelyStyle}
                    </h2>
                    <p className="text-sm text-[#57534E] mt-1 break-words">
                      Likely Category: <span className="font-medium text-[#1C1917]">{result.analysis.likelyCategory}</span>
                      {' · '}
                      Subject: {result.analysis.subjectMatter}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveRecord}
                    className="px-4 py-2 rounded-xl text-xs font-medium border border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-[#1C1917] hover:text-[#FBF9F5] transition-colors inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span>Save Record</span>
                  </button>
                </div>

                {savedNotice && <p className="text-xs text-[#14532D] font-medium">{savedNotice}</p>}

                {/* Confidence Disclosure */}
                <div className="rounded-xl bg-[#FBF9F5] border border-[#E5DFD3] p-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                    <span className="font-medium text-[#1C1917]">
                      Estimated Likelihood: {result.analysis.styleConfidence?.label}
                    </span>
                    <span className="font-mono-tabular text-[#57534E]">
                      {Math.round((result.analysis.styleConfidence?.score || 0) * 100)}% model estimate
                    </span>
                  </div>
                  <p className="text-xs text-[#78716C] leading-relaxed">
                    {result.analysis.styleConfidence?.caveat}
                  </p>
                </div>

                {/* Concise Explanation */}
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-widest text-[#78716C] mb-2">
                    Visual Evidence
                  </h3>
                  <p className="text-sm text-[#292524] leading-relaxed">
                    {result.analysis.conciseExplanation}
                  </p>
                </div>

                {/* Characteristics & Dominant Pigments */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-widest text-[#78716C] mb-2.5">
                      Observed Characteristics
                    </h3>
                    <ul className="space-y-1.5 text-sm text-[#44403C] list-disc pl-4">
                      {(result.analysis.visualCharacteristics || []).map((trait, idx) => (
                        <li key={idx}>{trait}</li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-widest text-[#78716C] mb-2.5">
                      Extracted Dominant Pigments
                    </h3>
                    <div className="space-y-2">
                      {(result.analysis.dominantColors || []).map((c, idx) => {
                        const hex = String(c.hex || '#78716C').startsWith('#') ? c.hex : `#${c.hex}`;
                        return (
                          <div key={idx} className="flex items-center gap-3 text-xs min-w-0">
                            <span
                              className="w-6 h-6 rounded-md border border-[#D6CEBE] shrink-0"
                              style={{ backgroundColor: hex }}
                              aria-hidden="true"
                            />
                            <span className="text-[#1C1917] font-medium truncate min-w-0">{c.name}</span>
                            <span className="font-mono-tabular text-[#78716C] ml-auto shrink-0">{hex}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Similar Paintings from ArtMind Catalogue */}
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-medium text-[#1C1917]">
                    Similar Paintings in ArtMind
                  </h2>
                  <p className="text-xs text-[#78716C] mt-0.5">
                    Retrieval method: {result.retrievalMethod}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
                  {(result.similarArtworks || []).map(({ artwork, similarityScore, matchBasis }) => (
                    <button
                      key={artwork.id}
                      type="button"
                      onClick={() => onOpenArtwork(artwork)}
                      className="text-left group border-b border-[#E5DFD3] pb-4 cursor-pointer"
                    >
                      <ArtworkImage
                        src={artwork.imagePath}
                        alt={`${artwork.title} by ${artwork.artist}`}
                        title={artwork.title}
                        artist={artwork.artist}
                        aspectRatio="4 / 3"
                        imgClassName="group-hover:scale-[1.03]"
                      />
                      <h3 className="font-display text-lg font-medium text-[#1C1917] mt-2.5 leading-snug group-hover:text-[#1E3A8A] line-clamp-2">
                        {artwork.title}
                      </h3>
                      <p className="text-xs text-[#44403C] mt-0.5">{artwork.artist}</p>
                      <p className="font-mono-tabular text-[11px] text-[#78716C] mt-1">
                        {matchBasis} · Similarity {Math.round(similarityScore * 100)}%
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
