import type { Platform, SlideKey } from '@slidehub/protocol';
import type { ModeRuntime } from '../core/mode-controller';
import { ReceiverController } from '../core/receiver';
import type { Settings } from '../core/settings';
import type {
  ConnectionFactory,
  KeyInjector,
  LanDiscovery,
  PermissionChecker,
  ScreenCapture,
  Timers
} from '../ports';
import type { PermissionInfo, ReceiverView } from '../../shared/types';

export interface ReceiverRuntimeDeps {
  settings: Settings;
  platform: NodeJS.Platform;
  discovery: LanDiscovery;
  injector: KeyInjector;
  permission: PermissionChecker;
  connect: ConnectionFactory;
  timers: Timers;
  screenCapture?: ScreenCapture;
  /** Identificador estável deste PC (o Servidor reconhece reconexões). */
  clientId: string;
  onView: (view: ReceiverView) => void;
}

export interface ReceiverRuntime extends ModeRuntime {
  getView(): ReceiverView;
  setManualHost(host: string): void;
  setPreviewDisplay(displayId: string): void;
  testKey(key: SlideKey, delayMs?: number): Promise<void>;
  recheckPermission(): void;
}

function toProtocolPlatform(platform: NodeJS.Platform): Platform {
  return platform === 'win32' || platform === 'darwin' ? platform : 'linux';
}

/** Modo Receptor: descoberta + conexão + injeção de tecla + permissões. */
export async function startReceiverRuntime(deps: ReceiverRuntimeDeps): Promise<ReceiverRuntime> {
  let manualHost = deps.settings.manualHost;
  let permission: PermissionInfo = deps.permission.check(true);

  const controller = new ReceiverController({
    name: deps.settings.deviceName,
    clientId: deps.clientId,
    platform: toProtocolPlatform(deps.platform),
    manualHost,
    discovery: deps.discovery,
    injector: deps.injector,
    connect: deps.connect,
    timers: deps.timers,
    screenCapture: deps.screenCapture
  });

  const getView = (): ReceiverView => ({
    ...controller.getSnapshot(),
    name: deps.settings.deviceName,
    manualHost,
    permission
  });
  let stopped = false;
  const emit = () => {
    if (!stopped) deps.onView(getView());
  };
  controller.onState(emit);

  await controller.start();
  emit();

  return {
    getView,
    setManualHost(host) {
      manualHost = host;
      controller.setManualHost(host);
      emit();
    },
    setPreviewDisplay(displayId) {
      controller.setSelectedDisplay(displayId);
    },
    async testKey(key, delayMs = 0) {
      if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
      await deps.injector.press(key);
    },
    recheckPermission() {
      permission = deps.permission.check(false);
      emit();
    },
    async stop() {
      stopped = true;
      await controller.stop();
    }
  };
}
