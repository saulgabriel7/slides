import type { Platform, SlideCommand } from '@slidehub/protocol';
import { ArrowLeft, ArrowRight, Check, Copy, EyeOff, RefreshCw, Usb } from 'lucide-react';
import { useState } from 'react';
import type { DispatchSource, ServerView } from '../../shared/types';
import { PermissionBanner } from './PermissionBanner';
import { Button } from './ui/Button';
import { Switch } from './ui/Switch';

interface ServerPanelProps {
  server: ServerView;
  onSetArmed: (armed: boolean) => void;
  onSetTesting: (testing: boolean) => void;
  onSetDebounce: (ms: number) => void;
  onSetInvertPresenter: (invert: boolean) => void;
  onSetPreviewEnabled: (enabled: boolean) => void;
  onSendCommand: (command: SlideCommand) => void;
  onRefreshUsb: () => void;
  onSetPreferredUsb: (deviceId: string) => void;
  onOpenSettings: () => void;
  onRecheckPermission: () => void;
}

function formatPlatform(platform?: Platform): string | null {
  if (platform === 'darwin') return 'macOS';
  if (platform === 'win32') return 'Windows';
  if (platform === 'linux') return 'Linux';
  return null;
}

function formatAction(command: SlideCommand | null): string {
  if (command === 'next') return 'Próximo';
  if (command === 'prev') return 'Anterior';
  if (command === 'blackout') return 'Tela preta';
  return 'Não mapeada';
}

function formatSource(source: DispatchSource): string {
  if (source === 'presenter') return 'Passador USB';
  if (source === 'mobile') return 'Celular';
  return 'Painel';
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('pt-BR', { hour12: false });
}

