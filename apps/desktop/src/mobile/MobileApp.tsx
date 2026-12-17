import type { SlideCommand } from '@slidehub/protocol';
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
    armed: false
  });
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

  const statusText =
    snapshot.state === 'online'
      ? `Conectado · ${snapshot.receiversOnline}/${snapshot.receiversTotal} tela(s) online`
      : snapshot.state === 'unauthorized'
        ? 'Token inválido — escaneie o QR Code novamente'
        : snapshot.state === 'reconnecting'
          ? 'Reconectando ao Servidor...'
          : 'Conectando ao Servidor...';

  const statusColor =
    snapshot.state === 'online'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
      : snapshot.state === 'unauthorized'
        ? 'bg-red-500/15 text-red-300 border-red-500/30'
        : 'bg-amber-500/15 text-amber-300 border-amber-500/30';

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-between bg-zinc-950 p-4 text-zinc-100 select-none">
      <header className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold tracking-widest text-zinc-400 uppercase">SlideHub Mobile</span>
          {lastSent && <span className="text-xs text-zinc-500">Último: {lastSent}</span>}
        </div>
        <div className={`rounded-lg border px-3 py-2 text-center text-sm font-medium ${statusColor}`}>
          {statusText}
        </div>
      </header>

      <section className="my-4 flex flex-1 flex-col gap-3">
        <button
          type="button"
          disabled={!canSend}
          onClick={() => trigger('next', 'Próximo')}
          className="flex flex-1 items-center justify-center rounded-2xl bg-emerald-600 text-2xl font-bold text-white transition active:scale-[0.98] disabled:bg-zinc-800 disabled:text-zinc-500"
        >
          Próximo →
        </button>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={!canSend}
            onClick={() => trigger('prev', 'Anterior')}
            className="flex h-24 items-center justify-center rounded-2xl bg-zinc-800 text-lg font-semibold text-zinc-100 transition active:scale-[0.98] disabled:bg-zinc-900 disabled:text-zinc-600"
          >
            ← Anterior
          </button>

          <button
            type="button"
            disabled={!canSend}
            onClick={() => trigger('blackout', 'Tela Preta')}
            className="flex h-24 items-center justify-center rounded-2xl bg-zinc-800 text-lg font-semibold text-zinc-100 transition active:scale-[0.98] disabled:bg-zinc-900 disabled:text-zinc-600"
          >
            Tela Preta (B)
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
            className="relative w-full overflow-hidden rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-4 text-center text-sm font-semibold text-amber-200"
          >
            <span
              className="pointer-events-none absolute inset-y-0 left-0 bg-amber-500/30 transition-[width] duration-75"
              style={{ width: `${Math.round(holdProgress * 100)}%` }}
            />
            <span className="relative">Segure 1 s para destravar</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onLockNow}
            className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-center text-sm font-medium text-zinc-300"
          >
            Destravado (trava sozinho em 10 s) · Travar agora
          </button>
        )}
      </footer>
    </main>
  );
}
