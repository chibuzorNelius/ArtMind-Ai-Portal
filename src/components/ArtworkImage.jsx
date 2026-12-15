import { useEffect, useState } from 'react';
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
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center bg-gradient-to-br from-[#EFEAE0] to-[#E5DDD0] text-[#57534E] p-6 text-center border border-[#E5DFD3] ${className}`}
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
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#EFEAE0] via-[#E8E1D4] to-[#E2D9C9] animate-pulse"
        />
      )}
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover transition-all duration-500 ease-gallery ${
          loaded ? 'opacity-100' : 'opacity-0'
        } ${imgClassName}`}
      />
    </div>
  );
}