export function ServerPanel({
  server,
  onSetArmed,
  onSetTesting,
  onSetDebounce,
  onSetInvertPresenter,
  onSetPreviewEnabled,
  onSendCommand,
  onRefreshUsb,
  onSetPreferredUsb,
  onOpenSettings,
  onRecheckPermission
}: ServerPanelProps) {
  const [debounceInput, setDebounceInput] = useState(String(server.debounceMs));
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedAddress, setCopiedAddress] = useState(false);

  const qrDataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(server.qrSvg)}`;
  const onlineCount = server.receivers.filter((r) => r.state === 'online').length;
  const isTesting = server.presenterMode === 'testing';
  const addressLabel = server.ip ? `${server.ip}:${server.port}` : `127.0.0.1:${server.port}`;

  const activeUsb =
    server.usbDevices.find((d) => d.id === server.preferredUsbId) ?? server.usbDevices[0] ?? null;

  const stateLabel =
    server.presenterMode === 'armed'
      ? 'Armado'
      : server.presenterMode === 'testing'
        ? 'Testando (local)'
        : 'Pausado';

  const applyDebounce = () => {
    const parsed = Number.parseInt(debounceInput, 10);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.min(2000, Math.max(0, parsed));
      setDebounceInput(String(clamped));
      onSetDebounce(clamped);
    }
  };

  const copyText = async (text: string, onDone: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onDone(true);
      window.setTimeout(() => onDone(false), 1600);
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
      <div className="grid flex-1 grid-cols-1 items-start gap-4 md:grid-cols-[minmax(0,58fr)_minmax(0,42fr)]">
        {/* Coluna esquerda (~58%): Telas conectadas + Controles rápidos */}
        <div className="flex flex-col gap-4">
          <section className="card-blueprint flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold tracking-[-0.025em] text-[#0a0a0a]">
                Telas conectadas
              </h2>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void copyText(addressLabel, setCopiedAddress)}
                  title="Clique para copiar o endereço do servidor"
                  className="inline-flex items-center gap-1.5 rounded-[18px] bg-[#f5f5f5] px-2.5 py-1 font-mono text-xs text-[#171717] transition-colors hover:bg-[#e5e5e5] tabular-nums"
                >
                  {copiedAddress ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <span>{addressLabel}</span>
                      <Copy className="h-3 w-3 text-[#737373]" />
                    </>
                  )}
                </button>

                <span
                  className={`inline-flex items-center gap-1 rounded-[18px] bg-[#f5f5f5] px-2 py-1 text-[11px] font-medium ${
                    server.udpDiscoveryActive ? 'text-[#737373]' : 'text-[#e7000b]'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      server.udpDiscoveryActive ? 'bg-emerald-500' : 'bg-[#e7000b]'
                    }`}
                  />
                  {server.udpDiscoveryActive ? 'UDP ativo' : 'UDP indisponível'}
                </span>

                <label
                  htmlFor="server-preview-switch"
                  className="ml-1 inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#737373]"
                >
                  <span>Preview</span>
                  <Switch
                    id="server-preview-switch"
                    aria-label="Ativar preview ao vivo das telas"
                    checked={server.previewEnabled}
                    onCheckedChange={onSetPreviewEnabled}
                  />
                </label>
              </div>
            </div>

            {server.receivers.length === 0 ? (
              <div className="mt-4 flex flex-col items-center justify-center rounded-[10px] bg-[#fafafa] px-4 py-8 text-center">
                <div className="inline-flex items-center gap-2 rounded-[18px] border border-[#e5e5e5] bg-white px-3 py-1 text-xs font-medium text-[#171717]">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60 motion-reduce:animate-none" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                  </span>
                  <span className="tabular-nums">Servidor no ar em {addressLabel}</span>
                </div>
                <p className="mt-2.5 max-w-xs text-xs text-[#737373]">
                  Aguardando receptores na mesma rede. Abra o SlideHub no modo Receptor nos outros computadores.
                </p>
              </div>
            ) : server.previewEnabled ? (
              <div
                className={`mt-3 grid gap-2.5 ${
                  server.receivers.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {server.receivers.map((r) => {
                  const osLabel = formatPlatform(r.platform);
                  const frame = server.previews[r.id];
                  return (
                    <div
                      key={r.id}
                      className="flex flex-col gap-2 rounded-[10px] border border-[#e5e5e5] bg-[#fafafa] p-2.5"
                    >
                      {r.state === 'online' && frame && frame.jpegBase64 && !frame.permissionMissing ? (
                        <img
                          src={`data:image/jpeg;base64,${frame.jpegBase64}`}
                          alt={`Preview de ${r.name}`}
                          className="aspect-video w-full rounded-[10px] border border-[#e5e5e5] bg-[#f5f5f5] object-cover"
                        />
                      ) : (
                        <div className="flex aspect-video w-full items-center justify-center rounded-[10px] border border-[#e5e5e5] bg-[#f5f5f5] px-3 text-center text-[11px] text-[#737373]">
                          {r.state !== 'online'
                            ? 'Tela offline'
                            : frame?.permissionMissing
                              ? 'Ative Gravação de Tela no Mac Receptor'
                              : 'Aguardando preview...'}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              r.state === 'online' ? 'bg-emerald-500' : 'bg-[#e7000b]'
                            }`}
                          />
                          <span className="truncate text-xs font-medium text-[#0a0a0a]">{r.name}</span>
                          {osLabel && (
                            <span className="rounded-[18px] bg-white px-2 py-0.5 text-[10px] font-medium text-[#737373]">
                              {osLabel}
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-[#737373] tabular-nums">
                          {r.state === 'online'
                            ? r.latencyMs !== null
                              ? `${r.latencyMs} ms`
                              : 'medindo...'
                            : 'offline'}
                        </span>
                      </div>
                    </div>
                  );
                })}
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

            <div
              aria-live="polite"
              className="mt-3.5 flex items-center justify-between gap-2 rounded-[10px] bg-[#fafafa] px-3 py-2 text-xs"
            >
              {server.lastDispatch ? (
                <>
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      key={server.lastDispatch.seq}
                      className="h-2 w-2 shrink-0 animate-ping rounded-full bg-emerald-500 motion-reduce:animate-none"
                    />
                    <span className="font-medium text-[#0a0a0a]">
                      {formatAction(server.lastDispatch.command)}
                    </span>
                    <span className="text-[#737373]">·</span>
                    <span className="truncate text-[#737373]">
                      {formatSource(server.lastDispatch.source)} · {server.lastDispatch.deliveredCount}{' '}
                      {server.lastDispatch.deliveredCount === 1 ? 'tela' : 'telas'}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-[#737373] tabular-nums">
                    {formatTime(server.lastDispatch.at)}
                  </span>
                </>
              ) : (
                <span className="text-[#737373]">
                  Os comandos disparados pelo passador, celular ou botões aparecerão aqui.
                </span>
              )}
            </div>
          </section>
        </div>

        {/* Coluna direita (~42%): Passador USB + Controle pelo celular (QR Code) */}
        <div className="flex flex-col gap-3">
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
                    {isTesting
                      ? 'Diagnóstico local · telas não avançam'
                      : server.armed
                        ? 'Armado · pronto para avançar'
                        : 'Pausado · teclado livre'}
                  </p>
                </div>
              </div>

              <Switch
                aria-label="Armar ou pausar passador USB"
                checked={server.armed}
                onCheckedChange={onSetArmed}
              />
            </div>

            {/* 3 indicadores compactos de prontidão */}
            <div className="mt-3.5 grid grid-cols-1 gap-1.5 rounded-[10px] bg-[#fafafa] p-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      activeUsb ? 'bg-emerald-500' : 'bg-[#e7000b]'
                    }`}
                  />
                  <span className="text-[#737373]">Hardware:</span>
                  <span
                    className={`truncate font-medium ${activeUsb ? 'text-[#0a0a0a]' : 'text-[#e7000b]'}`}
                    title={activeUsb ? `${activeUsb.name} (${activeUsb.id})` : undefined}
                  >
                    {activeUsb ? `USB conectado (${activeUsb.name})` : 'USB desconectado'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onRefreshUsb}
                  aria-label="Atualizar dispositivos USB"
                  title="Atualizar dispositivos USB"
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#737373] transition-colors hover:bg-[#e5e5e5] hover:text-[#0a0a0a]"
                >
                  <RefreshCw className="h-3 w-3" />
                </button>
              </div>

              {server.usbDevices.length > 1 && (
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <label htmlFor="usb-device-select" className="text-[11px] text-[#737373]">
                    Receptor
                  </label>
                  <select
                    id="usb-device-select"
                    value={activeUsb?.id ?? ''}
                    onChange={(e) => onSetPreferredUsb(e.target.value)}
                    className="h-6 max-w-[200px] truncate rounded-[18px] bg-[#f5f5f5] px-2.5 text-[11px] font-medium text-[#0a0a0a] focus:outline-2 focus:outline-[#0a0a0a]"
                  >
                    {server.usbDevices.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.id})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      server.permission.granted ? 'bg-emerald-500' : 'bg-[#e7000b]'
                    }`}
                  />
                  <span className="text-[#737373]">Permissão:</span>
                  <span
                    className={`font-medium ${
                      server.permission.granted ? 'text-[#0a0a0a]' : 'text-[#e7000b]'
                    }`}
                  >
                    {server.permission.granted ? 'OK' : 'Pendente'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      server.presenterMode === 'armed'
                        ? 'bg-emerald-500'
                        : server.presenterMode === 'testing'
                          ? 'bg-amber-500'
                          : 'bg-[#a3a3a3]'
                    }`}
                  />
                  <span className="text-[#737373]">Estado:</span>
                  <span className="font-medium text-[#0a0a0a]">{stateLabel}</span>
                </div>
              </div>
            </div>

            {/* Ação Testar passador + Debounce */}
            <div className="mt-3 flex items-center justify-between gap-2">
              <Button
                variant={isTesting ? 'primary' : 'outline'}
                size="sm"
                onClick={() => onSetTesting(!isTesting)}
              >
                {isTesting ? 'Encerrar teste' : 'Testar passador'}
              </Button>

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
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') applyDebounce();
                  }}
                  className="h-7 w-16 rounded-[18px] bg-[#f5f5f5] px-2.5 text-center font-mono text-xs font-medium text-[#0a0a0a] tabular-nums focus:outline-2 focus:outline-[#0a0a0a]"
                />
                <span className="text-xs text-[#737373]">ms</span>
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
              <label htmlFor="invert-presenter-switch" className="cursor-pointer text-[#737373]">
                Inverter avançar/voltar
              </label>
              <Switch
                id="invert-presenter-switch"
                aria-label="Inverter avançar e voltar do passador USB"
                checked={server.invertPresenter}
                onCheckedChange={onSetInvertPresenter}
              />
            </div>

            {isTesting ? (
              <div
                aria-live="polite"
                className="mt-3 flex items-center justify-between gap-2 rounded-[10px] border border-[#e5e5e5] bg-[#fafafa] px-3 py-2 text-xs"
              >
                {server.lastSignal ? (
                  <>
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        key={server.lastSignal.count}
                        className="h-2 w-2 shrink-0 animate-ping rounded-full bg-[#0a0a0a] motion-reduce:animate-none"
                      />
                      <span className="font-mono font-medium text-[#0a0a0a]">
                        {server.lastSignal.key}
                      </span>
                      <span className="text-[#737373]">→</span>
                      <span className="truncate font-medium text-[#171717]">
                        {formatAction(server.lastSignal.command)}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-[#737373] tabular-nums">
                      #{server.lastSignal.count}
                    </span>
                  </>
                ) : (
                  <span className="text-[#737373]">
                    Aperte qualquer botão do passador para testar (sem avançar telas)...
                  </span>
                )}
              </div>
            ) : (
              server.lastKey && (
                <div className="mt-2.5 flex items-center justify-between border-t border-[#e5e5e5] pt-2.5 text-xs text-[#737373]">
                  <span>Última tecla</span>
                  <span className="rounded-[18px] bg-[#f5f5f5] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#171717] tabular-nums">
                    {server.lastKey}
                  </span>
                </div>
              )
            )}
          </section>

          <section className="card-blueprint flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold tracking-[-0.025em] text-[#0a0a0a]">
                Controle pelo celular
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-[18px] bg-[#f5f5f5] px-2.5 py-0.5 text-[11px] font-medium text-[#171717] tabular-nums">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    server.mobileClients > 0 ? 'bg-emerald-500' : 'bg-[#a3a3a3]'
                  }`}
                />
                {server.mobileClients > 0
                  ? `${server.mobileClients} ${server.mobileClients === 1 ? 'celular conectado' : 'celulares conectados'}`
                  : 'Aguardando celular'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#737373]">
              Escaneie na mesma rede Wi-Fi para controlar os slides.
            </p>

            <div className="mt-3.5 flex items-center gap-4">
              <div className="shrink-0 rounded-[10px] border border-[#e5e5e5] bg-white p-2">
                <img
                  src={qrDataUri}
                  alt="QR Code do controle pelo celular"
                  className="h-24 w-24 lg:h-28 lg:w-28"
                />
              </div>

              <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
                <p
                  className="w-full truncate rounded-[10px] bg-[#fafafa] px-2.5 py-1.5 font-mono text-[11px] text-[#737373] tabular-nums"
                  title={server.url}
                >
                  {server.url}
                </p>
                <Button variant="secondary" size="sm" onClick={() => void copyText(server.url, setCopiedUrl)}>
                  {copiedUrl ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5 text-[#737373]" />}
                  {copiedUrl ? 'Link copiado' : 'Copiar link'}
                </Button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
