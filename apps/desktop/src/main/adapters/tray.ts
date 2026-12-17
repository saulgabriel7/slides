import fs from 'node:fs';
import { Menu, Tray, nativeImage } from 'electron';
import { buildTrayIconPng } from './icon';

export interface TrayActions {
  showWindow: () => void;
  switchMode: () => void;
  quit: () => void;
  /** Caminho opcional para `tray-icon.png` (36×36, template monocromático do SlideHub). */
  iconPath?: string;
}

/** Bandeja do sistema discreta (especialmente útil no Modo Receptor em palco). */
export class TrayController {
  private tray: Tray | null = null;
  private statusLabel = 'SlideHub';

  constructor(private readonly actions: TrayActions) {}

  ensure(): void {
    if (this.tray) return;
    const image = this.loadIcon();
    if (process.platform === 'darwin') image.setTemplateImage(true);

    const tray = new Tray(image);
    tray.setToolTip('SlideHub');
    tray.on('click', () => this.actions.showWindow());
    this.tray = tray;
    this.rebuildMenu();
  }

  setStatus(label: string): void {
    this.statusLabel = label;
    this.tray?.setToolTip(`SlideHub — ${label}`);
    this.rebuildMenu();
  }

  destroy(): void {
    this.tray?.destroy();
    this.tray = null;
  }

  private loadIcon() {
    if (this.actions.iconPath && fs.existsSync(this.actions.iconPath)) {
      const loaded = nativeImage.createFromPath(this.actions.iconPath);
      if (!loaded.isEmpty()) {
        return process.platform === 'darwin' ? loaded.resize({ width: 18, height: 18 }) : loaded;
      }
    }
    const png = buildTrayIconPng(process.platform === 'darwin' ? 18 : 32, [24, 24, 27]);
    return nativeImage.createFromBuffer(png);
  }

  private rebuildMenu(): void {
    if (!this.tray) return;
    const menu = Menu.buildFromTemplate([
      { label: this.statusLabel, enabled: false },
      { type: 'separator' },
      { label: 'Abrir SlideHub', click: () => this.actions.showWindow() },
      { label: 'Trocar de modo', click: () => this.actions.switchMode() },
      { type: 'separator' },
      { label: 'Sair', click: () => this.actions.quit() }
    ]);
    this.tray.setContextMenu(menu);
  }
}
