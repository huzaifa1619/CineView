import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Object3D } from 'three';
import { carpetTexture, makeTexture } from './sceneTextures.js';

function Surface({ position, size, rotation, color, map, emissive, light = 1 }) {
  return <mesh position={position} rotation={rotation}>
    <planeGeometry args={size} />
    <meshStandardMaterial color={color} roughness={0.91} map={map} emissive={emissive} emissiveIntensity={light} />
  </mesh>;
}

function Box({ position, size, color }) {
  return <mesh position={position}>
    <boxGeometry args={size} />
    <meshStandardMaterial color={color} roughness={0.87} />
  </mesh>;
}

function Wall({ length, height, position, yaw, fixtures = true }) {
  const segments = Math.max(2, Math.round(length / 2.15));
  const interval = length / segments;
  return <group position={position} rotation-y={yaw}>
    <Surface position={[0, height / 2, 0]} size={[length, height]} color="#26232a" />
    <Surface position={[0, 0.56, 0.012]} size={[length, 1.12]} color="#30252b" />
    <Surface position={[0, 1.14, 0.022]} size={[length, 0.062]} color="#55413a" />
    {Array.from({ length: segments }, (_, index) => {
      const x = (index + 0.5) * interval - length / 2;
      const sconce = fixtures && index % 3 === 1;
      return <group key={index} position={[x, 0, 0]}>
        <Surface position={[0, (height + 1.2) / 2, 0.028]} size={[interval - 0.055, height - 1.23]} color={index % 2 ? '#343139' : '#302d35'} />
        <Surface position={[-interval / 2 + 0.035, (height + 1.2) / 2, 0.04]} size={[0.052, height - 1.25]} color="#66424a" />
        {sconce && <>
          <Surface position={[interval * 0.27, height * 0.57, 0.046]} size={[0.19, 0.8]} color="#2b211f" />
          <Surface position={[interval * 0.27, height * 0.57, 0.055]} size={[0.032, 0.58]} color="#d09a60" emissive="#f39a58" light={1.3} />
          <Surface position={[-interval * 0.24, height * 0.73, 0.042]} size={[0.41, 0.61]} color="#18191e" />
          <Surface position={[-interval * 0.24, height * 0.73, 0.05]} size={[0.33, 0.50]} color="#2b2a2f" />
          <Surface position={[-interval * 0.24, height * 0.73 + 0.11, 0.056]} size={[0.19, 0.18]} color="#1e2022" />
        </>}
      </group>;
    })}
  </group>;
}

