import { useLayoutEffect, useRef, useState } from 'react';
import HeroSlide from '../HeroSlide';
import { useObjectUrl } from '../../hooks/useObjectUrl';
import { titleLogoDefaults, titleLogoScaleRange } from '../../../../shared/titleLogoSettings.mjs';

const VIEWPORTS = { Desktop: 1440, Mobile: 390 };
const clamp = (value) => Math.round(Math.min(100, Math.max(0, value)));
const panel = 'min-w-0 space-y-3 rounded-xl border border-white/10 bg-black/25 p-3';
const resetButton = 'rounded-lg border border-white/15 px-3 py-1.5 text-xs hover:bg-white/10';
const logoControls = [
  ['titleLogoScale', 'Logo size', titleLogoScaleRange],
  ['titleLogoPositionX', 'Horizontal logo position'],
  ['titleLogoPositionY', 'Vertical logo position'],
];

function PercentageSlider({ label, value, onChange, range = [0, 100] }) {
  return <label className="grid gap-1.5">
    <span>{label} <span className="ml-1 tabular-nums text-zinc-300" aria-hidden="true">{value}%</span></span>
    <input type="range" min={range[0]} max={range[1]} value={value} aria-valuetext={`${value}%`}
      onChange={(event) => onChange(Number(event.target.value))} className="w-full accent-[#e50914]" />
  </label>;
}

export default function AdminBackdropPreview({ movie, file, titleLogoFile, onChange, onLogoChange, disabled }) {
  const { backdropPositionX: x, backdropPositionY: y } = movie;
  const [viewport, setViewport] = useState('Desktop');
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const slot = useRef(null);
  const stage = useRef(null);
  const image = useRef(null);
  const drag = useRef(null);
  const referenceWidth = VIEWPORTS[viewport];
  const scale = Math.min(1, width / referenceWidth);
  const backdropPath = useObjectUrl(file) || movie.backdropPath;
  const titleLogoPath = useObjectUrl(titleLogoFile) || movie.titleLogoPath;

  useLayoutEffect(() => {
    const container = slot.current;
    const frame = stage.current;
    const observer = new ResizeObserver(() => {
      setWidth(container.clientWidth);
      setHeight(frame.offsetHeight);
    });
    observer.observe(container);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  function startDrag(event) {
    const backdrop = image.current;
    if (disabled || !backdropPath || !backdrop?.naturalWidth || event.button !== 0) return;
    const { width, height } = backdrop.getBoundingClientRect();
    const cover = Math.max(width / backdrop.naturalWidth, height / backdrop.naturalHeight);
    drag.current = {
      pointer: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x, y,
      overflowX: backdrop.naturalWidth * cover - width,
      overflowY: backdrop.naturalHeight * cover - height,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveBackdrop(event) {
    const active = drag.current;
    if (disabled || !active || active.pointer !== event.pointerId) return;
    const nextX = active.overflowX > 1 ? clamp(active.x - 100 * (event.clientX - active.startX) / active.overflowX) : active.x;
    const nextY = active.overflowY > 1 ? clamp(active.y - 100 * (event.clientY - active.startY) / active.overflowY) : active.y;
    onChange(nextX, nextY);
  }

  return (
    <div className="min-w-0 space-y-3">
      <section aria-label="Backdrop positioning" className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Backdrop positioning</h3>
          <button type="button" onClick={() => onChange(50, 50)} className={resetButton}>Reset to Center</button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <PercentageSlider label="Horizontal position" value={x} onChange={(value) => onChange(value, y)} />
          <PercentageSlider label="Vertical position" value={y} onChange={(value) => onChange(x, value)} />
        </div>
      </section>
      <section aria-label="Title logo positioning" className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Title Logo Positioning</h3>
          <button type="button" onClick={() => onLogoChange(titleLogoDefaults)} className={resetButton}>Reset to Default</button>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {logoControls.map(([key, label, range]) => <PercentageSlider key={key} label={label} range={range}
            value={movie[key]} onChange={(value) => onLogoChange({ [key]: value })} />)}
        </div>
        <p className="text-xs text-zinc-400">{titleLogoPath
          ? 'Position uses the space around the logo. Shrink the logo for more room to move it.'
          : 'Add a title logo to see these settings in the live preview.'}</p>
      </section>
      <details className={panel}>
        <summary className="cursor-pointer rounded-lg border border-white/10 px-3 py-2 font-semibold">Live hero preview</summary>
        <div className="mt-3 space-y-2">
          <div role="group" aria-label="Hero preview viewport" className="flex gap-2">
            {Object.keys(VIEWPORTS).map((label) => (
              <button key={label} type="button" aria-pressed={viewport === label} onClick={() => setViewport(label)}
                className="rounded-lg border border-white/15 px-3 py-1.5 text-xs aria-pressed:border-red-500/70 aria-pressed:bg-red-950">
                {label}
              </button>
            ))}
          </div>
          <p className="text-xs text-zinc-400">Drag the backdrop to reframe it. An axis moves when the image extends past that edge.</p>
          <div ref={slot} className="relative mx-auto overflow-hidden" style={{ maxWidth: referenceWidth, height: height * scale }}>
            <div ref={stage} className="@container/hero absolute left-0 top-0 origin-top-left"
              style={{ width: referenceWidth, transform: `scale(${scale})`, fontFamily: 'var(--cv-font-family)' }}>
              <div className="px-[3.5%]">
                <div data-testid="hero-preview-drag" className="touch-none cursor-grab active:cursor-grabbing"
                  onPointerDown={startDrag} onPointerMove={moveBackdrop} onLostPointerCapture={() => { drag.current = null; }}>
                  <HeroSlide movie={{ ...movie, backdropPath, titleLogoPath }} backdropRef={image} heading="h4" aria-label={`${viewport} hero preview`} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </details>
    </div>
  );
}
