import { useState } from 'react';
import type { ServerView } from '../../shared/types';
import { PermissionBanner } from './PermissionBanner';

interface ServerPanelProps {
  server: ServerView;
  onSetArmed: (armed: boolean) => void;
  onSetDebounce: (ms: number) => void;
  onOpenSettings: () => void;
  onRecheckPermission: () => void;
}

export function ServerPanel({
  server,
  onSetArmed,
  onSetDebounce,
  onOpenSettings,
  onRecheckPermission
}: ServerPanelProps) {
  const [debounceInput, setDebounceInput] = useState(String(server.debounceMs));

  const qrDataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(server.qrSvg)}`;
  const onlineCount = server.receivers.filter((r) => r.state === 'online').length;

  const applyDebounce = () => {
    const parsed = Number.parseInt(debounceInput, 10);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.min(2000, Math.max(0, parsed));
      setDebounceInput(String(clamped));
      onSetDebounce(clamped);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 p-6">
      <PermissionBanner
        permission={server.permission}
        onOpenSettings={onOpenSettings}
        onRecheck={onRecheckPermission}
      />

      {server.captureError && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
          Captura do passador USB: {server.captureError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 md:col-span-2">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">Passador USB</h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                {server.armed
                  ? 'Armado: cliques do passador disparam em todas as telas.'
                  : 'Pausado: teclado livre. Teste o passador abaixo antes de armar.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSetArmed(!server.armed)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                server.armed
                  ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                  : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
              }`}
            >
              {server.armed ? 'Armado' : 'Pausado'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
              <span className="text-[11px] uppercase tracking-wider text-zinc-500">Última tecla capturada</span>
              <p className="mt-1 font-mono text-sm text-zinc-100">{server.lastKey ?? 'Nenhuma ainda'}</p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
              <label htmlFor="debounce-ms" className="text-[11px] uppercase tracking-wider text-zinc-500">
                Debounce (ms)
              </label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  id="debounce-ms"
                  type="number"
                  min={0}
                  max={2000}
                  value={debounceInput}
                  onChange={(e) => setDebounceInput(e.target.value)}
                  onBlur={applyDebounce}
                  className="w-24 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-sm text-zinc-100"
                />
                <button
                  type="button"
                  onClick={applyDebounce}
                  className="rounded-md border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
                >
                  Aplicar
                </button>
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Receptores ({onlineCount} online)
              </h3>
              <span className="text-xs text-zinc-500">
                Porta {server.port} {server.ip ? `· ${server.ip}` : '· sem IP LAN'}
              </span>
            </div>

            {server.receivers.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-zinc-800 p-4 text-center text-xs text-zinc-500">
                Aguardando Receptores na rede local...
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-zinc-800 rounded-xl border border-zinc-800 bg-zinc-950/50">
                {server.receivers.map((r) => (
                  <li key={r.id} className="flex items-center justify-between px-3 py-2.5 text-sm">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`h-2 w-2 rounded-full ${r.state === 'online' ? 'bg-emerald-400' : 'bg-zinc-600'}`}
                      />
                      <span className="font-medium text-zinc-100">{r.name}</span>
                    </div>
                    <span className="font-mono text-xs text-zinc-400">
                      {r.state === 'online' ? (r.latencyMs !== null ? `${r.latencyMs} ms` : 'medindo...') : 'offline'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 text-center">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Controle Mobile</h2>
            <p className="mt-1 text-xs text-zinc-400">Escaneie no celular na mesma rede Wi-Fi.</p>
          </div>
          <div className="rounded-xl bg-white p-2">
            <img src={qrDataUri} alt="QR Code do Controle Web Mobile" className="h-44 w-44" />
          </div>
          <p className="w-full truncate font-mono text-[11px] text-zinc-400" title={server.url}>
            {server.url}
          </p>
        </section>
      </div>
    </div>
  );
}
