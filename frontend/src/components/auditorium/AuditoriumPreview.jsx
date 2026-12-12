import { Component, lazy, Suspense, useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Box, X } from 'lucide-react';
import { useScrollLock } from '../../hooks/useScrollLock';
import { useToasts } from '../Toasts';
import BrandLogo from '../BrandLogo';

const AuditoriumScene = lazy(() => import('./AuditoriumScene'));

function PreviewStatus({ children }) {
  return <p role="status" className="grid h-full place-items-center p-6 text-center text-sm text-neutral-300">{children}</p>;
}

class SceneBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  render() {
    return this.state.failed
      ? <PreviewStatus>The 3D preview could not load. You can still choose seats on the seat map.</PreviewStatus>
      : this.props.children;
  }
}

function supportsWebGL() {
  try {
    const context = document.createElement('canvas').getContext('webgl2');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(context);
  } catch {
    return false;
  }
}

function PreviewDialog({ snapshot, booking, close }) {
  const dialog = useRef(null);
  const heading = useId();
  const { registerDialog } = useToasts();
  const [contextLost, setContextLost] = useState(false);
  const onContextLoss = useCallback(() => setContextLost(true), []);
  useScrollLock();

  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    const unregister = registerDialog(element);
    return () => { unregister(); element.close(); };
  }, [registerDialog]);

  return <dialog ref={dialog} aria-labelledby={heading}
    onCancel={(event) => { event.preventDefault(); close(); }}
    className="fixed inset-0 m-0 h-[100dvh] max-h-none w-full max-w-none overflow-hidden border-0 bg-[#100e13] p-0 text-white">
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-5">
      <div className="min-w-0 rounded-xl border border-white/15 bg-[#17131a]/85 px-3 py-2 backdrop-blur-md">
        <BrandLogo size="sm" />
        <h2 id={heading} className="mt-1 text-sm font-semibold">{snapshot.cinemaName} · {snapshot.hall.name}</h2>
        <p className="text-xs text-neutral-300">Approximate auditorium preview</p>
      </div>
      <button type="button" autoFocus aria-label="Close preview" onClick={close} className="pointer-events-auto inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-[#17131a]/85 px-3 py-2 text-sm text-white backdrop-blur-md hover:bg-[#34232b]">
        <X size={18} aria-hidden="true" /><span className="hidden sm:inline">Close</span>
      </button>
    </div>
    {!snapshot.supported ? <PreviewStatus>WebGL 2 is unavailable in this browser. You can still choose seats on the seat map.</PreviewStatus>
      : contextLost ? <PreviewStatus>The 3D preview lost its graphics connection. Close it to return to the seat map.</PreviewStatus>
        : <SceneBoundary><Suspense fallback={<PreviewStatus>Loading 3D auditorium…</PreviewStatus>}>
          <AuditoriumScene hall={snapshot.hall} seats={snapshot.seats} metadata={snapshot.metadata} backdrop={snapshot.backdrop}
            initialSeatId={snapshot.initialSeatId} {...booking} onContextLoss={onContextLoss} />
        </Suspense></SceneBoundary>}
  </dialog>;
}

export default function AuditoriumPreview({ showtime, seats, metadata, reservation, selectedSeatIds, ...actions }) {
  const trigger = useRef(null);
  const [snapshot, setSnapshot] = useState(null);
  const heldSeats = useMemo(() => reservation ? selectedSeatIds : new Set(), [reservation, selectedSeatIds]);

  function close() {
    setSnapshot(null);
    // The native dialog restores focus on close. Keep the trigger available during that cleanup.
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  }

  return <>
    <button ref={trigger} type="button" onClick={() => setSnapshot({
      hall: showtime.hall, cinemaName: showtime.cinema.name, backdrop: showtime.movie?.backdropPath,
      seats, metadata,
      initialSeatId: reservation?.seatIds?.find((id) => heldSeats.has(id)) ?? heldSeats.values().next().value ?? null,
      supported: supportsWebGL(),
    })} className="inline-flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs font-semibold text-red-100 hover:bg-red-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400">
      <Box size={15} aria-hidden="true" /> View in 3D
    </button>
    {snapshot && <PreviewDialog snapshot={snapshot} close={close}
      booking={{ liveSeats: seats, heldSeats, reservation, ...actions }} />}
  </>;
}
