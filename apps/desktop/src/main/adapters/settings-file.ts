import fs from 'node:fs';
import path from 'node:path';
import type { SettingsStore } from '../ports';
import { normalizeSettings, type Settings } from '../core/settings';

/** Persistência em JSON (userData). Escrita atômica: arquivo temporário + rename. */
export class FileSettingsStore implements SettingsStore {
  constructor(
    private readonly filePath: string,
    private readonly defaultDeviceName: string
  ) {}

  async load(): Promise<Settings> {
    try {
      const text = await fs.promises.readFile(this.filePath, 'utf8');
      return normalizeSettings(JSON.parse(text) as unknown, this.defaultDeviceName);
    } catch {
      return normalizeSettings(undefined, this.defaultDeviceName);
    }
  }

  async save(settings: Settings): Promise<void> {
    await fs.promises.mkdir(path.dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.${process.pid}.tmp`;
    await fs.promises.writeFile(tmp, JSON.stringify(settings, null, 2), { mode: 0o600 });
    await fs.promises.rename(tmp, this.filePath);
  }
}
