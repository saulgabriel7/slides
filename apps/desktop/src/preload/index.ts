import { contextBridge, ipcRenderer } from 'electron';

export interface SlideHubAppInfo {
  appId: string;
  version: string;
  protocolVersion: number;
  platform: NodeJS.Platform;
}

const slidehubApi = {
  getAppInfo: (): Promise<SlideHubAppInfo> => ipcRenderer.invoke('slidehub:get-app-info')
};

contextBridge.exposeInMainWorld('slidehub', slidehubApi);
