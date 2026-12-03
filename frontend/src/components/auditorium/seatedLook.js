export const SEAT_FOV = 62;
const TAU = 2 * Math.PI;
const MIN_PITCH = -Math.PI * 0.29;
const MAX_PITCH = Math.PI * 0.35;
const REST_THRESHOLD = 0.00035;

function wrapYaw(angle) {
  return ((angle + Math.PI) % TAU + TAU) % TAU - Math.PI;
}

export function screenAngles([x, y, z]) {
  return { yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) };
}

export function dragLook(angles, horizontal, vertical, sensitivity = 0.0075) {
  return {
    yaw: wrapYaw(angles.yaw - horizontal * sensitivity),
    pitch: Math.max(MIN_PITCH, Math.min(MAX_PITCH, angles.pitch - vertical * sensitivity)),
  };
}

export function settleLook(current, target, seconds) {
  const yawGap = wrapYaw(target.yaw - current.yaw);
  const pitchGap = target.pitch - current.pitch;
  if (Math.abs(yawGap) < REST_THRESHOLD && Math.abs(pitchGap) < REST_THRESHOLD) return target;
  const portion = 1 - Math.exp(-19 * seconds);
  return { yaw: wrapYaw(current.yaw + yawGap * portion), pitch: current.pitch + pitchGap * portion };
}
