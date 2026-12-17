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
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-6 py-8">
      <div className="flex flex-col items-center text-center">
        <img src="./favicon.svg" alt="SlideHub" className="h-12 w-12 rounded-[14px]" />
        <h1 className="mt-4 text-2xl font-semibold tracking-[-0.025em] text-[#0a0a0a]">
          Qual modo será usado neste computador?
        </h1>
        <p className="mt-1.5 text-sm text-[#737373]">
          Você pode alternar entre Servidor e Receptor a qualquer momento.
        </p>
      </div>

      {error && (
        <div className="mt-4 w-full rounded-[18px] border border-[#e7000b]/25 bg-white px-4 py-2.5 text-xs font-medium text-[#e7000b]">
          {error}
        </div>
      )}

      <div className="mt-6 grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
        <section className="card-blueprint flex flex-col justify-between">
          <div>
            <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#f5f5f5]">
              <Radio className="h-4 w-4 text-[#0a0a0a]" />
            </div>
            <h2 className="mt-4 text-base font-semibold tracking-[-0.025em] text-[#0a0a0a]">
              Servidor (Central)
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[#737373]">
              Recebe o passador USB e sincroniza todas as telas pela rede local.
            </p>
          </div>
          <div className="mt-5">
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

        <section className="card-blueprint flex flex-col justify-between">
          <div>
            <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#f5f5f5]">
              <Monitor className="h-4 w-4 text-[#0a0a0a]" />
            </div>
            <h2 className="mt-4 text-base font-semibold tracking-[-0.025em] text-[#0a0a0a]">
              Receptor (Tela)
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[#737373]">
              Conecta automaticamente ao Servidor e avança os slides neste computador.
            </p>
          </div>
          <div className="mt-5">
            <Button
              variant="outline"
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

      <label className="mt-5 inline-flex cursor-pointer items-center gap-2 text-xs text-[#737373] hover:text-[#171717]">
        <input
          type="checkbox"
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
          className="h-3.5 w-3.5 rounded border-[#e5e5e5] accent-[#0a0a0a]"
        />
        Lembrar escolha neste computador
      </label>
    </div>
  );
}
