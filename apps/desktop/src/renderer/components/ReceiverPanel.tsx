import type { SlideKey } from '@slidehub/protocol';
import { ChevronDown, ChevronRight, Minimize2 } from 'lucide-react';
import { useState } from 'react';
import type { ReceiverView } from '../../shared/types';
import { PermissionBanner } from './PermissionBanner';
import { Button } from './ui/Button';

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

const STATE_META: Record<ReceiverView['state'], { text: string; dot: string }> = {
  searching: { text: 'Procurando Servidor na rede local...', dot: 'bg-[#a3a3a3]' },
  connecting: { text: 'Conectando ao Servidor...', dot: 'bg-[#a3a3a3]' },
  online: { text: 'Conectado ao Servidor', dot: 'bg-emerald-500' },
  incompatible: { text: 'Versão incompatível', dot: 'bg-[#e7000b]' }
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
  const [manualOpen, setManualOpen] = useState(Boolean(receiver.manualHost));
  const [testFeedback, setTestFeedback] = useState<string | null>(null);

  const meta = STATE_META[receiver.state];

  const handleTest = async (key: SlideKey) => {
    setTestFeedback('Enviando...');
    const res = await onTestKey(key);
    setTestFeedback(res.ok ? `Tecla ${key} enviada.` : (res.error ?? 'Falha ao enviar tecla.'));
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-5 py-5">
      <PermissionBanner
        permission={receiver.permission}
        onOpenSettings={onOpenSettings}
        onRecheck={onRecheckPermission}
      />

      <section className="card-blueprint">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.dot}`} />
            <div>
              <p className="text-sm font-semibold tracking-[-0.025em] text-[#0a0a0a]">{meta.text}</p>
              <p className="mt-0.5 text-xs text-[#737373] tabular-nums">
                Tela: <span className="font-medium text-[#171717]">{receiver.name}</span>
                {receiver.server ? ` · ${receiver.server}` : ''}
              </p>
            </div>
          </div>

          <Button variant="outline" size="sm" onClick={onHideToTray}>
            <Minimize2 className="h-3.5 w-3.5 text-[#737373]" />
            Minimizar na bandeja
          </Button>
        </div>

        {receiver.detail && (
          <p className="mt-3 rounded-[10px] border border-[#e7000b]/20 bg-[#fafafa] px-3 py-2 text-xs font-medium text-[#e7000b]">
            {receiver.detail}
          </p>
        )}

        {receiver.lastCommand && (
          <div className="mt-3 flex items-center gap-2 border-t border-[#e5e5e5] pt-3 text-xs text-[#737373]">
            <span>Último comando recebido:</span>
            <span className="rounded-[18px] bg-[#f5f5f5] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#171717]">
              {receiver.lastCommand.command}
            </span>
          </div>
        )}
      </section>

      <section className="card-blueprint">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold tracking-[-0.025em] text-[#0a0a0a]">
              Testar teclas neste computador
            </h2>
            <p className="mt-0.5 text-xs text-[#737373]">
              Apenas Left, Right e B podem ser disparadas pelo Receptor.
            </p>
          </div>
          {testFeedback && <span className="text-xs text-[#737373]">{testFeedback}</span>}
        </div>

        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          {(['Left', 'Right', 'B'] as const).map((key) => (
            <Button key={key} variant="secondary" size="sm" onClick={() => void handleTest(key)}>
              Testar {key}
            </Button>
          ))}
        </div>
      </section>

      <section className="card-blueprint">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#171717]">
            <input
              type="checkbox"
              checked={startMinimized}
              onChange={(e) => onSetStartMinimized(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#e5e5e5] accent-[#0a0a0a]"
            />
            Iniciar minimizado na bandeja do sistema
          </label>

          <button
            type="button"
            onClick={() => setManualOpen((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#737373] hover:text-[#0a0a0a]"
          >
            {manualOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            IP manual (fallback)
          </button>
        </div>

        {manualOpen && (
          <div className="mt-3.5 border-t border-[#e5e5e5] pt-3.5">
            <label htmlFor="manual-host" className="text-xs text-[#737373]">
              Deixe vazio para descoberta automática. Preencha só se a rede bloquear broadcast UDP.
            </label>
            <div className="mt-2 flex items-center gap-2">
              <input
                id="manual-host"
                type="text"
                placeholder="ex.: 192.168.1.20"
                value={hostInput}
                onChange={(e) => setHostInput(e.target.value)}
                className="h-9 flex-1 rounded-[18px] bg-[#f5f5f5] px-3.5 font-mono text-xs text-[#0a0a0a] placeholder:text-[#737373] focus:outline-2 focus:outline-[#0a0a0a]"
              />
              <Button variant="primary" size="md" onClick={() => onSetManualHost(hostInput)}>
                Salvar
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
