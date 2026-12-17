import type { AppMode } from '@slidehub/protocol';
import { useState } from 'react';

interface ModePickerProps {
  defaultRemember: boolean;
  error: string | null;
  busy: boolean;
  onChoose: (mode: AppMode, remember: boolean) => void;
}

export function ModePicker({ defaultRemember, error, busy, onChoose }: ModePickerProps) {
  const [remember, setRemember] = useState(defaultRemember);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center p-6">
      <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
        Qual modo será usado neste computador?
      </h1>
      <p className="mt-1 text-sm text-zinc-400">
        Você pode trocar de modo depois a qualquer momento no cabeçalho.
      </p>

      {error && (
        <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => onChoose('server', remember)}
          className="flex flex-col items-start rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 text-left transition hover:border-emerald-500/50 hover:bg-zinc-900 disabled:opacity-50"
        >
          <span className="text-base font-semibold text-zinc-100">Servidor (Central)</span>
          <span className="mt-2 text-xs leading-relaxed text-zinc-400">
            Recebe o passador USB físico, monitora os 3 computadores Receptores na rede local e
            gera o QR Code do Controle Web Mobile.
          </span>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => onChoose('receiver', remember)}
          className="flex flex-col items-start rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 text-left transition hover:border-sky-500/50 hover:bg-zinc-900 disabled:opacity-50"
        >
          <span className="text-base font-semibold text-zinc-100">Receptor (Tela)</span>
          <span className="mt-2 text-xs leading-relaxed text-zinc-400">
            Encontra o Servidor automaticamente na rede, fica discreto na bandeja e dispara apenas
            as teclas Próximo, Anterior e Tela Preta (B).
          </span>
        </button>
      </div>

      <label className="mt-6 flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
        <input
          type="checkbox"
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
          className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-emerald-500"
        />
        Lembrar escolha neste computador
      </label>
    </div>
  );
}
