import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { PlaneGeometry } from 'three';
import { makeTexture } from './sceneTextures.js';

const WIDTH = 1024;
const HEIGHT = 436;

function drawFallback(ctx) {
  const gradient = ctx.createRadialGradient(WIDTH * 0.5, HEIGHT * 0.45, 9, WIDTH * 0.5, HEIGHT * 0.45, WIDTH * 0.56);
  gradient.addColorStop(0, '#999797');
  gradient.addColorStop(0.66, '#5e6066');
  gradient.addColorStop(1, '#353941');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

function curvedSurface(width, height, curve) {
  const geometry = new PlaneGeometry(width, height, 24, 1);
  const points = geometry.attributes.position;
  for (let i = 0; i < points.count; i++) points.setZ(i, curve * (points.getX(i) * 2 / width) ** 2);
  geometry.computeVertexNormals();
  return geometry;
}

export default function CinemaScreen({ screen, backdrop, onArtwork }) {
  const { width, height, position } = screen;
  const curve = Math.min(0.22, width * 0.015);
  const invalidate = useThree((state) => state.invalidate);
  const front = useMemo(() => curvedSurface(width, height, curve), [width, height, curve]);
  const frame = useMemo(() => curvedSurface(width + 0.11, height + 0.10, curve), [width, height, curve]);
  const texture = useMemo(() => makeTexture(WIDTH, HEIGHT, drawFallback), []);
  useEffect(() => () => { front.dispose(); frame.dispose(); }, [front, frame]);
  useEffect(() => () => texture.dispose(), [texture]);

  useEffect(() => {
    const ctx = texture.image.getContext('2d');
    drawFallback(ctx);
    texture.needsUpdate = true;
    onArtwork(false);
    invalidate();
    if (!backdrop) return;
    let url;
    try { url = new URL(backdrop, window.location.origin); } catch { return; }
    if (url.origin !== window.location.origin) return;
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(WIDTH / image.naturalWidth, HEIGHT / image.naturalHeight);
      const imageWidth = image.naturalWidth * scale;
      const imageHeight = image.naturalHeight * scale;
      ctx.fillStyle = '#080809';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.drawImage(image, (WIDTH - imageWidth) / 2, (HEIGHT - imageHeight) / 2, imageWidth, imageHeight);
      texture.needsUpdate = true;
      onArtwork(true);
      invalidate();
    };
    image.src = url.href;
    return () => { image.onload = null; };
  }, [backdrop, invalidate, onArtwork, texture]);

  return <group position={position}>
    <mesh position={[0, 0, -0.115]}>
      <boxGeometry args={[width + 0.82, height + 0.63, 0.16]} />
      <meshStandardMaterial color="#110f14" roughness={0.99} />
    </mesh>
    <mesh position-z={-0.018} geometry={frame}><meshBasicMaterial color="#090809" /></mesh>
    <mesh geometry={front}><meshBasicMaterial map={texture} color="#ded9d8" toneMapped={false} /></mesh>
  </group>;
}
