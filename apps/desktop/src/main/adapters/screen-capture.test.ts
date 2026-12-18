import { describe, expect, it } from 'vitest';
import {
  createElectronScreenCapture,
  formatDisplays,
  pickDefaultDisplayId
} from './screen-capture';

describe('screen-capture helpers', () => {
  it('formata monitores como Tela 1 e Tela 2 (Externa), preferindo o externo por padrão', () => {
    const displays = formatDisplays(
      [
        { id: 10, bounds: { width: 1440, height: 900 } },
        { id: 20, bounds: { width: 1920, height: 1080 } }
      ],
      10
    );
    expect(displays).toEqual([
      { id: '10', label: 'Tela 1', isPrimary: true, width: 1440, height: 900 },
      { id: '20', label: 'Tela 2 (Externa)', isPrimary: false, width: 1920, height: 1080 }
    ]);
    expect(pickDefaultDisplayId(displays)).toBe('20');
  });

  it('no macOS só checa getMediaAccessStatus durante captureJpeg (nunca em listDisplays) e retorna permissionMissing quando negado', async () => {
    let mediaChecks = 0;
    let capturerCalls = 0;
    const capture = createElectronScreenCapture({
      platform: 'darwin',
      now: () => 5555,
      getPrimaryDisplayId: () => 1,
      getAllDisplays: () => [{ id: 1, bounds: { width: 1920, height: 1080 } }],
      getScreenAccessStatus: () => {
        mediaChecks++;
        return 'denied';
      },
      getSources: async () => {
        capturerCalls++;
        return [];
      }
    });

    expect(capture.listDisplays()).toHaveLength(1);
    expect(mediaChecks).toBe(0);

    const frame = await capture.captureJpeg('1');
    expect(mediaChecks).toBe(1);
    expect(capturerCalls).toBe(0);
    expect(frame).toEqual({
      jpegBase64: '',
      width: 0,
      height: 0,
      capturedAt: 5555,
      permissionMissing: true
    });
  });

  it('captura JPEG 65% em base64 do monitor selecionado', async () => {
    const capture = createElectronScreenCapture({
      platform: 'win32',
      now: () => 7777,
      getPrimaryDisplayId: () => 1,
      getAllDisplays: () => [
        { id: 1, bounds: { width: 1366, height: 768 } },
        { id: 2, bounds: { width: 1920, height: 1080 } }
      ],
      getScreenAccessStatus: () => 'granted',
      getSources: async () => [
        {
          display_id: '1',
          thumbnail: {
            isEmpty: () => false,
            getSize: () => ({ width: 480, height: 270 }),
            toJPEG: (q: number) => Buffer.from(`jpeg-1-q${q}`)
          }
        },
        {
          display_id: '2',
          thumbnail: {
            isEmpty: () => false,
            getSize: () => ({ width: 480, height: 270 }),
            toJPEG: (q: number) => Buffer.from(`jpeg-2-q${q}`)
          }
        }
      ]
    });

    const frame = await capture.captureJpeg('2');
    expect(frame).toEqual({
      jpegBase64: Buffer.from('jpeg-2-q65').toString('base64'),
      width: 480,
      height: 270,
      capturedAt: 7777,
      displayLabel: 'Tela 2 (Externa)'
    });
  });
});
