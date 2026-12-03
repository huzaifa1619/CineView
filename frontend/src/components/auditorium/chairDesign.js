export const CHAIR_STYLES = {
  standard: { label: 'Standard', color: '#8e939a', upholstery: '#3e414a', trim: '#292b33', thread: '#4d5058', width: 0.62, backHeight: 0.56, headHeight: 0.18, tilt: 0.08, cushion: 0.15, arm: 0.083, material: 'fabric' },
  premium: { label: 'Premium', color: '#ad6467', upholstery: '#542530', trim: '#352027', thread: '#693742', width: 0.71, backHeight: 0.59, headHeight: 0.22, tilt: 0.13, cushion: 0.20, arm: 0.108, material: 'leather' },
  vip: { label: 'VIP', color: '#9583b2', upholstery: '#33273f', trim: '#251e2a', thread: '#493a53', width: 0.79, backHeight: 0.60, headHeight: 0.26, tilt: 0.19, cushion: 0.23, arm: 0.13, material: 'leather' },
};

// Dimensions include the widest trim. Chair dimensions may be scaled to narrower cells.
export const CHAIR_DEPTH = 1.02;

export function chairParts(category) {
  const style = CHAIR_STYLES[category] ?? CHAIR_STYLES.standard;
  const { width, backHeight, headHeight, tilt, cushion, arm, upholstery, trim, thread, material } = style;
  const innerWidth = width - 2 * arm + 0.018;
  const armX = (width - arm) / 2;
  const armPadding = category === 'vip' ? 0.134 : 0.105;
  const armTop = 0.61 + armPadding / 2;
  const backY = 0.44 + backHeight / 2;
  const topY = backY + backHeight / 2 + headHeight * 0.18;
  const seamY = backHeight * 0.18;
  const backSeam = [0, backY + 0.018 + seamY * Math.cos(tilt) + 0.126 * Math.sin(tilt),
    0.186 + seamY * Math.sin(tilt) - 0.126 * Math.cos(tilt)];
  const part = (shape, surface, color, position, size, rotation = 0) => ({ shape, surface, color, position, size, rotation });
  return [
    part('box', 'frame', '#202024', [0, 0.065, 0.07], [width * 0.73, 0.13, 0.65]),
    part('soft', 'frame', trim, [0, 0.24, 0.05], [width * 0.84, 0.26, 0.73]),
    part('soft', material, upholstery, [0, 0.385 + cushion / 4, -0.07], [innerWidth, cushion, 0.72]),
    part('soft', 'frame', trim, [0, backY, 0.285], [innerWidth + 0.025, backHeight, 0.22], tilt),
    part('soft', material, upholstery, [0, backY + 0.018, 0.186], [innerWidth, backHeight * 0.96, 0.25], tilt),
    part('soft', material, upholstery, [0, topY, 0.245 + tilt / 2], [innerWidth * 0.91, headHeight, 0.23], tilt),
    part('box', 'seam', thread, backSeam, [innerWidth * 0.62, 0.004, 0.005], tilt),
    part('box', 'seam', thread, [0, 0.385 + cushion * 0.74, -0.347], [innerWidth * 0.68, 0.004, 0.006]),
    ...(category === 'vip' ? [part('soft', material, trim, [0, 0.278, -0.33], [innerWidth, 0.21, 0.23], -0.12)] : []),
    ...[-1, 1].flatMap((side) => [
      part('soft', 'frame', trim, [side * armX, 0.43, 0.02], [arm * 0.95, 0.33, 0.52]),
      part('soft', material, upholstery, [side * armX, 0.61, -0.06], [arm, armPadding, 0.71]),
      part('cup', 'cup', '#25232a', [side * armX, armTop, -0.31], [arm * 0.92, 0.022, arm * 0.92]),
    ]),
  ];
}
