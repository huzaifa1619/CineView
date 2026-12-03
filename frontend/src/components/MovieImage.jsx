import { useState, useEffect } from 'react';

const FALLBACK_IMAGE = '/images/movies/fallback-poster.svg';

export default function MovieImage({ src, alt, className = '', eager = false, style, imageRef, draggable }) {
  const [imgSrc, setImgSrc] = useState(src || FALLBACK_IMAGE);

  useEffect(() => {
    setImgSrc(src || FALLBACK_IMAGE);
  }, [src]);

  return (
    <img
      ref={imageRef}
      src={imgSrc}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => {
        if (imgSrc !== FALLBACK_IMAGE) {
          setImgSrc(FALLBACK_IMAGE);
        }
      }}
      className={className}
      style={style}
      draggable={draggable}
    />
  );
}
