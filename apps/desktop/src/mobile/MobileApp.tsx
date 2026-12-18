import type { SlideCommand } from '@slidehub/protocol';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Unlock } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MobileClient, createBrowserSocket, type MobileSnapshot } from './client';
import { createLock } from './lock';

const HOLD_MS = 1000;
const AUTO_LOCK_MS = 10_000;

function readToken(): string {
  return new URLSearchParams(window.location.search).get('t') ?? '';
}

function wsUrlFromLocation(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

function randomClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `mob-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `mob-${Math.random().toString(36).slice(2, 10)}`;
}

export function MobileApp() {
  const token = useMemo(() => readToken(), []);
  const lockRef = useRef(createLock({ holdMs: HOLD_MS, autoLockMs: AUTO_LOCK_MS }));
  const clientRef = useRef<MobileClient | null>(null);

  const [snapshot, setSnapshot] = useState<MobileSnapshot>({
    state: 'connecting',
    receiversOnline: 0,
    receiversTotal: 0,
    receivers: [],
    armed: false,
    previewEnabled: false,
    previews: {}
  });
  const [selectedReceiverId, setSelectedReceiverId] = useState<string>('');
  const [locked, setLocked] = useState(true);
  const [holdProgress, setHoldProgress] = useState(0);
  const [lastSent, setLastSent] = useState<string | null>(null);

  useEffect(() => {
    const client = new MobileClient({
      url: wsUrlFromLocation(),
      token,
      clientId: randomClientId(),
      name: 'Controle Mobile',
      timers: {
        setTimeout: (fn, ms) => window.setTimeout(fn, ms),
        clearTimeout: (h) => window.clearTimeout(h as number)
      },
      now: () => Date.now(),
      createSocket: createBrowserSocket
    });
    clientRef.current = client;
    client.onChange(setSnapshot);
    client.connect();
    return () => {
      client.disconnect();
      clientRef.current = null;
    };
  }, [token]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const now = Date.now();
      setLocked(lockRef.current.isLocked(now));
      setHoldProgress(lockRef.current.holdProgress(now));
    }, 50);
    return () => window.clearInterval(interval);
  }, []);

  const onHoldStart = () => {
    lockRef.current.holdStart(Date.now());
  };

  const onHoldEnd = () => {
    const now = Date.now();
    lockRef.current.holdEnd(now);
    setLocked(lockRef.current.isLocked(now));
    setHoldProgress(0);
  };

  const onLockNow = () => {
    lockRef.current.lockNow();
    setLocked(true);
    setHoldProgress(0);
  };

  const trigger = (command: SlideCommand, label: string) => {
    const now = Date.now();
    if (lockRef.current.isLocked(now)) {
      setLocked(true);
      return;
    }
    lockRef.current.activity(now);
    if (clientRef.current?.send(command)) {
      setLastSent(label);
    }
  };

  const canSend = snapshot.state === 'online' && !locked;

  const togglePreview = () => {
    clientRef.current?.setPreviewEnabled(!snapshot.previewEnabled);
  };

  const activeReceiver =
    snapshot.receivers.find((r) => r.id === selectedReceiverId) ??
    snapshot.receivers.find((r) => r.state === 'online') ??
    snapshot.receivers[0] ??
    null;
  const activePreview = activeReceiver ? snapshot.previews[activeReceiver.id] : undefined;

  const statusText =
    snapshot.state === 'online'
      ? `${snapshot.receiversOnline}/${Math.max(3, snapshot.receiversTotal)} telas conectadas`
      : snapshot.state === 'unauthorized'
        ? 'Token inválido — escaneie o QR Code novamente'
        : snapshot.state === 'reconnecting'
          ? 'Reconectando ao Servidor...'
          : 'Conectando ao Servidor...';

  const statusDot =
    snapshot.state === 'online'
      ? 'bg-emerald-500'
      : snapshot.state === 'unauthorized'
        ? 'bg-[#e7000b]'
        : 'bg-[#737373]';

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-between bg-[#0a0a0a] p-4 text-[#fafafa] select-none">
      <header className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <img src="./favicon.svg" alt="SlideHub" className="h-5 w-5 rounded-[5px]" />
            <span className="text-sm font-semibold tracking-[-0.025em] text-[#fafafa]">SlideHub</span>
          </div>
          <div className="flex items-center gap-2">
            {lastSent && (
              <span aria-live="polite" className="text-xs text-[#a3a3a3]">
                Último: {lastSent}
              </span>
            )}
            <button
              type="button"
              aria-pressed={snapshot.previewEnabled}
              onClick={togglePreview}
              className={`inline-flex touch-manipulation items-center gap-1.5 rounded-[18px] border px-2.5 py-1 text-xs font-medium transition ${
                snapshot.previewEnabled
                  ? 'border-white bg-white text-[#0a0a0a]'
                  : 'border-[#262626] bg-[#171717] text-[#e5e5e5]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Preview</span>
            </button>
          </div>
        </div>

        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-center gap-2 rounded-[18px] border border-[#262626] bg-[#171717] px-3.5 py-2 text-xs font-medium text-[#e5e5e5] tabular-nums"
        >
          <span className={`h-2 w-2 shrink-0 rounded-full ${statusDot}`} />
          <span>{statusText}</span>
        </div>

        {snapshot.previewEnabled && (
          <div className="space-y-2">
            {snapshot.receivers.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {snapshot.receivers.map((r) => {
                  const selected = activeReceiver?.id === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedReceiverId(r.id)}
                      className={`inline-flex shrink-0 touch-manipulation items-center gap-1.5 rounded-[18px] border px-2.5 py-1 text-[11px] font-medium ${
                        selected
                          ? 'border-white bg-white text-[#0a0a0a]'
                          : 'border-[#262626] bg-[#171717] text-[#a3a3a3]'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          r.state === 'online' ? 'bg-emerald-500' : 'bg-[#e7000b]'
                        }`}
                      />
                      <span className="max-w-[96px] truncate">{r.name}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mx-auto flex aspect-video max-h-36 w-full items-center justify-center overflow-hidden rounded-[18px] border border-[#262626] bg-[#171717]">
              {activeReceiver?.state === 'online' &&
              activePreview &&
              activePreview.jpegBase64 &&
              !activePreview.permissionMissing ? (
                <img
                  src={`data:image/jpeg;base64,${activePreview.jpegBase64}`}
                  alt={`Preview de ${activeReceiver.name}`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="px-3 text-center text-xs text-[#a3a3a3]">
                  {!activeReceiver
                    ? 'Nenhuma tela conectada'
                    : activeReceiver.state !== 'online'
                      ? `${activeReceiver.name} offline`
                      : activePreview?.permissionMissing
                        ? 'Ative Gravação de Tela no Mac Receptor'
                        : 'Aguardando preview...'}
                </span>
              )}
            </div>
          </div>
        )}
      </header>

      <section className="my-4 flex flex-1 flex-col gap-3">
        <button
          type="button"
          disabled={!canSend}
          onClick={() => trigger('next', 'Próximo')}
          className="flex flex-1 touch-manipulation items-center justify-center gap-3 rounded-[24px] bg-white text-2xl font-semibold tracking-[-0.025em] text-[#0a0a0a] transition active:scale-[0.985] disabled:bg-[#171717] disabled:text-[#525252]"
        >
          <span>Próximo</span>
          <ArrowRight className="h-6 w-6" />
        </button>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={!canSend}
            onClick={() => trigger('prev', 'Anterior')}
            className="flex h-24 touch-manipulation items-center justify-center gap-2 rounded-[24px] border border-[#262626] bg-[#171717] text-base font-medium text-[#fafafa] transition active:scale-[0.985] disabled:border-[#1f1f1f] disabled:text-[#525252]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Anterior</span>
          </button>

          <button
            type="button"
            disabled={!canSend}
            onClick={() => trigger('blackout', 'Tela Preta')}
            className="flex h-24 touch-manipulation items-center justify-center gap-2 rounded-[24px] border border-[#262626] bg-[#171717] text-base font-medium text-[#fafafa] transition active:scale-[0.985] disabled:border-[#1f1f1f] disabled:text-[#525252]"
          >
            <EyeOff className="h-4 w-4" />
            <span>Tela preta</span>
          </button>
        </div>
      </section>

      <footer className="pb-2">
        {locked ? (
          <button
            type="button"
            onPointerDown={onHoldStart}
            onPointerUp={onHoldEnd}
            onPointerLeave={onHoldEnd}
            onPointerCancel={onHoldEnd}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
                e.preventDefault();
                onHoldStart();
              }
            }}
            onKeyUp={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onHoldEnd();
              }
            }}
            onBlur={onHoldEnd}
            className="relative flex w-full touch-manipulation items-center justify-center gap-2 overflow-hidden rounded-[18px] border border-[#262626] bg-[#171717] px-4 py-3.5 text-sm font-medium text-[#e5e5e5]"
          >
            <span
              className="pointer-events-none absolute inset-y-0 left-0 bg-white/15 transition-[width] duration-75"
              style={{ width: `${Math.round(holdProgress * 100)}%` }}
            />
            <Lock className="relative h-4 w-4 text-[#a3a3a3]" />
            <span className="relative">Segure 1 s para destravar</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onLockNow}
            className="flex w-full touch-manipulation items-center justify-center gap-2 rounded-[18px] border border-[#262626] bg-transparent px-4 py-3 text-xs font-medium text-[#a3a3a3] hover:bg-[#171717]"
          >
            <Unlock className="h-3.5 w-3.5" />
            <span>Destravado (trava em 10 s) · Travar agora</span>
          </button>
        )}
      </footer>
    </main>
  );
}
