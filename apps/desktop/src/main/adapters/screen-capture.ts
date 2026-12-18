import { PREVIEW_MAX_BASE64_CHARS } from '@slidehub/protocol';
import { desktopCapturer, screen, systemPreferences } from 'electron';
import type { DisplayInfo } from '../../shared/types';
import type { CapturedFrame, ScreenCapture } from '../ports';

export interface RawDisplay {
  id: number;
  bounds: { width: number; height: number };
}

export interface RawThumbnail {
  isEmpty(): boolean;
  getSize(): { width: number; height: number };
  toJPEG(quality: number): Buffer;
}

export interface RawSource {
  display_id: string;
  thumbnail: RawThumbnail;
}

export interface ElectronScreenCaptureDeps {
  platform?: NodeJS.Platform;
  now?: () => number;
  getPrimaryDisplayId?: () => number | null;
  getAllDisplays?: () => RawDisplay[];
  getScreenAccessStatus?: () => string;
  getSources?: () => Promise<RawSource[]>;
}

/** Formata monitores em rótulos claros para o operador (`Tela 1`, `Tela 2 (Externa)`). */
export function formatDisplays(rawDisplays: RawDisplay[], primaryId: number | null): DisplayInfo[] {
  return rawDisplays.map((d, index) => {
    const isPrimary = primaryId !== null ? d.id === primaryId : index === 0;
    const base = `Tela ${index + 1}`;
    return {
      id: String(d.id),
      label: !isPrimary && rawDisplays.length > 1 ? `${base} (Externa)` : base,
      isPrimary,
      width: d.bounds.width,
      height: d.bounds.height
    };
  });
}

/** Por padrão prefere o monitor externo (saída HDMI da matriz de palco) se houver mais de um. */
export function pickDefaultDisplayId(displays: DisplayInfo[]): string {
  return displays.find((d) => !d.isPrimary)?.id ?? displays[0]?.id ?? '';
}

export function createElectronScreenCapture(deps: ElectronScreenCaptureDeps = {}): ScreenCapture {
  const platform = deps.platform ?? process.platform;
  const now = deps.now ?? (() => Date.now());
  const getPrimaryDisplayId =
    deps.getPrimaryDisplayId ??
    (() => {
      try {
        return screen.getPrimaryDisplay()?.id ?? null;
      } catch {
        return null;
      }
    });
  const getAllDisplays =
    deps.getAllDisplays ??
    (() => {
      try {
        return screen.getAllDisplays();
      } catch {
        return [];
      }
    });
  const getScreenAccessStatus =
    deps.getScreenAccessStatus ??
    (() => {
      try {
        return systemPreferences.getMediaAccessStatus('screen');
      } catch {
        return 'unknown';
      }
    });
  const getSources =
    deps.getSources ??
    (async () =>
      desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width: 480, height: 270 }
      }));

  return {
    listDisplays(): DisplayInfo[] {
      return formatDisplays(getAllDisplays(), getPrimaryDisplayId());
    },

    async captureJpeg(displayId?: string): Promise<CapturedFrame | null> {
      const capturedAt = now();
      if (platform === 'darwin') {
        const status = getScreenAccessStatus();
        if (status !== 'granted') {
          return {
            jpegBase64: '',
            width: 0,
            height: 0,
            capturedAt,
            permissionMissing: true
          };
        }
      }

      const displays = formatDisplays(getAllDisplays(), getPrimaryDisplayId());
      const targetId =
        displayId && displays.some((d) => d.id === displayId)
          ? displayId
          : pickDefaultDisplayId(displays);
      const displayMeta = displays.find((d) => d.id === targetId);

      try {
        const sources = await getSources();
        if (sources.length === 0) return null;
        const chosen = (targetId ? sources.find((s) => s.display_id === targetId) : undefined) ?? sources[0];
        if (!chosen || chosen.thumbnail.isEmpty()) return null;

        let base64 = chosen.thumbnail.toJPEG(65).toString('base64');
        if (base64.length > PREVIEW_MAX_BASE64_CHARS) {
          base64 = chosen.thumbnail.toJPEG(45).toString('base64');
        }
        if (base64.length > PREVIEW_MAX_BASE64_CHARS) return null;

        const size = chosen.thumbnail.getSize();
        return {
          jpegBase64: base64,
          width: size.width,
          height: size.height,
          capturedAt,
          displayLabel: displayMeta?.label
        };
      } catch {
        return null;
      }
    }
  };
}
