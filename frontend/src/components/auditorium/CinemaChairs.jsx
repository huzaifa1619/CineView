import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, Color, Object3D, Vector2 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CHAIR_DEPTH, CHAIR_STYLES, chairParts } from './chairDesign.js';
import { makeTexture, upholsteryTexture } from './sceneTextures.js';

const cupProfile = [[0.5, 0], [0.5, 0.72], [0.465, 1], [0.393, 1], [0.36, 0.83], [0.29, 0.25], [0, 0.25]]
  .map(([radius, height]) => new Vector2(radius, height));

function ChairBatch({ batch, round, textures }) {
  const mesh = useRef(null);
  useLayoutEffect(() => {
    const object = new Object3D();
    const color = new Color();
    batch.parts.forEach(({ position, size, tilt, yaw, color: tint }, index) => {
      object.position.set(...position);
      object.scale.set(...size);
      object.rotation.set(tilt, yaw, 0, 'YXZ');
      object.updateMatrix();
      mesh.current.setMatrixAt(index, object.matrix);
      mesh.current.setColorAt(index, color.set(tint));
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.instanceColor.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [batch]);
  return <instancedMesh ref={mesh} args={[undefined, undefined, batch.parts.length]}>
    {batch.shape === 'soft' && <primitive attach="geometry" object={round} />}
    {batch.shape === 'box' && <boxGeometry />}
    {batch.shape === 'cup' && <latheGeometry args={[cupProfile, 16]} />}
    <meshStandardMaterial map={textures[batch.surface] ?? null}
      roughness={batch.surface === 'leather' ? 0.55 : batch.surface === 'cup' ? 0.48 : 0.86}
      metalness={batch.surface === 'cup' ? 0.22 : 0} />
  </instancedMesh>;
}

function SeatNumbers({ chairs, scale }) {
  const labels = useMemo(() => {
    const columns = 16;
    const rows = Math.ceil(chairs.length / columns);
    const texture = makeTexture(columns * 48, rows * 20, (ctx) => {
      ctx.font = '600 12px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      chairs.forEach((chair, index) => {
        const x = index % columns * 48;
        const y = Math.floor(index / columns) * 20;
        ctx.fillStyle = '#272529';
        ctx.fillRect(x + 5, y + 2, 38, 16);
        ctx.fillStyle = '#ddd1b7';
        ctx.fillText(`${chair.rowLabel}${chair.seatNumber}`, x + 24, y + 10);
      });
    });
    const positions = [], uv = [];
    chairs.forEach((chair, index) => {
      const [x, y, z] = chair.position;
      const style = CHAIR_STYLES[chair.category] ?? CHAIR_STYLES.standard;
      const height = y + 0.44 + style.backHeight * 0.78;
      const back = 0.405 + style.tilt * style.backHeight * 0.28;
      const local = [[-0.09, -0.038], [0.09, -0.038], [0.09, 0.038], [-0.09, -0.038], [0.09, 0.038], [-0.09, 0.038]];
      const u = index % columns;
      const v = rows - 1 - Math.floor(index / columns);
      for (const [a, b] of local) {
        positions.push(x + (a * Math.cos(chair.yaw) + back * Math.sin(chair.yaw)) * scale, height + b,
          z + (back * Math.cos(chair.yaw) - a * Math.sin(chair.yaw)) * scale);
        uv.push((u + (a > 0 ? 1 : 0)) / columns, (v + (b > 0 ? 1 : 0)) / rows);
      }
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    return { geometry, texture };
  }, [chairs, scale]);
  useEffect(() => () => { labels.geometry.dispose(); labels.texture.dispose(); }, [labels]);
  return <mesh geometry={labels.geometry}>
    <meshBasicMaterial map={labels.texture} alphaTest={0.55} toneMapped={false} />
  </mesh>;
}

function ChairContactShadows({ chairs, scale }) {
  const mesh = useRef(null);
  const texture = useMemo(() => makeTexture(32, 32, (ctx) => {
    const gradient = ctx.createRadialGradient(16, 16, 3, 16, 16, 16);
    gradient.addColorStop(0, 'rgba(0, 0, 0, 0.53)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);
  }), []);
  useEffect(() => () => texture.dispose(), [texture]);
  useLayoutEffect(() => {
    const object = new Object3D();
    object.rotation.x = -Math.PI / 2;
    object.scale.set(0.79 * scale, 1.1 * scale, 1);
    chairs.forEach(({ position: [x, y, z] }, index) => {
      object.position.set(x, y + 0.008, z);
      object.updateMatrix();
      mesh.current.setMatrixAt(index, object.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [chairs, scale]);
  return <instancedMesh ref={mesh} args={[undefined, undefined, chairs.length]}>
    <planeGeometry />
    <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
  </instancedMesh>;
}

export function Chairs({ chairs, dimensions }) {
  const scale = Math.min(1, dimensions.columnPitch * 0.95 / 0.79, dimensions.rowPitch * 0.9 / CHAIR_DEPTH);
  const round = useMemo(() => new RoundedBoxGeometry(1, 1, 1, 1, 0.21), []);
  const textures = useMemo(() => ({ fabric: upholsteryTexture(false), leather: upholsteryTexture(true) }), []);
  useEffect(() => () => { round.dispose(); Object.values(textures).forEach((texture) => texture.dispose()); }, [round, textures]);
  const batches = useMemo(() => {
    const designs = new Map(Object.keys(CHAIR_STYLES).map((category) => [category, chairParts(category)]));
    const result = new Map();
    for (const chair of chairs) for (const part of designs.get(chair.category) ?? designs.get('standard')) {
      const name = `${part.shape}-${part.surface}`;
      if (!result.has(name)) result.set(name, { shape: part.shape, surface: part.surface, parts: [] });
      const [x, y, z] = chair.position;
      const [u, v, w] = part.position;
      const cosine = Math.cos(chair.yaw), sine = Math.sin(chair.yaw);
      result.get(name).parts.push({ color: part.color, yaw: chair.yaw, tilt: part.rotation,
        position: [x + (u * cosine + w * sine) * scale, y + v, z + (w * cosine - u * sine) * scale],
        size: [part.size[0] * scale, part.size[1], part.size[2] * scale] });
    }
    return result;
  }, [chairs, scale]);

  return <>
    <ChairContactShadows chairs={chairs} scale={scale} />
    {[...batches].map(([key, batch]) => <ChairBatch key={key} batch={batch} round={round} textures={textures} />)}
    <SeatNumbers chairs={chairs} scale={scale} />
  </>;
}
