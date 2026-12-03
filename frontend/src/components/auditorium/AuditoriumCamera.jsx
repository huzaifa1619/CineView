import { useEffect, useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { OVERVIEW_FOV, overviewCamera } from './auditoriumLayout.js';
import { dragLook, screenAngles, SEAT_FOV, settleLook } from './seatedLook.js';

export function AuditoriumCamera({ room, seatCamera, inspect, reset, reducedMotion, onContextLoss }) {
  const { camera, gl, invalidate, size } = useThree();
  const aspect = size.width / Math.max(size.height, 1);
  const overviewReset = seatCamera ? 0 : reset;
  const look = useRef(null);
  const appliedReset = useRef(reset);

  function applyLook(angles) {
    camera.rotation.set(angles.pitch, angles.yaw, 0, 'YXZ');
    if (import.meta.env.DEV) {
      gl.domElement.dataset.seatedAngles = `${angles.yaw},${angles.pitch},${camera.rotation.z}`;
    }
  }

  useFrame(() => {
    const state = look.current;
    if (!state || state.current === state.target) return;
    const now = performance.now();
    state.current = reducedMotion ? state.target : settleLook(state.current, state.target, (now - state.lastUpdate) / 1000);
    state.lastUpdate = now;
    applyLook(state.current);
    if (state.current !== state.target) invalidate();
  });

  useEffect(() => {
    const canvas = gl.domElement;
    canvas.addEventListener('webglcontextlost', onContextLoss);
    return () => canvas.removeEventListener('webglcontextlost', onContextLoss);
  }, [gl, onContextLoss]);

  useLayoutEffect(() => {
    if (!aspect) return;
    const overview = overviewCamera(room, aspect);
    const pose = seatCamera || overview;
    camera.position.set(...pose.position);
    camera.fov = seatCamera?.fov ?? (seatCamera ? SEAT_FOV : OVERVIEW_FOV);
    camera.far = Math.max(100, overview.distance * 4);
    camera.lookAt(...pose.target);
    camera.updateProjectionMatrix();
    invalidate();
    const canvas = gl.domElement;
    if (import.meta.env.DEV) {
      canvas.dataset.cameraAnchor = camera.position.toArray().join(',');
      canvas.dataset.cameraFov = String(camera.fov);
      delete canvas.dataset.seatedAngles;
    }
    if (seatCamera) {
      if (inspect) return;
      const home = screenAngles(seatCamera.direction);
      const state = { home, current: home, target: home, lastUpdate: 0 };
      look.current = state;
      applyLook(home);
      const listeners = new AbortController();
      const options = { signal: listeners.signal };
      let drag = null;
      canvas.style.touchAction = 'none';
      canvas.style.cursor = 'grab';
      canvas.addEventListener('pointerdown', (event) => {
        if (drag || event.button !== 0) return;
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
        canvas.setPointerCapture(event.pointerId);
        canvas.style.cursor = 'grabbing';
      }, options);
      canvas.addEventListener('pointermove', (event) => {
        if (drag?.id !== event.pointerId) return;
        if (state.current === state.target) state.lastUpdate = performance.now();
        state.target = dragLook(state.target, event.clientX - drag.x, event.clientY - drag.y);
        drag.x = event.clientX;
        drag.y = event.clientY;
        invalidate();
      }, options);
      const endDrag = (event) => {
        if (drag?.id !== event.pointerId) return;
        drag = null;
        canvas.style.cursor = 'grab';
      };
      for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(event, endDrag, options);
      return () => {
        look.current = null;
        listeners.abort();
        if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
        canvas.style.touchAction = '';
        canvas.style.cursor = '';
      };
    }

    const controls = new OrbitControls(camera, canvas);
    controls.target.set(...overview.target);
    controls.enablePan = false;
    controls.minAzimuthAngle = -0.72;
    controls.maxAzimuthAngle = 0.72;
    controls.minPolarAngle = 0.36;
    controls.maxPolarAngle = 1.27;
    controls.minDistance = overview.distance * 0.58;
    controls.maxDistance = overview.distance * 1.55;
    controls.update();
    controls.addEventListener('change', invalidate);
    return () => controls.dispose();
  }, [aspect, camera, gl, inspect, invalidate, overviewReset, room, seatCamera]);

  useLayoutEffect(() => {
    if (reset === appliedReset.current) return;
    appliedReset.current = reset;
    if (look.current) {
      look.current.target = look.current.home;
      look.current.lastUpdate = performance.now();
      invalidate();
    }
  }, [invalidate, reset]);

  return null;
}
