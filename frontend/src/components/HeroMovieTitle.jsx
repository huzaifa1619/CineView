import { useState } from 'react';
import { titleLogoDefaults } from '../../../shared/titleLogoSettings.mjs';

function measureLogo(image) {
  const { naturalWidth, naturalHeight } = image;
  const fullImage = { x: 0, y: 0, width: 1, height: 1, aspectRatio: naturalWidth / naturalHeight };
  const scale = Math.min(1, 512 / Math.max(naturalWidth, naturalHeight));
  const canvas = document.createElement('canvas');
  const width = canvas.width = Math.max(1, Math.round(naturalWidth * scale));
  const height = canvas.height = Math.max(1, Math.round(naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) return fullImage;

  let pixels;
  try {
    context.drawImage(image, 0, 0, width, height);
    pixels = context.getImageData(0, 0, width, height).data;
  } catch {
    return fullImage;
  }

  let left = width, right = -1, top = height, bottom = -1;
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      if (pixels[(row * width + column) * 4 + 3] === 0) continue;
      left = Math.min(left, column);
      right = Math.max(right, column);
      top = Math.min(top, row);
      bottom = row;
    }
  }
  if (right < 0) return null;

  // Leave one sample pixel around the detected artwork to retain antialiased edges.
  const x = Math.max(0, left - 1) / width;
  const y = Math.max(0, top - 1) / height;
  const visibleWidth = Math.min(width, right + 2) / width - x;
  const visibleHeight = Math.min(height, bottom + 2) / height - y;
  return { x, y, width: visibleWidth, height: visibleHeight, aspectRatio: fullImage.aspectRatio * visibleWidth / visibleHeight };
}

export default function HeroMovieTitle({ movie, className }) {
  const { title, titleLogoPath, titleLogoScale, titleLogoPositionX, titleLogoPositionY } = movie;
  const [bounds, setBounds] = useState();
  if (!titleLogoPath || bounds === null) return title;

  const x = titleLogoPositionX ?? titleLogoDefaults.titleLogoPositionX;
  const y = titleLogoPositionY ?? titleLogoDefaults.titleLogoPositionY;
  const extent = (titleLogoScale ?? titleLogoDefaults.titleLogoScale) * 2 / 3;
  return <span data-title-logo-stage className={`relative block w-full ${className}`} style={{ containerType: 'size' }}>
    {!bounds && <span className="flex h-full items-center">{title}</span>}
    <span data-title-logo-artwork className="absolute block overflow-hidden" style={bounds ? {
      width: `min(${extent}cqw, ${extent * bounds.aspectRatio}cqh)`,
      aspectRatio: bounds.aspectRatio,
      left: `${x}%`,
      top: `${y}%`,
      transform: `translate(-${x}%, -${y}%)`,
    } : { visibility: 'hidden' }}>
      <img src={titleLogoPath} alt={bounds ? title : ''} className="absolute block h-auto max-w-none" draggable={false}
        onLoad={(event) => setBounds(measureLogo(event.currentTarget))} onError={() => setBounds(null)}
        style={bounds ? {
          width: `${100 / bounds.width}%`,
          left: `${-100 * bounds.x / bounds.width}%`,
          top: `${-100 * bounds.y / bounds.height}%`,
        } : undefined} />
    </span>
  </span>;
}
