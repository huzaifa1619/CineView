import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { LayoutGrid, RotateCcw } from 'lucide-react';
import { AuditoriumCamera } from './AuditoriumCamera';
import { adaptHallGrid } from './hallData.js';
import { buildAuditoriumLayout } from './auditoriumLayout.js';
import { CHAIR_STYLES } from './chairDesign.js';
import { Chairs } from './CinemaChairs';
import ChairInteraction from './ChairInteraction';
import AuditoriumBookingPanel from './AuditoriumBookingPanel';
import CinemaScreen from './CinemaScreen';
import SeatPreviewPicker from './SeatPreviewPicker';
import { Aisles, AuditoriumLights, AuditoriumShell, SeatingPlatforms } from './SceneParts';

const panel = 'rounded-xl border border-white/15 bg-[#17131a]/85 p-2 backdrop-blur-md sm:px-3';
const control = 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#211a22] px-2.5 text-white hover:bg-white/10';

export default function AuditoriumScene({ hall, seats, metadata, backdrop, initialSeatId, liveSeats, heldSeats, onContextLoss, ...booking }) {
  const layout = useMemo(() => buildAuditoriumLayout(adaptHallGrid(hall, seats, metadata)), [hall, seats, metadata]);
  const chairs = useMemo(() => [...layout.seatsById.values()], [layout]);
  const [view, setView] = useState({ seatId: initialSeatId, inspect: false });
  const [hoveredId, setHoveredId] = useState(null);
  const [reset, setReset] = useState(0);
  const [artwork, setArtwork] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const curtain = useRef(null);
  const animation = useRef(null);
  const { seatId, inspect } = view;
  const seat = layout.seatsById.get(seatId);
  const interior = Boolean(seat);
  const inspectedChair = inspect ? seat : null;
  const maxDpr = matchMedia('(pointer: coarse)').matches ? 1.25 : 1.5;
  const liveSeatsById = useMemo(() => new Map(liveSeats.map((entry) => [entry.id, entry])), [liveSeats]);
  const preview = seat && (liveSeatsById.get(seat.id) ?? { ...seat, category: { name: seat.categoryName ?? CHAIR_STYLES[seat.category]?.label } });
  const hovered = !seat && liveSeatsById.get(hoveredId);
  const camera = useMemo(() => {
    if (!seat || !inspect) return seat?.camera;
    const [x, y, z] = seat.position;
    return { position: [x + 0.37, y + 1.63, z - 1.34], target: [x, y + 0.63, z], fov: 44 };
  }, [seat, inspect]);
  const scenery = useMemo(() => <>
    <AuditoriumLights layout={layout} detail={inspectedChair} />
    <AuditoriumShell layout={layout} interior={interior} />
    <CinemaScreen screen={layout.screen} backdrop={backdrop} onArtwork={setArtwork} />
    <SeatingPlatforms layout={layout} />
    <Aisles layout={layout} />
    <Chairs chairs={chairs} dimensions={layout.dimensions} />
  </>, [layout, inspectedChair, interior, backdrop, chairs]);

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(preference.matches);
    preference.addEventListener('change', sync);
    return () => preference.removeEventListener('change', sync);
  }, []);

  useLayoutEffect(() => {
    const cover = animation.current;
    if (cover?.playState !== 'finished') return;
    let nextFrame = requestAnimationFrame(() => {
      nextFrame = requestAnimationFrame(() => {
        const reveal = curtain.current.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'ease-out' });
        cover.cancel();
        animation.current = reveal;
        reveal.onfinish = () => { animation.current = null; setTransitioning(false); };
      });
    });
    return () => cancelAnimationFrame(nextFrame);
  }, [view]);

  useLayoutEffect(() => () => animation.current?.cancel(), []);

  function showView(next) {
    if (animation.current || (seatId === next.seatId && inspect === next.inspect)) return;
    setHoveredId(null);
    if (reducedMotion) {
      setView(next);
      return;
    }
    // Cross rows and the cutaway boundary at full opacity to keep geometry out of the transition.
    setTransitioning(true);
    const cover = curtain.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 115, easing: 'ease-in', fill: 'forwards' });
    animation.current = cover;
    cover.onfinish = () => setView(next);
  }

  if (!chairs.length) return <p role="status" className="grid h-full place-items-center text-sm text-neutral-300">This hall has no seats to preview.</p>;

  return <>
    <div className="absolute inset-0 bg-[#100e13]" aria-label="3D auditorium visualization" role="img"
      data-seat-count={chairs.length} data-screen-artwork={artwork} data-camera-transition={transitioning}
      data-preview-mode={seat ? (inspect ? 'chair' : 'seat') : 'overview'}>
      <Canvas frameloop="demand" dpr={[1, maxDpr]} camera={{ near: 0.045 }} gl={{ antialias: true }}
        onCreated={({ gl }) => { gl.toneMappingExposure = 1.15; }}>
        <color attach="background" args={['#100e13']} />
        {scenery}
        <ChairInteraction chairs={chairs} dimensions={layout.dimensions} liveSeatsById={liveSeatsById} hoveredId={hoveredId}
          enabled={!seat && !transitioning} onHover={setHoveredId} onPreview={(id) => showView({ seatId: id, inspect: false })} />
        <AuditoriumCamera room={layout.room} seatCamera={camera} inspect={inspect} reset={reset}
          reducedMotion={reducedMotion} onContextLoss={onContextLoss} />
      </Canvas>
    </div>
    <div ref={curtain} aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[#100e13] opacity-0" />
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-xs text-neutral-200 sm:p-5">
      <AuditoriumBookingPanel preview={preview} hovered={hovered} inspecting={inspect} {...booking} />
      <div className={`pointer-events-auto relative flex w-full flex-wrap items-center gap-1.5 sm:w-auto sm:gap-2 ${panel}`}>
        {!inspect && <p className="w-full text-neutral-300">{seat ? 'Drag to look around' : 'Drag to rotate · Scroll or pinch to zoom'}</p>}
        <SeatPreviewPicker chairs={chairs} seatId={seatId} heldSeats={heldSeats} liveSeatsById={liveSeatsById}
          onChoose={(id) => showView({ seatId: id, inspect: false })} />
        {seat && <button type="button" aria-label="Auditorium overview" title="Auditorium overview" className={control}
          onClick={() => showView({ seatId: null, inspect: false })}><LayoutGrid size={14} aria-hidden="true" /> Overview</button>}
        <button type="button" className={control}
          onClick={() => inspect ? showView({ seatId, inspect: false }) : setReset((previous) => previous + 1)}>
          <RotateCcw size={14} aria-hidden="true" /> Reset view
        </button>
        {import.meta.env.DEV && seat && <button type="button" aria-pressed={inspect} className={control}
          onClick={() => showView({ seatId, inspect: !inspect })}>{inspect ? 'Seat POV' : 'Inspect chair'}</button>}
      </div>
    </div>
  </>;
}
