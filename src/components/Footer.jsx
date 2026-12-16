export function Footer({ onNavigate, artworkCount, user }) {
  return (
    <footer className="border-t border-[#E5DFD3] bg-[#F3EFE7]/75 mt-16 pb-20 sm:pb-12">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-8 py-10 sm:py-12 grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
        <div className="min-w-0">
          <p className="font-display text-2xl font-semibold text-[#1C1917]">ArtMind AI Portal</p>
          <p className="text-sm text-[#57534E] mt-2 leading-relaxed max-w-sm">
            An intelligent digital art museum presenting {artworkCount} public-domain paintings
            paired with multimodal recognition and grounded art-historical inquiry.
          </p>
        </div>

        <div className="min-w-0 text-sm text-[#57534E] space-y-2">
          <p className="text-xs font-medium uppercase tracking-widest text-[#78716C]">
            Collection Provenance
          </p>
          <p className="leading-relaxed">
            Paintings and accession records are sourced under CC0 1.0 Public Domain dedication from
            The Cleveland Museum of Art and The Metropolitan Museum of Art Open Access APIs.
          </p>
        </div>

        <nav
          aria-label="Footer Navigation"
          className="min-w-0 flex flex-wrap gap-x-5 gap-y-2 md:justify-end text-sm text-[#57534E] md:pr-14"
        >
          <button type="button" onClick={() => onNavigate('gallery')} className="py-1.5 hover:text-[#1E3A8A] transition-colors cursor-pointer">
            Gallery
          </button>
          <button type="button" onClick={() => onNavigate('recognition')} className="py-1.5 hover:text-[#1E3A8A] transition-colors cursor-pointer">
            AI Recognition
          </button>
          <button type="button" onClick={() => onNavigate('assistant')} className="py-1.5 hover:text-[#1E3A8A] transition-colors cursor-pointer">
            Art Assistant
          </button>
          <button type="button" onClick={() => onNavigate('dashboard')} className="py-1.5 hover:text-[#1E3A8A] transition-colors cursor-pointer">
            Dashboard
          </button>
          <button type="button" onClick={() => onNavigate('analytics')} className="py-1.5 hover:text-[#1E3A8A] transition-colors cursor-pointer">
            Analytics
          </button>
          {!user && (
            <button type="button" onClick={() => onNavigate('signin')} className="py-1.5 font-medium text-[#1E3A8A] hover:underline transition-colors cursor-pointer">
              Sign In
            </button>
          )}
        </nav>
      </div>
    </footer>
  );
}
