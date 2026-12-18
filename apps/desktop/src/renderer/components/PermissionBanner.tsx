import { AlertCircle } from 'lucide-react';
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
    <div className="flex flex-col gap-2.5 rounded-[18px] border border-[#e5e5e5] bg-white px-4 py-2.5 shadow-[0_0_0_1px_rgba(23,23,23,0.04),0_1px_2px_rgba(0,0,0,0.06)] sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-2.5">
        <AlertCircle className="h-4 w-4 shrink-0 text-[#e7000b]" />
        <p className="line-clamp-2 text-xs text-[#171717]" title={permission.guidance}>
          <span className="font-semibold text-[#0a0a0a]">Permissão no macOS:</span> {permission.guidance}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button variant="primary" size="sm" onClick={onOpenSettings}>
          Abrir Ajustes
        </Button>
        <Button variant="outline" size="sm" onClick={onRecheck}>
          Verificar
        </Button>
      </div>
    </div>
  );
}
