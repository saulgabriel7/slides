import type { PermissionInfo } from '../../shared/types';

interface PermissionBannerProps {
  permission: PermissionInfo;
  onOpenSettings: () => void;
  onRecheck: () => void;
}

export function PermissionBanner({ permission, onOpenSettings, onRecheck }: PermissionBannerProps) {
  if (permission.granted || !permission.guidance) return null;

  return (
    <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
      <p className="font-semibold text-amber-200">Permissão necessária no macOS</p>
      <p className="mt-1 text-xs leading-relaxed text-amber-100/90">{permission.guidance}</p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={onOpenSettings}
          className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400"
        >
          Abrir Ajustes do Sistema
        </button>
        <button
          type="button"
          onClick={onRecheck}
          className="rounded-lg border border-amber-400/40 px-3 py-1.5 text-xs font-medium text-amber-100 transition hover:bg-amber-500/20"
        >
          Verificar novamente
        </button>
      </div>
    </div>
  );
}
