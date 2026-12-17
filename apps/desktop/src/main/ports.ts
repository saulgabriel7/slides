import type { SlideKey } from '@slidehub/protocol';

export interface KeyInjector {
  press(key: SlideKey): Promise<void>;
}

export interface PresenterCapture {
  start(onKey: (key: SlideKey) => void): Promise<void>;
  stop(): Promise<void>;
  setArmed(armed: boolean): void;
  isArmed(): boolean;
}

export interface DiscoveredHub {
  host: string;
  port: number;
  serverId: string;
}

export interface LanDiscovery {
  advertise(port: number, serverId: string): Promise<void>;
  stopAdvertising(): Promise<void>;
  discover(onFound: (hub: DiscoveredHub) => void): Promise<void>;
  stopDiscovering(): Promise<void>;
}
