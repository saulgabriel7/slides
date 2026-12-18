import type { AppMode } from '@slidehub/protocol';
import { useEffect, useState } from 'react';
import type { AppView } from '../shared/types';
import { Header } from './components/Header';
import { ModePicker } from './components/ModePicker';
import { ReceiverPanel } from './components/ReceiverPanel';
import { ServerPanel } from './components/ServerPanel';

export function App() {
  const [view, setView] = useState<AppView | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const bridge = window.slidehub;
    if (!bridge) return;
    let active = true;
    void bridge.getState().then((initial) => {
      if (active) setView(initial);
    });
    const unsubscribe = bridge.onState((next) => {
      if (active) setView(next);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  if (!window.slidehub) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f5f5f5] p-6 text-sm text-[#737373]">
        Abra o SlideHub pelo aplicativo desktop Electron.
      </main>
    );
  }

  if (!view) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f5f5f5] p-6 text-sm text-[#737373]">
        Carregando SlideHub...
      </main>
    );
  }

  const bridge = window.slidehub;

  const handleChoose = async (mode: AppMode, remember: boolean) => {
    setBusy(true);
    try {
      const next = await bridge.chooseMode(mode, remember);
      setView(next);
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchMode = async () => {
    setBusy(true);
    try {
      const next = await bridge.switchMode();
      setView(next);
    } finally {
      setBusy(false);
    }
  };

  const onlineReceivers = view.server
    ? view.server.receivers.filter((r) => r.state === 'online').length
    : 0;

  return (
    <main className="flex min-h-screen flex-col bg-[#f5f5f5] text-[#0a0a0a]">
      <Header
        mode={view.mode}
        serverState={view.server?.serverState ?? null}
        onlineReceivers={onlineReceivers}
        totalReceivers={view.server?.receivers.length ?? 0}
        onSwitchMode={() => void handleSwitchMode()}
      />

      {view.mode === null && (
        <ModePicker
          defaultRemember={view.settings.remember}
          error={view.error}
          busy={busy}
          onChoose={(mode, remember) => void handleChoose(mode, remember)}
        />
      )}

      {view.mode === 'server' && view.server && (
        <ServerPanel
          server={view.server}
          onSetArmed={(armed) => void bridge.setArmed(armed)}
          onSetTesting={(testing) => void bridge.setTesting(testing)}
          onSetDebounce={(ms) => void bridge.setDebounce(ms)}
          onSetInvertPresenter={(invert) => void bridge.setInvertPresenter(invert)}
          onSetPreviewEnabled={(enabled) => void bridge.setPreviewEnabled(enabled)}
          onSendCommand={(command) => void bridge.sendCommand(command)}
          onRefreshUsb={() => void bridge.refreshUsbDevices()}
          onSetPreferredUsb={(deviceId) => void bridge.setPreferredUsb(deviceId)}
          onOpenSettings={() => void bridge.openPermissionSettings()}
          onRecheckPermission={() => void bridge.recheckPermission()}
        />
      )}

      {view.mode === 'receiver' && view.receiver && (
        <ReceiverPanel
          receiver={view.receiver}
          startMinimized={view.settings.startMinimized}
          onSetManualHost={(host) => void bridge.setManualHost(host)}
          onSetPreviewDisplay={(displayId) => void bridge.setPreviewDisplay(displayId)}
          onSetStartMinimized={(value) => void bridge.setStartMinimized(value)}
          onTestKey={(key) => bridge.testKey(key)}
          onHideToTray={() => void bridge.hideToTray()}
          onOpenSettings={() => void bridge.openPermissionSettings()}
          onRecheckPermission={() => void bridge.recheckPermission()}
        />
      )}
    </main>
  );
}
