import React from 'react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'An unexpected interface error occurred.',
    };
  }

  componentDidCatch(error, info) {
    console.error('ArtMind UI Error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FBF9F5] text-[#1C1917] flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-lg w-full rounded-2xl border border-[#E5DFD3] bg-[#F3EFE7] p-6 sm:p-8 shadow-sm">
            <p className="font-mono-tabular text-xs uppercase tracking-widest text-[#78716C] mb-2">
              Portal Recovery
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold mb-3">
              Something interrupted this gallery view
            </h1>
            <p className="text-sm text-[#57534E] leading-relaxed mb-6 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl text-sm font-medium bg-[#1C1917] text-[#FBF9F5] hover:bg-[#1E3A8A] transition-colors cursor-pointer"
            >
              Reload Gallery
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
