import { ShieldAlert } from 'lucide-react';
import type { PermissionInfo } from '../../shared/types';
import { Button } from './ui/Button';

interface PermissionBannerProps {
  permission: PermissionInfo;
  onOpenSettings: () => void;
  onRecheck: () => void;
}

export function PermissionBanner({ permission, onOpenSettings, onRecheck }: PermissionBannerProps) {
  if (permission.granted || !permission.guidance) return null;

  return (
    <div className="flex flex-col gap-3 rounded-[20px] border border-black bg-[#ffd731] p-4 text-black sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-black bg-white">
          <ShieldAlert className="h-4 w-4 text-black" />
        </span>
        <div>
          <p className="text-sm font-bold">Permissão necessária no macOS</p>
          <p className="mt-0.5 text-xs font-medium leading-relaxed text-black/85">{permission.guidance}</p>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap gap-2">
        <Button variant="primary" size="sm" onClick={onOpenSettings}>
          Abrir Ajustes
        </Button>
        <Button variant="secondary" size="sm" onClick={onRecheck}>
          Verificar novamente
        </Button>
      </div>
    </div>
  );
}
