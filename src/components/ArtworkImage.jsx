import { useState } from 'react';
import { ImageOff } from 'lucide-react';

export function ArtworkImage({
  src,
  alt,
  title,
  artist,
  className = '',
  imgClassName = '',
  eager = false,
  aspectRatio,
}) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center bg-[#EBE6DF] text-[#57534E] p-6 text-center border border-[#E5DFD3] ${className}`}
        style={aspectRatio ? { aspectRatio } : { minHeight: '220px' }}
        role="img"
        aria-label={alt || title}
      >
        <ImageOff className="w-6 h-6 mb-3 text-[#78716C]" aria-hidden="true" />
        <p className="font-display text-lg font-medium text-[#1C1917] leading-snug">
          {title || 'Artwork unavailable'}
        </p>
        {artist && <p className="text-xs text-[#78716C] mt-1">{artist}</p>}
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-[#EBE6DF] ${className}`}
      style={aspectRatio ? { aspectRatio } : undefined}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover transition-transform duration-500 ease-gallery ${imgClassName}`}
      />
    </div>
  );
}
