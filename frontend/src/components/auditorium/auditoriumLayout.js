// Approximate metres. X runs across the hall, Y is up, and +Z points toward the rear.
export const AUDITORIUM_DIMENSIONS = Object.freeze({
  columnPitch: 0.86,
  rowPitch: 1.24,
  rowRise: 0.29,
  frontClearance: 4.65,
  sideClearance: 1.15,
  rearClearance: 1.2,
  headroom: 4.7,
  eyeHeight: 1.27,
});

export function buildAuditoriumLayout(grid, dimensions = AUDITORIUM_DIMENSIONS) {
  const { columnPitch, rowPitch, rowRise, frontClearance, sideClearance, rearClearance, headroom, eyeHeight } = dimensions;
  const seatingWidth = grid.columns * columnPitch;
  const rearRise = (grid.rows - 1) * rowRise;
  const width = seatingWidth + 2 * sideClearance;
  const screen = {
    width: Math.min(width - 1.45, 17, Math.max(4, seatingWidth * 0.9)),
    position: [0, 0, 0.39],
  };
  screen.height = screen.width / 2.35;
  screen.position[1] = 0.92 + screen.height / 2;
  const frontAisleDepth = Math.max(frontClearance, screen.width * 0.51);
  const room = {
    width,
    depth: frontAisleDepth + grid.rows * rowPitch + rearClearance,
    height: Math.max(rearRise + headroom, 6, screen.position[1] + screen.height / 2 + 0.65),
  };

  const columnX = (column) => (column - (grid.columns - 1) / 2) * columnPitch;
  const rowZ = (row) => frontAisleDepth + (row + 0.5) * rowPitch;
  const platforms = Array.from({ length: grid.rows }, (_, row) => ({ row, z: rowZ(row), elevation: row * rowRise }));
  const seatsById = new Map();
  for (const chair of grid.chairs) {
    const position = [columnX(chair.column), chair.row * rowRise, rowZ(chair.row)];
    const eye = [position[0], position[1] + eyeHeight, position[2] + 0.045];
    const delta = screen.position.map((value, axis) => value - eye[axis]);
    const distance = Math.hypot(...delta);
    seatsById.set(chair.id, {
      ...chair,
      position,
      yaw: 0, // Chair geometry faces -Z. The eye can turn toward screen center.
      camera: { position: eye, target: [...screen.position], direction: delta.map((value) => value / distance) },
    });
  }

  return {
    dimensions, room, screen, frontAisleDepth, platforms, seatsById,
    aisles: grid.aisles.map(({ row, column }) => ({ row, column, x: columnX(column), z: rowZ(row) })),
  };
}

export const OVERVIEW_FOV = 48;

export function overviewCamera(room, aspect) {
  const target = [0, room.height * 0.28, room.depth * 0.46];
  const heading = [0.31, 0.57, 0.76];
  const front = heading.map((value) => value / Math.hypot(...heading));
  const groundLength = Math.hypot(front[0], front[2]);
  const right = [front[2] / groundLength, 0, -front[0] / groundLength];
  const up = [-front[1] * front[0] / groundLength, groundLength, -front[1] * front[2] / groundLength];
  const tangent = Math.tan(OVERVIEW_FOV * Math.PI / 360);
  const dot = (a, b) => a.reduce((total, value, index) => total + value * b[index], 0);
  let distance = 0;
  for (const x of [-room.width / 2, room.width / 2]) for (const z of [0, room.depth]) {
    // The roof and near walls drop out in cutaway. Fit the rear floor and far front wall.
    for (const y of z === 0 ? [0, room.height] : [0, room.height * 0.48]) {
      const offset = [x - target[0], y - target[1], z - target[2]];
      distance = Math.max(distance, dot(offset, front) + Math.max(Math.abs(dot(offset, right)) / (tangent * aspect), Math.abs(dot(offset, up)) / tangent));
    }
  }
  distance *= aspect < 1 ? 1.12 : 1.08;
  return {
    target, distance,
    position: target.map((value, index) => value + front[index] * distance),
  };
}
