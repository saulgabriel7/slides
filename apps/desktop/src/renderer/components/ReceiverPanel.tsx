import type { SlideKey } from '@slidehub/protocol';
import { useState } from 'react';
import type { ReceiverView } from '../../shared/types';
import { PermissionBanner } from './PermissionBanner';

interface ReceiverPanelProps {
  receiver: ReceiverView;
  startMinimized: boolean;
  onSetManualHost: (host: string) => void;
  onSetStartMinimized: (value: boolean) => void;
  onTestKey: (key: SlideKey) => Promise<{ ok: boolean; error: string | null }>;
  onHideToTray: () => void;
  onOpenSettings: () => void;
  onRecheckPermission: () => void;
}

const STATE_LABEL: Record<ReceiverView['state'], { text: string; tone: string }> = {
  searching: { text: 'Procurando Servidor na rede local...', tone: 'text-amber-300' },
  connecting: { text: 'Conectando ao Servidor...', tone: 'text-sky-300' },
  online: { text: 'Conectado ao Servidor', tone: 'text-emerald-300' },
  incompatible: { text: 'Versão incompatível', tone: 'text-red-300' }
};

export function ReceiverPanel({
  receiver,
  startMinimized,
  onSetManualHost,
  onSetStartMinimized,
  onTestKey,
  onHideToTray,
  onOpenSettings,
  onRecheckPermission
}: ReceiverPanelProps) {
  const [hostInput, setHostInput] = useState(receiver.manualHost);
  const [testFeedback, setTestFeedback] = useState<string | null>(null);

  const badge = STATE_LABEL[receiver.state];

  const handleTest = async (key: SlideKey) => {
    setTestFeedback('Enviando...');
    const res = await onTestKey(key);
    setTestFeedback(res.ok ? `Tecla ${key} enviada.` : (res.error ?? 'Falha ao enviar tecla.'));
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 p-6">
      <PermissionBanner
        permission={receiver.permission}
        onOpenSettings={onOpenSettings}
        onRecheck={onRecheckPermission}
      />

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className={`text-base font-semibold ${badge.tone}`}>{badge.text}</p>
            <p className="mt-1 text-xs text-zinc-400">
              Tela: <span className="text-zinc-200">{receiver.name}</span>
              {receiver.server ? ` · Servidor: ${receiver.server}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onHideToTray}
            className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
          >
            Minimizar na bandeja
          </button>
        </div>

        {receiver.detail && (
          <p className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
            {receiver.detail}
          </p>
        )}

        {receiver.lastCommand && (
          <p className="mt-3 text-xs text-zinc-400">
            Último comando recebido: <span className="font-mono text-zinc-200">{receiver.lastCommand.command}</span>
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
        <h2 className="text-sm font-semibold text-zinc-100">Testar injeção de tecla</h2>
        <p className="mt-0.5 text-xs text-zinc-400">Apenas Right, Left e B são permitidas neste Receptor.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {(['Left', 'Right', 'B'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => void handleTest(key)}
              className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
            >
              Testar {key}
            </button>
          ))}
          {testFeedback && <span className="text-xs text-zinc-400">{testFeedback}</span>}
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
        <label htmlFor="manual-host" className="text-sm font-semibold text-zinc-100">
          IP manual do Servidor (apenas fallback)
        </label>
        <p className="mt-0.5 text-xs text-zinc-400">
          Deixe vazio para usar descoberta automática. Preencha só se a rede bloquear broadcast UDP.
        </p>
        <div className="mt-3 flex gap-2">
          <input
            id="manual-host"
            type="text"
            placeholder="ex.: 192.168.1.20"
            value={hostInput}
            onChange={(e) => setHostInput(e.target.value)}
            className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
          />
          <button
            type="button"
            onClick={() => onSetManualHost(hostInput)}
            className="rounded-lg bg-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-100 hover:bg-zinc-700"
          >
            Salvar
          </button>
        </div>

        <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
          <input
            type="checkbox"
            checked={startMinimized}
            onChange={(e) => onSetStartMinimized(e.target.checked)}
            className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-sky-500"
          />
          Iniciar minimizado na bandeja do sistema
        </label>
      </section>
    </div>
  );
}
