import type { AppMode } from '@slidehub/protocol';
import { Monitor, Radio } from 'lucide-react';
import { useState } from 'react';
import { Button } from './ui/Button';

interface ModePickerProps {
  defaultRemember: boolean;
  error: string | null;
  busy: boolean;
  onChoose: (mode: AppMode, remember: boolean) => void;
}

export function ModePicker({ defaultRemember, error, busy, onChoose }: ModePickerProps) {
  const [remember, setRemember] = useState(defaultRemember);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-6 py-8">
      <div className="flex flex-col items-center text-center">
        <img
          src="./favicon.svg"
          alt="SlideHub"
          className="h-16 w-16 rounded-full border border-black bg-black"
        />
        <h1 className="mt-5 font-display text-[42px] leading-[0.88] tracking-tight text-black">
          SlideHub
        </h1>
        <p className="mt-3 text-sm font-medium text-black/75">
          Escolha o papel deste computador no evento. Você pode trocar depois quando quiser.
        </p>
      </div>

      {error && (
        <div className="mt-5 w-full rounded-[20px] border border-black bg-[#fb4903] px-4 py-3 text-sm font-bold text-white">
          {error}
        </div>
      )}

      <div className="mt-7 grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
        <section className="flex flex-col justify-between rounded-[24px] border border-black bg-white p-6">
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-black bg-[#e9ccff]">
                <Radio className="h-5 w-5 text-black" />
              </span>
              <span className="rounded-full border border-black bg-[#e9ccff] px-3 py-1 text-[11px] font-bold tracking-[0.03em] text-black">
                PC principal
              </span>
            </div>
            <h2 className="mt-4 text-lg font-bold text-black">Servidor (Central)</h2>
            <p className="mt-1 text-sm font-medium text-black/70">
              Recebe o passador USB e sincroniza todas as telas pela rede local.
            </p>
          </div>
          <div className="mt-6">
            <Button
              variant="primary"
              size="md"
              disabled={busy}
              onClick={() => onChoose('server', remember)}
              className="w-full"
            >
              Abrir Servidor
            </Button>
          </div>
        </section>

        <section className="flex flex-col justify-between rounded-[24px] border border-black bg-white p-6">
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-black bg-[#55db9c]">
                <Monitor className="h-5 w-5 text-black" />
              </span>
              <span className="rounded-full border border-black bg-[#55db9c] px-3 py-1 text-[11px] font-bold tracking-[0.03em] text-black">
                Telas do palco
              </span>
            </div>
            <h2 className="mt-4 text-lg font-bold text-black">Receptor (Tela)</h2>
            <p className="mt-1 text-sm font-medium text-black/70">
              Conecta sozinho ao Servidor e avança os slides neste computador.
            </p>
          </div>
          <div className="mt-6">
            <Button
              variant="secondary"
              size="md"
              disabled={busy}
              onClick={() => onChoose('receiver', remember)}
              className="w-full"
            >
              Abrir Receptor
            </Button>
          </div>
        </section>
      </div>

      <label className="mt-6 inline-flex cursor-pointer items-center gap-2.5 rounded-full border border-black bg-white px-4 py-2 text-xs font-bold tracking-[0.02em] text-black">
        <input
          type="checkbox"
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
          className="h-4 w-4 accent-black"
        />
        Lembrar escolha neste computador
      </label>
    </div>
  );
}
