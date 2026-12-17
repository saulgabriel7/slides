import { PROTOCOL_VERSION } from '@slidehub/protocol';
import { cn } from './lib/utils';

export function App() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 p-6 text-zinc-100">
      <div className={cn('w-full max-w-xl rounded-2xl border border-zinc-800 bg-zinc-900/60 p-8')}>
        <p className="text-xs font-medium tracking-widest text-zinc-400 uppercase">
          SlideHub · Protocolo v{PROTOCOL_VERSION}
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          Qual modo será usado neste computador?
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Fundação técnica pronta. Escolha entre Servidor (Central) ou Receptor (Tela) nas próximas
          fases de implementação.
        </p>
      </div>
    </main>
  );
}
