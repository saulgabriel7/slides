import type { Platform, SlideCommand } from '@slidehub/protocol';
import { ArrowLeft, ArrowRight, Check, Copy, EyeOff, Usb } from 'lucide-react';
import { useState } from 'react';
import type { ServerView } from '../../shared/types';
import { PermissionBanner } from './PermissionBanner';
import { Button } from './ui/Button';
import { Switch } from './ui/Switch';

interface ServerPanelProps {
  server: ServerView;
  onSetArmed: (armed: boolean) => void;
  onSetDebounce: (ms: number) => void;
  onSendCommand: (command: SlideCommand) => void;
  onOpenSettings: () => void;
  onRecheckPermission: () => void;
}

function formatPlatform(platform?: Platform): string | null {
  if (platform === 'darwin') return 'macOS';
  if (platform === 'win32') return 'Windows';
  if (platform === 'linux') return 'Linux';
  return null;
}

export function ServerPanel({
  server,
  onSetArmed,
  onSetDebounce,
  onSendCommand,
  onOpenSettings,
  onRecheckPermission
}: ServerPanelProps) {
  const [debounceInput, setDebounceInput] = useState(String(server.debounceMs));
  const [copied, setCopied] = useState(false);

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

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(server.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard indisponível
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-3.5 px-5 py-4">
      <PermissionBanner
        permission={server.permission}
        onOpenSettings={onOpenSettings}
        onRecheck={onRecheckPermission}
      />

      {server.captureError && (
        <div className="rounded-[18px] border border-[#e7000b]/25 bg-white px-4 py-2.5 text-xs font-medium text-[#e7000b]">
          Passador USB: {server.captureError}
        </div>
      )}

      {/* Grid 2 colunas (58% / 42%) ativo já na largura mínima de 760px */}
      <div className="grid flex-1 grid-cols-1 gap-4 md:grid-cols-[minmax(0,58fr)_minmax(0,42fr)]">
        {/* Coluna esquerda (~58%): Telas conectadas + Controles rápidos */}
        <div className="flex flex-col gap-4">
          <section className="card-blueprint flex flex-1 flex-col">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold tracking-[-0.025em] text-[#0a0a0a]">
                Telas conectadas
              </h2>
              <span className="rounded-[18px] bg-[#f5f5f5] px-2.5 py-1 font-mono text-xs text-[#737373] tabular-nums">
                {server.ip ? `${server.ip}:${server.port}` : `Porta ${server.port}`}
              </span>
            </div>

            {server.receivers.length === 0 ? (
              <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-[10px] bg-[#fafafa] px-4 py-8 text-center">
                <p className="text-sm font-medium text-[#171717]">Nenhuma tela conectada ainda</p>
                <p className="mt-1 max-w-xs text-xs text-[#737373]">
                  Abra o SlideHub no modo Receptor nos outros computadores na mesma rede local.
                </p>
              </div>
            ) : (
              <ul className="mt-3 divide-y divide-[#e5e5e5]">
                {server.receivers.map((r) => {
                  const osLabel = formatPlatform(r.platform);
                  return (
                    <li
                      key={r.id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            r.state === 'online' ? 'bg-emerald-500' : 'bg-[#e7000b]'
                          }`}
                        />
                        <span className="truncate text-sm font-medium text-[#0a0a0a]">{r.name}</span>
                        {osLabel && (
                          <span className="rounded-[18px] bg-[#f5f5f5] px-2 py-0.5 text-[11px] font-medium text-[#737373]">
                            {osLabel}
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 font-mono text-xs text-[#737373] tabular-nums">
                        {r.state === 'online'
                          ? r.latencyMs !== null
                            ? `${r.latencyMs} ms`
                            : 'medindo...'
                          : 'offline'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="card-blueprint">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold tracking-[-0.025em] text-[#0a0a0a]">
                Controles rápidos
              </h2>
              <span className="text-xs text-[#737373] tabular-nums">
                {onlineCount === 0
                  ? 'Aguardando telas'
                  : `${onlineCount} ${onlineCount === 1 ? 'tela ativa' : 'telas ativas'}`}
              </span>
            </div>

            <div className="mt-3.5 flex items-center gap-2.5">
              <Button
                variant="secondary"
                size="lg"
                disabled={onlineCount === 0}
                onClick={() => onSendCommand('prev')}
              >
                <ArrowLeft className="h-4 w-4" />
                Anterior
              </Button>

              <Button
                variant="primary"
                size="lg"
                disabled={onlineCount === 0}
                onClick={() => onSendCommand('next')}
                className="flex-1"
              >
                Próximo
                <ArrowRight className="h-4 w-4" />
              </Button>

              <Button
                variant="outline"
                size="lg"
                disabled={onlineCount === 0}
                onClick={() => onSendCommand('blackout')}
              >
                <EyeOff className="h-4 w-4 text-[#737373]" />
                Tela preta
              </Button>
            </div>
          </section>
        </div>

        {/* Coluna direita (~42%): Passador USB + Controle pelo celular (QR Code) */}
        <div className="flex flex-col gap-4">
          <section className="card-blueprint">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#f5f5f5]">
                  <Usb className="h-4 w-4 text-[#0a0a0a]" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold tracking-[-0.025em] text-[#0a0a0a]">
                    Passador USB
                  </h2>
                  <p className="text-xs text-[#737373]">
                    {server.armed ? 'Armado · pronto para avançar' : 'Pausado · teclado livre'}
                  </p>
                </div>
              </div>

              <Switch
                aria-label="Armar ou pausar passador USB"
                checked={server.armed}
                onCheckedChange={onSetArmed}
              />
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#e5e5e5] pt-3">
              <div className="flex items-center gap-1.5 text-xs text-[#737373]">
                <span>Última tecla</span>
                <span className="rounded-[18px] bg-[#f5f5f5] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#171717] tabular-nums">
                  {server.lastKey ?? 'nenhuma'}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <label htmlFor="debounce-ms" className="text-xs text-[#737373]">
                  Debounce
                </label>
                <input
                  id="debounce-ms"
                  type="number"
                  min={0}
                  max={2000}
                  value={debounceInput}
                  onChange={(e) => setDebounceInput(e.target.value)}
                  onBlur={applyDebounce}
                  className="h-7 w-16 rounded-[18px] bg-[#f5f5f5] px-2.5 text-center font-mono text-xs font-medium text-[#0a0a0a] tabular-nums focus:outline-2 focus:outline-[#0a0a0a]"
                />
                <span className="text-xs text-[#737373]">ms</span>
              </div>
            </div>
          </section>

          <section className="card-blueprint flex flex-1 flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold tracking-[-0.025em] text-[#0a0a0a]">
                  Controle pelo celular
                </h2>
                <p className="mt-0.5 text-xs text-[#737373]">
                  Escaneie na mesma rede Wi-Fi para controlar os slides.
                </p>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-4">
              <div className="shrink-0 rounded-[10px] border border-[#e5e5e5] bg-white p-2">
                <img
                  src={qrDataUri}
                  alt="QR Code do controle pelo celular"
                  className="h-32 w-32"
                />
              </div>

              <div className="flex min-w-0 flex-1 flex-col items-start gap-2.5">
                <p
                  className="w-full truncate rounded-[10px] bg-[#fafafa] px-2.5 py-1.5 font-mono text-[11px] text-[#737373] tabular-nums"
                  title={server.url}
                >
                  {server.url}
                </p>
                <Button variant="secondary" size="sm" onClick={() => void copyUrl()}>
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5 text-[#737373]" />}
                  {copied ? 'Link copiado' : 'Copiar link'}
                </Button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
