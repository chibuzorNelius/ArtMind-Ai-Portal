import { ArrowLeft, BarChart3, Bot, Heart, ImagePlus, Loader2, Lock, Sparkles } from 'lucide-react';

export function SignInView({
  intendedFeatureLabel = '',
  authError = '',
  signingIn = false,
  onGoogleSignIn,
  onBackToGallery,
}) {
  return (
    <main className="max-w-[1040px] mx-auto px-4 sm:px-8 pt-10 sm:pt-14 pb-20">
      <div className="rounded-3xl border border-[#D6CEBE] bg-gradient-to-br from-[#F6F1E7] via-[#FBF9F5] to-[#EFE6D5] p-6 sm:p-10 lg:p-12 shadow-[0_18px_46px_-24px_rgba(28,25,23,0.22)]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-5 min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-mono-tabular uppercase tracking-[0.18em] text-[#9A3412]">
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Collector Sign-In Required</span>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl font-medium text-[#1C1917] leading-[1.1] text-balance break-words">
              Sign in to unlock your ArtMind study & AI tools
            </h1>

            {intendedFeatureLabel ? (
              <div
                role="status"
                className="rounded-xl border border-[#1E3A8A]/25 bg-white/85 px-4 py-3 text-sm text-[#1C1917]"
              >
                <span className="font-medium text-[#1E3A8A]">Requested access: </span>
                <span>{intendedFeatureLabel}. Sign in with Google to continue straight there.</span>
              </div>
            ) : (
              <p className="text-[15px] text-[#44403C] leading-relaxed max-w-xl">
                Visitors can browse the public museum gallery and inspect individual artwork records
                freely. Signing in with a verified Google account unlocks personal study sync, AI
                tools, and collection analytics.
              </p>
            )}

            {authError && (
              <div
                role="alert"
                className="rounded-xl border border-[#9A3412]/35 bg-[#FEF2F2] px-4 py-3 text-xs text-[#9A3412]"
              >
                {authError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onGoogleSignIn}
                disabled={signingIn}
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl text-sm font-medium bg-[#1E3A8A] text-[#FBF9F5] hover:bg-[#172554] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2.5 cursor-pointer shadow-xs"
              >
                {signingIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                    <span>Signing in with Google…</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Continue with Google</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onBackToGallery}
                disabled={signingIn}
                className="w-full sm:w-auto px-5 py-3.5 rounded-xl text-sm font-medium border border-[#D6CEBE] bg-white/85 text-[#1C1917] hover:bg-white transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Browse Public Gallery</span>
              </button>
            </div>
          </div>

          <aside className="lg:col-span-5 rounded-2xl border border-[#E5DFD3] bg-white/90 p-5 sm:p-6 space-y-4 min-w-0">
            <h2 className="font-display text-2xl font-medium text-[#1C1917]">
              Included with your account
            </h2>
            <ul className="space-y-3.5 text-sm text-[#44403C]">
              <li className="flex items-start gap-3">
                <Bot className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" aria-hidden="true" />
                <span>AI Art Assistant & curatorial commentary grounded in museum records</span>
              </li>
              <li className="flex items-start gap-3">
                <ImagePlus className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" aria-hidden="true" />
                <span>AI Painting Recognition Studio for uploaded canvases & visual matching</span>
              </li>
              <li className="flex items-start gap-3">
                <Heart className="w-4 h-4 text-[#9A3412] shrink-0 mt-0.5" aria-hidden="true" />
                <span>Saved favorites, custom collections, viewing history, and recommendations</span>
              </li>
              <li className="flex items-start gap-3">
                <BarChart3 className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" aria-hidden="true" />
                <span>Collection Analytics and interaction metrics across the exhibition</span>
              </li>
            </ul>
          </aside>
        </div>
      </div>
    </main>
  );
}
