import type { AppMode } from '@slidehub/protocol';

interface HeaderProps {
  mode: AppMode | null;
  version: string;
  onSwitchMode: () => void;
}

export function Header({ mode, version, onSwitchMode }: HeaderProps) {
  const modeLabel = mode === 'server' ? 'Servidor (Central)' : mode === 'receiver' ? 'Receptor (Tela)' : null;

  return (
    <header className="flex items-center justify-between border-b border-zinc-800 px-6 py-3">
      <div className="flex items-center gap-3">
        <span className="text-sm font-semibold tracking-tight text-zinc-100">SlideHub</span>
        <span className="text-xs text-zinc-500">v{version}</span>
        {modeLabel && (
          <span className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-xs font-medium text-zinc-300">
            {modeLabel}
          </span>
        )}
      </div>
      {mode && (
        <button
          type="button"
          onClick={onSwitchMode}
          className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800"
        >
          Trocar de modo
        </button>
      )}
    </header>
  );
}