function ExitSign({ position, yaw, texture }) {
  return <group position={position} rotation-y={yaw}>
    <mesh>
      <planeGeometry args={[0.49, 0.17]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  </group>;
}

export function AuditoriumShell({ layout, interior }) {
  const { width, depth, height } = layout.room;
  const ceilingRibs = Math.max(3, Math.ceil(depth / 2.3));
  const sign = useMemo(() => makeTexture(128, 40, (ctx) => {
    ctx.fillStyle = '#153730';
    ctx.fillRect(0, 0, 128, 40);
    ctx.strokeStyle = '#4b8e74';
    ctx.strokeRect(3, 3, 122, 34);
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#a1d9b1';
    ctx.fillText('EXIT', 64, 29);
  }), []);
  useEffect(() => () => sign.dispose(), [sign]);
  return <>
    <Wall length={depth} height={height} position={[-width / 2, 0, depth / 2]} yaw={Math.PI / 2} />
    <Wall length={depth} height={height} position={[width / 2, 0, depth / 2]} yaw={-Math.PI / 2} />
    <Wall length={width} height={height} position={[0, 0, 0]} yaw={0} fixtures={false} />
    <group position={[0, 0, depth]} rotation-y={Math.PI}>
      <Wall length={width} height={height} position={[0, 0, 0]} yaw={0} fixtures={false} />
      {interior && [-1, 1].map((side) => <group key={side} position={[side * (width / 2 - 0.57), layout.platforms.at(-1).elevation, 0.065]}>
        <Surface position={[0, 1.05, 0]} size={[0.97, 2.1]} color="#211e23" />
        <Surface position={[0.24, 1.07, 0.016]} size={[0.11, 0.014]} color="#878085" />
        <ExitSign position={[0, 2.24, 0.028]} yaw={0} texture={sign} />
      </group>)}
    </group>
    <Surface position={[0, height, depth / 2]} rotation={[Math.PI / 2, 0, 0]} size={[width, depth]} color="#211f27" />
    {interior && Array.from({ length: ceilingRibs }, (_, index) => (
      <Box key={index} position={[0, height - 0.055, depth * (index + 0.5) / ceilingRibs]}
        size={[width * 0.95, 0.105, 0.20]} color="#2d2a31" />
    ))}
    {[-1, 1].map((side) => <ExitSign key={side} position={[side * (width / 2 - 0.57), 2.23, 0.07]} yaw={0} texture={sign} />)}
  </>;
}

function FloorSurface({ position, width, depth, map, color }) {
  const geometry = useRef(null);
  useLayoutEffect(() => {
    const uv = geometry.current.attributes.uv;
    for (let index = 0; index < uv.count; index++) {
      uv.setXY(index, (geometry.current.attributes.position.getX(index) + position[0]) * 1.75,
        (geometry.current.attributes.position.getY(index) - position[2]) * 1.75);
    }
    uv.needsUpdate = true;
  }, [position]);
  return <mesh position={position} rotation-x={-Math.PI / 2}>
    <planeGeometry ref={geometry} args={[width, depth]} />
    <meshStandardMaterial map={map} color={color} roughness={0.99} />
  </mesh>;
}

export function SeatingPlatforms({ layout }) {
  const { platforms, room, dimensions: { rowPitch, rowRise, rearClearance }, frontAisleDepth } = layout;
  const carpet = useMemo(carpetTexture, []);
  useEffect(() => () => carpet.dispose(), [carpet]);
  const rear = platforms.at(-1).elevation;
  const sections = [
    { z: frontAisleDepth / 2, elevation: 0, depth: frontAisleDepth },
    ...platforms.map((platform) => ({ ...platform, depth: rowPitch })),
    { z: room.depth - rearClearance / 2, elevation: rear, depth: rearClearance },
  ];
  return sections.map(({ z, elevation, depth }, index) => <group key={index}>
    <FloorSurface position={[0, elevation + 0.004, z]} width={room.width - 0.026} depth={depth} map={carpet}
      color={index <= 1 ? '#bdaab0' : '#a9989e'} />
    {elevation > 0 && index < sections.length - 1 && <Surface position={[0, elevation - rowRise / 2 + 0.004, z - depth / 2]}
      rotation={[0, Math.PI, 0]} size={[room.width - 0.026, rowRise]} color="#262228" />}
  </group>);
}

function StepBatch({ steps, color, emissive }) {
  const mesh = useRef(null);
  useLayoutEffect(() => {
    const object = new Object3D();
    steps.forEach(({ position, size }, index) => {
      object.position.set(...position);
      object.scale.set(...size);
      object.updateMatrix();
      mesh.current.setMatrixAt(index, object.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [steps]);
  return <instancedMesh ref={mesh} args={[undefined, undefined, steps.length]}>
    <boxGeometry />
    <meshStandardMaterial color={color} roughness={0.88} emissive={emissive} emissiveIntensity={1.55} />
  </instancedMesh>;
}

export function Aisles({ layout }) {
  const { room, platforms, dimensions: { rowPitch, columnPitch, rowRise, sideClearance } } = layout;
  const { lanes, treads, lights } = useMemo(() => {
    const sideStairs = platforms.flatMap(({ row, z }) => [-1, 1].map((side) => ({
      row, z, x: side * (room.width / 2 - sideClearance / 2),
    })));
    const lanes = [], treads = [], lights = [];
    const aisleCells = new Set(layout.aisles.map(({ row, column }) => `${row}:${column}`));
    for (const { row, column, x, z } of [...sideStairs, ...layout.aisles]) {
      const rise = platforms[row].elevation;
      const nose = z - rowPitch / 2;
      lanes.push({ position: [x, rise + 0.011, z], size: [columnPitch * 0.87, 0.016, rowPitch] });
      // Only extend a tread into the preceding row when that space is also an aisle.
      const continuous = row > 0 && (column === undefined || aisleCells.has(`${row - 1}:${column}`));
      if (continuous) treads.push({ position: [x, rise - rowRise * 0.75, nose - 0.135], size: [columnPitch * 0.87, rowRise / 2, 0.27] });
      for (const side of [-1, 1]) {
        lights.push({ position: [x + side * columnPitch * 0.3, rise + 0.027, nose + 0.042], size: [0.11, 0.014, 0.029] });
        if (continuous) lights.push({ position: [x + side * columnPitch * 0.3, rise - rowRise / 2 + 0.022, nose - 0.225], size: [0.11, 0.014, 0.029] });
      }
    }
    return { lanes, treads, lights };
  }, [layout, room, platforms, rowPitch, columnPitch, rowRise, sideClearance]);
  return <>
    <StepBatch steps={lanes} color="#58434a" />
    <StepBatch steps={treads} color="#40353a" />
    <StepBatch steps={lights} color="#f5be7e" emissive="#c47f40" />
  </>;
}

export function AuditoriumLights({ layout, detail }) {
  const { room, screen } = layout;
  return <>
    <hemisphereLight args={['#e7d9e9', '#a18272', 1.12]} />
    <directionalLight color="#e1e9ff" position={[0, screen.position[1] + 1, -1]} intensity={2.1} />
    <directionalLight color="#ffd4ad" position={[-room.width / 2, room.height + 1, room.depth * 0.75]} intensity={1.18} />
    {[-1, 1].map((side) => <pointLight key={side} position={[side * (room.width / 2 - 1.55), room.height * 0.61, room.depth * 0.48]}
      color="#ffb983" intensity={22} distance={room.width} decay={2} />)}
    <pointLight position={[0, screen.position[1], 1.25]} color="#b2c7f5" intensity={90} distance={layout.frontAisleDepth * 1.85} decay={2} />
    {detail && <pointLight position={[detail.position[0] + 0.56, detail.position[1] + 1.66, detail.position[2] - 0.96]}
      intensity={8} color="#ffe1cb" distance={3.4} />}
  </>;
}
