import type { SlideCommand, SlideKey } from '@slidehub/protocol';
import { ChevronDown, ChevronRight, Minimize2 } from 'lucide-react';
import { useState } from 'react';
import type { ReceiverView } from '../../shared/types';
import { PermissionBanner } from './PermissionBanner';
import { Button } from './ui/Button';

interface ReceiverPanelProps {
  receiver: ReceiverView;
  startMinimized: boolean;
  onSetManualHost: (host: string) => void;
  onSetPreviewDisplay: (displayId: string) => void;
  onSetStartMinimized: (value: boolean) => void;
  onTestKey: (key: SlideKey) => Promise<{ ok: boolean; error: string | null }>;
  onHideToTray: () => void;
  onOpenSettings: () => void;
  onRecheckPermission: () => void;
}

function formatCommand(command: SlideCommand): string {
  if (command === 'next') return 'Próximo';
  if (command === 'prev') return 'Anterior';
  return 'Tela preta';
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('pt-BR', { hour12: false });
}

export function ReceiverPanel({
  receiver,
  startMinimized,
  onSetManualHost,
  onSetPreviewDisplay,
  onSetStartMinimized,
  onTestKey,
  onHideToTray,
  onOpenSettings,
  onRecheckPermission
}: ReceiverPanelProps) {
  const [hostInput, setHostInput] = useState(receiver.manualHost);
  const [manualOpen, setManualOpen] = useState(Boolean(receiver.manualHost));
  const [testFeedback, setTestFeedback] = useState<string | null>(null);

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
            {receiver.state === 'searching' && (
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-500 opacity-60 motion-reduce:animate-none" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-500" />
              </span>
            )}
            {receiver.state === 'connecting' && (
              <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-amber-500 motion-reduce:animate-none" />
            )}
            {receiver.state === 'online' && (
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500" />
            )}
            {receiver.state === 'incompatible' && (
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#e7000b]" />
            )}

            <div>
              <div className="flex flex-wrap items-center gap-2">
                {receiver.state === 'online' ? (
                  <span className="inline-flex items-center gap-1.5 rounded-[18px] bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Conectado
                  </span>
                ) : (
                  <p className="text-sm font-semibold tracking-[-0.025em] text-[#0a0a0a]">
                    {receiver.state === 'searching'
                      ? 'Procurando Servidor na rede local...'
                      : receiver.state === 'connecting'
                        ? 'Conectando ao Servidor...'
                        : 'Versão incompatível'}
                  </p>
                )}

                {receiver.state === 'online' && receiver.latencyMs !== null && (
                  <span className="rounded-[18px] bg-[#f5f5f5] px-2 py-0.5 font-mono text-[11px] font-medium text-[#737373] tabular-nums">
                    {receiver.latencyMs} ms
                  </span>
                )}
              </div>

              <p className="mt-1 text-xs text-[#737373] tabular-nums">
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

        {receiver.previewActive && receiver.screenPermissionMissing && (
          <p className="mt-3 rounded-[10px] border border-[#e5e5e5] bg-[#fafafa] px-3 py-2 text-xs text-[#737373]">
            <span className="font-medium text-[#171717]">Preview sem permissão:</span> o avanço de slides
            continua funcionando normalmente, mas para enviar a miniatura da tela ative{' '}
            <span className="font-medium text-[#171717]">Gravação de Tela</span> nos Ajustes do macOS.
          </p>
        )}

        {receiver.displays.length > 1 && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-[10px] bg-[#fafafa] px-3 py-2 text-xs">
            <label htmlFor="preview-display-select" className="text-[#737373]">
              Monitor do preview
            </label>
            <select
              id="preview-display-select"
              value={receiver.selectedDisplayId}
              onChange={(e) => onSetPreviewDisplay(e.target.value)}
              className="h-7 max-w-[240px] truncate rounded-[18px] bg-white px-3 text-xs font-medium text-[#0a0a0a] border border-[#e5e5e5] focus:outline-2 focus:outline-[#0a0a0a]"
            >
              {receiver.displays.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label} ({d.width}×{d.height})
                </option>
              ))}
            </select>
          </div>
        )}

        {receiver.lastCommand && (
          <div
            aria-live="polite"
            className="mt-3 flex items-center justify-between gap-2 rounded-[10px] bg-[#fafafa] px-3 py-2 text-xs"
          >
            <div className="flex items-center gap-2">
              <span
                key={receiver.lastCommand.at}
                className="h-2 w-2 shrink-0 animate-ping rounded-full bg-emerald-500 motion-reduce:animate-none"
              />
              <span className="text-[#737373]">Último comando:</span>
              <span className="font-medium text-[#0a0a0a]">
                {formatCommand(receiver.lastCommand.command)}
              </span>
            </div>
            <span className="font-mono text-[11px] text-[#737373] tabular-nums">
              {formatTime(receiver.lastCommand.at)}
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
