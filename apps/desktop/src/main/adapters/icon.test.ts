import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { buildTrayIconPng } from './icon';

describe('buildTrayIconPng', () => {
  it('gera um PNG válido (assinatura, IHDR e IEND) no tamanho pedido', () => {
    const png = buildTrayIconPng(32, [0, 0, 0]);
    expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    expect(png.readUInt32BE(16)).toBe(32);
    expect(png.readUInt32BE(20)).toBe(32);
    expect(png.subarray(png.length - 8, png.length - 4).toString('ascii')).toBe('IEND');
  });

  it('IDAT descomprime para (1 + 4*size) * size bytes (RGBA + filtro por linha)', () => {
    const size = 16;
    const png = buildTrayIconPng(size, [255, 255, 255]);
    const idatStart = png.indexOf('IDAT') + 4;
    const idatLen = png.readUInt32BE(png.indexOf('IDAT') - 4);
    const raw = zlib.inflateSync(png.subarray(idatStart, idatStart + idatLen));
    expect(raw.length).toBe((1 + 4 * size) * size);
  });

  it('centro opaco e cantos transparentes', () => {
    const size = 16;
    const png = buildTrayIconPng(size, [10, 20, 30]);
    const idatLen = png.readUInt32BE(png.indexOf('IDAT') - 4);
    const raw = zlib.inflateSync(png.subarray(png.indexOf('IDAT') + 4, png.indexOf('IDAT') + 4 + idatLen));
    const px = (x: number, y: number) => raw.subarray(y * (1 + 4 * size) + 1 + x * 4, y * (1 + 4 * size) + 1 + x * 4 + 4);
    expect(px(8, 8)[3]).toBe(255);
    expect(px(0, 0)[3]).toBe(0);
  });
});
