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
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-5">
      <PermissionBanner
        permission={server.permission}
        onOpenSettings={onOpenSettings}
        onRecheck={onRecheckPermission}
      />

      {server.captureError && (
        <div className="rounded-[20px] border border-black bg-[#fb4903] px-4 py-3 text-xs font-bold text-white">
          Passador USB: {server.captureError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Coluna principal: Telas conectadas + Controles rápidos */}
        <div className="flex flex-col gap-4 lg:col-span-7">
          <section className="rounded-[24px] border border-black bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-black">Telas conectadas</h2>
              <span className="rounded-full border border-black bg-[#e9e9e9] px-3 py-1 text-xs font-bold tracking-[0.03em] text-black tabular-nums">
                {server.ip ? `${server.ip}:${server.port}` : `Porta ${server.port}`}
              </span>
            </div>

            {server.receivers.length === 0 ? (
              <div className="mt-4 rounded-[20px] border border-black bg-[#e9e9e9] px-4 py-6 text-center">
                <p className="text-sm font-bold text-black">Nenhuma tela conectada ainda</p>
                <p className="mt-1 text-xs font-medium text-black/70">
                  Abra o SlideHub no modo Receptor nos outros computadores na mesma rede local.
                </p>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-black/15">
                {server.receivers.map((r) => {
                  const osLabel = formatPlatform(r.platform);
                  return (
                    <li key={r.id} className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full border border-black ${
                            r.state === 'online' ? 'bg-[#55db9c]' : 'bg-[#fb4903]'
                          }`}
                        />
                        <span className="truncate text-sm font-bold text-black">{r.name}</span>
                        {osLabel && (
                          <span className="rounded-full border border-black bg-[#e9e9e9] px-2.5 py-0.5 text-[11px] font-bold tracking-[0.03em] text-black">
                            {osLabel}
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 text-xs font-bold text-black/75 tabular-nums">
                        {r.state === 'online'
                          ? r.latencyMs !== null
                            ? `${r.latencyMs} ms`
                            : 'medindo...'
                          : 'desconectada'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-[24px] border border-black bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-black">Controles rápidos</h2>
              <span className="text-xs font-medium text-black/65 tabular-nums">
                {onlineCount === 0
                  ? 'Conecte uma tela para disparar'
                  : `Envia para ${onlineCount} ${onlineCount === 1 ? 'tela' : 'telas'}`}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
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
                variant="secondary"
                size="lg"
                disabled={onlineCount === 0}
                onClick={() => onSendCommand('blackout')}
              >
                <EyeOff className="h-4 w-4" />
                Tela preta
              </Button>
            </div>
          </section>
        </div>

        {/* Coluna lateral: Passador USB (Lavender) + QR Code (Voltage Violet) */}
        <div className="flex flex-col gap-4 lg:col-span-5">
          <section className="rounded-[20px] border border-black bg-[#e9ccff] p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-black bg-white">
                  <Usb className="h-4 w-4 text-black" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-black">Passador USB</h2>
                  <p className="text-xs font-medium text-black/75">
                    {server.armed ? 'Pronto para avançar' : 'Pausado — teclado livre'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full border border-black px-2.5 py-0.5 text-[11px] font-bold tracking-[0.03em] text-black ${
                    server.armed ? 'bg-[#55db9c]' : 'bg-[#ffd731]'
                  }`}
                >
                  {server.armed ? 'Armado' : 'Pausado'}
                </span>
                <Switch
                  aria-label="Armar ou pausar passador USB"
                  checked={server.armed}
                  onCheckedChange={onSetArmed}
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-black/20 pt-3">
              <div className="text-xs">
                <span className="font-medium text-black/70">Última tecla: </span>
                <span className="rounded-full border border-black bg-white px-2.5 py-0.5 font-bold text-black tabular-nums">
                  {server.lastKey ?? 'nenhuma'}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <label htmlFor="debounce-ms" className="text-xs font-medium text-black/70">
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
                  className="h-8 w-20 rounded-full border border-black bg-white px-3 text-center text-xs font-bold text-black tabular-nums focus:outline-2 focus:outline-black"
                />
                <span className="text-xs font-medium text-black/70">ms</span>
                <Button variant="secondary" size="sm" onClick={applyDebounce}>
                  OK
                </Button>
              </div>
            </div>
          </section>

          {/* Signature Slush QR Download Card (#5c4ade Voltage Violet) */}
          <section className="flex items-center gap-4 rounded-[20px] border border-black bg-[#5c4ade] p-5 text-white">
            <div className="shrink-0 rounded-[16px] border border-black bg-white p-2">
              <img
                src={qrDataUri}
                alt="QR Code do controle pelo celular"
                className="h-32 w-32"
              />
            </div>

            <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
              <h2 className="text-base font-bold leading-tight text-white">
                Controle pelo celular
              </h2>
              <p className="text-xs font-medium leading-snug text-white/85">
                Aponte a câmera na mesma rede Wi-Fi para controlar os slides.
              </p>
              <p
                className="w-full truncate text-[11px] font-medium text-white/75 tabular-nums"
                title={server.url}
              >
                {server.url}
              </p>
              <Button variant="secondary" size="sm" onClick={() => void copyUrl()} className="mt-1">
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copiado!' : 'Copiar link'}
              </Button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
