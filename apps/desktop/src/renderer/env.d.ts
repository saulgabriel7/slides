import type { SlideHubBridge } from '../shared/types';

declare global {
  interface Window {
    slidehub?: SlideHubBridge;
  }
}

export {};
