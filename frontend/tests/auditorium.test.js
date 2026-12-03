import assert from 'node:assert/strict';
import test from 'node:test';
import { adaptHallGrid } from '../src/components/auditorium/hallData.js';
import { AUDITORIUM_DIMENSIONS, buildAuditoriumLayout, overviewCamera } from '../src/components/auditorium/auditoriumLayout.js';
import { CHAIR_STYLES, chairParts } from '../src/components/auditorium/chairDesign.js';
import { dragLook, screenAngles, settleLook } from '../src/components/auditorium/seatedLook.js';

const hall = { totalRows: 5, totalCols: 8 };
const seat = (id, gridRow, gridCol, slug = 'standard') => ({ id, gridRow, gridCol, rowLabel: String.fromCharCode(65 + gridRow), seatNumber: gridCol + 1, category: { slug } });
const records = [seat(9, 4, 4, 'vip'), seat(7, 0, 0), seat(8, 2, 4, 'premium'), seat(10, 4, 7, 'vip')];
const metadata = { rowOrigin: 0, columnOrigin: 0, aisles: [{ gridRow: 0, gridCol: 3 }, { gridRow: 2, gridCol: 3 }] };
const generate = (chairs = records, grid = metadata, venue = hall) => buildAuditoriumLayout(adaptHallGrid(venue, chairs, grid));

test('zero-based admin and one-based seeded grids preserve the same chairs and aisle coordinates', () => {
  const offset = (item) => ({ ...item, gridRow: item.gridRow + 1, gridCol: item.gridCol + 1 });
  const shifted = generate(records.map(offset), { rowOrigin: 1, columnOrigin: 1, aisles: metadata.aisles.map(offset) });
  assert.deepEqual(shifted, generate([...records].reverse()));
});

test('sparse layouts preserve row/column gaps, exact IDs and categories', () => {
  const layout = generate([...records, { ...seat(11, 0, 3), isAisle: true }]);
  assert.deepEqual([...layout.seatsById.keys()], [7, 8, 9, 10]);
  assert.deepEqual([...layout.seatsById.values()].map(({ category }) => category), ['standard', 'premium', 'vip', 'vip']);
  assert.equal(layout.aisles.length, 2);
  assert.deepEqual(layout.platforms.map(({ elevation }) => elevation), Array.from({ length: 5 }, (_, row) => row * AUDITORIUM_DIMENSIONS.rowRise));
  const mid = layout.seatsById.get(8);
  const front = layout.seatsById.get(7);
  assert.ok(Math.abs(mid.position[0] - front.position[0] - 4 * AUDITORIUM_DIMENSIONS.columnPitch) < 1e-9);
  assert.ok(Math.abs(mid.position[2] - front.position[2] - 2 * AUDITORIUM_DIMENSIONS.rowPitch) < 1e-9);
  assert.equal(mid.rowLabel, 'C');
  assert.equal(mid.seatNumber, 5);
});

test('front, middle, rear and side chairs have distinct eye positions and a unit direction to the screen', () => {
  const layout = generate();
  const poses = [...layout.seatsById.values()].map(({ camera, position, yaw }) => {
    assert.equal(yaw, 0);
    assert.ok(Math.abs(camera.position[1] - position[1] - AUDITORIUM_DIMENSIONS.eyeHeight) < 1e-9);
    assert.ok(Math.abs(Math.hypot(...camera.direction) - 1) < 1e-9);
    assert.deepEqual(camera.target, layout.screen.position);
    const toScreen = camera.target.map((value, axis) => value - camera.position[axis]);
    assert.ok(camera.direction.every((value, axis) => Math.abs(value - toScreen[axis] / Math.hypot(...toScreen)) < 1e-9));
    return JSON.stringify(camera);
  });
  assert.equal(new Set(poses).size, 4);
});

