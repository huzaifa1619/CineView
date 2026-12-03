import { useLayoutEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { Box3, Color, Object3D, Raycaster, Vector2, Vector3 } from 'three';
import { CHAIR_DEPTH, CHAIR_STYLES } from './chairDesign.js';
import { availabilityFor } from './seatAvailability.js';

const TAP_SLOP = 7;

export default function ChairInteraction({ chairs, dimensions, liveSeatsById, hoveredId, enabled, onHover, onPreview }) {
  const { camera, gl, invalidate } = useThree();
  const rail = useRef(null);
  const callbacks = useRef({ onHover, onPreview });
  const currentColors = useRef([]);
  const scale = Math.min(1, dimensions.columnPitch * 0.95 / 0.79, dimensions.rowPitch * 0.9 / CHAIR_DEPTH);
  const targets = useMemo(() => chairs.map(({ id, category, position: [x, y, z] }) => {
    const style = CHAIR_STYLES[category] ?? CHAIR_STYLES.standard;
    const top = 0.44 + style.backHeight + style.headHeight * 0.66;
    const width = style.width * scale;
    const half = width / 2;
    // Match the padded seat and back separately so aisles and the space over the seat remain clear.
    const bounds = [
      new Box3(new Vector3(x - half, y + 0.27, z - 0.43 * scale), new Vector3(x + half, y + 0.66, z + 0.36 * scale)),
      new Box3(new Vector3(x - half * 0.83, y + 0.48, z + 0.13 * scale), new Vector3(x + half * 0.83, y + top, z + 0.46 * scale)),
    ];
    return { id, bounds, railPosition: [x, y + top - 0.08, z + (0.372 + style.tilt * 0.49) * scale], width };
  }), [chairs, scale]);

  useLayoutEffect(() => {
    callbacks.current = { onHover, onPreview };
  }, [onHover, onPreview]);

  useLayoutEffect(() => {
    const marker = new Object3D();
    targets.forEach(({ railPosition, width }, index) => {
      marker.position.set(...railPosition);
      marker.scale.set(width * 0.57, 0.022, 0.032);
      marker.updateMatrix();
      rail.current.setMatrixAt(index, marker.matrix);
    });
    rail.current.instanceMatrix.needsUpdate = true;
    rail.current.computeBoundingSphere();
    currentColors.current = [];
  }, [targets]);

  useLayoutEffect(() => {
    const color = new Color();
    let changed = false;
    targets.forEach(({ id }, index) => {
      const seat = liveSeatsById.get(id);
      const accent = id === hoveredId ? (seat?.status === 'mine' ? '#ff5771' : '#fff0c9') : availabilityFor(seat).accent;
      if (currentColors.current[index] === accent) return;
      currentColors.current[index] = accent;
      rail.current.setColorAt(index, color.set(accent));
      changed = true;
    });
    if (changed) {
      rail.current.instanceColor.needsUpdate = true;
      invalidate();
    }
  }, [targets, liveSeatsById, hoveredId, invalidate]);

  useLayoutEffect(() => {
    if (!enabled) return;
    const canvas = gl.domElement;
    const raycaster = new Raycaster();
    const ndc = new Vector2();
    const point = new Vector3();
    const activePointers = new Set();
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    let press, frame, hoverPosition, hovered = null;

    function pick(x, y) {
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height || x < box.left || x > box.right || y < box.top || y > box.bottom) return null;
      ndc.set((x - box.left) * 2 / box.width - 1, 1 - (y - box.top) * 2 / box.height);
      camera.updateMatrixWorld();
      raycaster.setFromCamera(ndc, camera);
      let nearest = Infinity;
      let id = null;
      for (const target of targets) for (const bounds of target.bounds) {
        if (!raycaster.ray.intersectBox(bounds, point)) continue;
        const distance = point.distanceToSquared(raycaster.ray.origin);
        if (distance < nearest) {
          nearest = distance;
          id = target.id;
        }
      }
      return id;
    }

    function reportHover(id) {
      if (id === hovered) return;
      hovered = id;
      canvas.style.cursor = id == null ? 'grab' : 'pointer';
      callbacks.current.onHover(id);
    }

    canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', (event) => {
      activePointers.add(event.pointerId);
      hoverPosition = null;
      press = activePointers.size === 1 && event.button === 0
        ? { id: event.pointerId, x: event.clientX, y: event.clientY,
            chairId: pick(event.clientX, event.clientY) }
        : null;
    }, options);
    canvas.addEventListener('pointermove', (event) => {
      if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > TAP_SLOP) press = null;
      if (event.pointerType === 'touch') return;
      hoverPosition = activePointers.size ? null : [event.clientX, event.clientY];
      if (!frame) frame = requestAnimationFrame(() => {
        frame = null;
        reportHover(hoverPosition ? pick(...hoverPosition) : null);
      });
    }, options);
    canvas.addEventListener('pointerup', (event) => {
      activePointers.delete(event.pointerId);
      if (press?.id !== event.pointerId) return;
      const { x, y, chairId } = press;
      press = null;
      if (chairId == null || Math.hypot(event.clientX - x, event.clientY - y) > TAP_SLOP) return;
      if (chairId === pick(event.clientX, event.clientY)) {
        reportHover(null);
        callbacks.current.onPreview(chairId);
      }
    }, options);
    for (const type of ['pointercancel', 'lostpointercapture']) canvas.addEventListener(type, (event) => {
      activePointers.delete(event.pointerId);
      if (press?.id === event.pointerId) press = null;
    }, options);
    const clearHover = () => {
      hoverPosition = null;
      reportHover(null);
    };
    canvas.addEventListener('pointerleave', clearHover, options);
    canvas.addEventListener('wheel', clearHover, { ...options, passive: true });
    return () => {
      listeners.abort();
      if (frame) cancelAnimationFrame(frame);
      canvas.style.cursor = '';
    };
  }, [enabled, camera, gl, targets]);

  return <instancedMesh ref={rail} args={[undefined, undefined, targets.length]}>
    <boxGeometry />
    <meshBasicMaterial toneMapped={false} />
  </instancedMesh>;
}
