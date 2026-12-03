import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

export function makeTexture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'));
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function noise(x, y) {
  const value = Math.imul(x + 73, 374761393) + Math.imul(y + 31, 668265263);
  return ((Math.imul(value ^ (value >>> 13), 1274126177) >>> 24) & 255) / 255;
}

export function upholsteryTexture(leather) {
  return makeTexture(128, 128, (ctx) => {
    const pixels = ctx.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const i = (y * 128 + x) * 4;
      const grain = leather ? 229 + noise(x, y) * 25 : 212 + noise(x, y) * 23 + ((x + y * 2) % 3) * 8;
      pixels.data.set([grain, grain, grain, 255], i);
    }
    ctx.putImageData(pixels, 0, 0);
  });
}

export function carpetTexture() {
  const texture = makeTexture(128, 128, (ctx) => {
    const pixels = ctx.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const grain = noise(x, y);
      const thread = (x + 2 * y) % 8 < 2 ? 9 : 0;
      pixels.data.set([54 + thread + grain * 24, 39 + grain * 14, 46 + grain * 18, 255], (y * 128 + x) * 4);
    }
    ctx.putImageData(pixels, 0, 0);
  });
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}
