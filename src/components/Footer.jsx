export function Footer({ onNavigate, artworkCount }) {
  return (
    <footer className="border-t border-[#E5DFD3] bg-[#F3EFE7]/70 mt-20">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-8 py-12 grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
        <div>
          <p className="font-display text-2xl font-semibold text-[#1C1917]">ArtMind AI Portal</p>
          <p className="text-sm text-[#57534E] mt-2 leading-relaxed max-w-sm">
            An intelligent digital art museum presenting {artworkCount} public-domain paintings
            paired with multimodal recognition and grounded art-historical inquiry.
          </p>
        </div>

        <div className="text-sm text-[#57534E] space-y-2">
          <p className="text-xs font-medium uppercase tracking-widest text-[#78716C]">
            Collection Provenance
          </p>
          <p className="leading-relaxed">
            Paintings and accession records are sourced under CC0 1.0 Public Domain dedication from
            The Cleveland Museum of Art and The Metropolitan Museum of Art Open Access APIs.
          </p>
        </div>

        <div className="flex flex-wrap gap-x-6 gap-y-2 md:justify-end text-sm text-[#57534E]">
          <button type="button" onClick={() => onNavigate('gallery')} className="hover:text-[#1C1917] cursor-pointer">
            Gallery
          </button>
          <button type="button" onClick={() => onNavigate('recognition')} className="hover:text-[#1C1917] cursor-pointer">
            AI Recognition
          </button>
          <button type="button" onClick={() => onNavigate('assistant')} className="hover:text-[#1C1917] cursor-pointer">
            Art Assistant
          </button>
          <button type="button" onClick={() => onNavigate('dashboard')} className="hover:text-[#1C1917] cursor-pointer">
            Dashboard
          </button>
          <button type="button" onClick={() => onNavigate('analytics')} className="hover:text-[#1C1917] cursor-pointer">
            Analytics
          </button>
        </div>
      </div>
    </footer>
  );
}
