import { PROTOCOL_VERSION } from '@slidehub/protocol';

export function MobileApp() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 p-6 text-center text-zinc-100">
      <p className="text-xs font-medium tracking-widest text-zinc-400 uppercase">
        SlideHub Mobile · v{PROTOCOL_VERSION}
      </p>
      <h1 className="mt-2 text-xl font-semibold">Controle Web Reserva</h1>
      <p className="mt-2 text-sm text-zinc-400">
        Bundle leve preparado para ser servido localmente pelo Modo Servidor (Central).
      </p>
    </main>
  );
}
