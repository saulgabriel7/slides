import type { Settings } from '../../shared/types';

export type { Settings };

export const DEFAULT_SETTINGS: Settings = {
  mode: null,
  remember: false,
  debounceMs: 250,
  manualHost: '',
  startMinimized: false,
  deviceName: '',
  preferredUsbId: '',
  invertPresenter: false
};

const MAX_DEBOUNCE_MS = 2000;

/** Valida/corrige o conteúdo do arquivo de configurações campo a campo. */
export function normalizeSettings(raw: unknown, fallbackDeviceName: string): Settings {
  const r: Record<string, unknown> = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};

  const remember = r.remember === true;
  const mode = remember && (r.mode === 'server' || r.mode === 'receiver') ? r.mode : null;

  let debounceMs = DEFAULT_SETTINGS.debounceMs;
  if (typeof r.debounceMs === 'number' && Number.isFinite(r.debounceMs) && r.debounceMs >= 0) {
    debounceMs = Math.min(Math.round(r.debounceMs), MAX_DEBOUNCE_MS);
  }

  const manualHost = typeof r.manualHost === 'string' ? r.manualHost.slice(0, 128) : '';
  const startMinimized = r.startMinimized === true;
  const name = typeof r.deviceName === 'string' ? r.deviceName.trim().slice(0, 64) : '';
  const preferredUsbId = typeof r.preferredUsbId === 'string' ? r.preferredUsbId.trim().slice(0, 32) : '';
  const invertPresenter = r.invertPresenter === true;

  return {
    mode,
    remember,
    debounceMs,
    manualHost,
    startMinimized,
    deviceName: name || fallbackDeviceName,
    preferredUsbId,
    invertPresenter
  };
}
