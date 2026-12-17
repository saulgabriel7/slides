export interface SlideHubBridge {
  getAppInfo: () => Promise<{
    appId: string;
    version: string;
    protocolVersion: number;
    platform: string;
  }>;
}

declare global {
  interface Window {
    slidehub?: SlideHubBridge;
  }
}

export {};