test('the room scales with configured rows and columns and the overview accounts for portrait framing', () => {
  const small = generate();
  const large = generate(records, metadata, { totalRows: 26, totalCols: 30 });
  assert.ok(large.room.width > small.room.width && large.room.depth > small.room.depth && large.room.height > small.room.height);
  assert.ok(overviewCamera(large.room, 0.7).distance > overviewCamera(large.room, 1.8).distance);
  assert.deepEqual([...generate([]).seatsById], []);
  assert.throws(() => generate([seat(12, 5, 0)]), /outside the hall grid/);
});

test('all chair parts fit inside their grid cells and categories increase in width and padding', () => {
  for (const style of Object.keys(CHAIR_STYLES)) {
    for (const { position: [x, , z], size: [width, height, depth], rotation } of chairParts(style)) {
      const depthExtent = (Math.abs(Math.sin(rotation)) * height + Math.abs(Math.cos(rotation)) * depth) / 2;
      assert.ok(Math.abs(x) + width / 2 < AUDITORIUM_DIMENSIONS.columnPitch / 2, `${style} chair intrudes on a neighboring column`);
      assert.ok(Math.abs(z) + depthExtent < AUDITORIUM_DIMENSIONS.rowPitch / 2, `${style} chair intrudes on an adjacent row`);
    }
  }
  const { standard, premium, vip } = CHAIR_STYLES;
  assert.ok(standard.width < premium.width && premium.width < vip.width);
  assert.ok(standard.cushion < premium.cushion && premium.cushion < vip.cushion);
});

test('one scope screen fits shallow wide halls and rear anchors can see over headrests', () => {
  const shallow = generate([records[1]], { ...metadata, aisles: [] }, { totalRows: 2, totalCols: 30 });
  assert.equal(shallow.screen.width / shallow.screen.height, 2.35);
  assert.ok(shallow.screen.position[1] + shallow.screen.height / 2 < shallow.room.height);
  const layout = generate();
  const rear = layout.seatsById.get(9).camera.position;
  const [, screenY, screenZ] = layout.screen.position;
  const precedingBackZ = rear[2] - AUDITORIUM_DIMENSIONS.rowPitch + 0.35;
  const sightlineY = rear[1] + (screenY - rear[1]) * (rear[2] - precedingBackZ) / (rear[2] - screenZ);
  const highestHeadrest = Math.max(...chairParts('vip').map(({ position, size, rotation }) =>
    position[1] + (Math.abs(Math.cos(rotation)) * size[1] + Math.abs(Math.sin(rotation)) * size[2]) / 2));
  assert.ok(sightlineY > layout.platforms[3].elevation + highestHeadrest);
  assert.ok(AUDITORIUM_DIMENSIONS.eyeHeight > highestHeadrest);
});

test('seated look can turn behind and clamps up and down before the poles', () => {
  const home = screenAngles([0, 0, -1]);
  const left = dragLook(home, -200, 0);
  const right = dragLook(home, 200, 0);
  assert.ok(left.yaw > 1 && right.yaw < -1);
  const rear = dragLook(home, 420, 0);
  assert.ok(Math.abs(rear.yaw) > 3);
  const up = dragLook(home, 0, -10000);
  const down = dragLook(home, 0, 10000);
  assert.ok(up.pitch > 1 && up.pitch < Math.PI / 2);
  assert.ok(down.pitch < -0.8 && down.pitch > -Math.PI / 2);
});

test('reset follows the short angular path and damping depends on elapsed time', () => {
  const start = { yaw: Math.PI - 0.1, pitch: 0.45 };
  const end = { yaw: -Math.PI + 0.1, pitch: -0.3 };
  const fast = settleLook(start, end, 0.04);
  const split = settleLook(settleLook(start, end, 0.02), end, 0.02);
  assert.ok(Math.abs(fast.yaw) > 3);
  assert.ok(Math.abs(fast.yaw - split.yaw) < 1e-12);
  assert.ok(Math.abs(fast.pitch - split.pitch) < 1e-12);
  assert.strictEqual(settleLook({ yaw: end.yaw - 0.00001, pitch: end.pitch }, end, 0.02), end);
});
