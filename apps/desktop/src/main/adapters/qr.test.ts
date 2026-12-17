import { describe, expect, it } from 'vitest';
import { renderQrSvg } from './qr';

describe('renderQrSvg (E3)', () => {
  it('gera SVG offline válido', async () => {
    const svg = await renderQrSvg('http://192.168.1.20:47800/mobile.html?t=abc');
    expect(svg.startsWith('<?xml') || svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');
    expect(svg).toContain('<path');
  });

  it('URLs diferentes geram QR diferentes e o resultado é determinístico', async () => {
    const a1 = await renderQrSvg('http://10.0.0.1:47800/?t=aaa');
    const a2 = await renderQrSvg('http://10.0.0.1:47800/?t=aaa');
    const b = await renderQrSvg('http://10.0.0.1:47800/?t=bbb');
    expect(a1).toBe(a2);
    expect(a1).not.toBe(b);
  });

  it('não referencia recursos externos (100% offline)', async () => {
    const svg = await renderQrSvg('http://10.0.0.1:47800/?t=aaa');
    expect(svg).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
    expect(svg).not.toContain('<image');
  });
});
