import type { AppMode } from '@slidehub/protocol';
import { ArrowLeftRight } from 'lucide-react';
import { Button } from './ui/Button';

interface HeaderProps {
  mode: AppMode | null;
  onlineReceivers?: number;
  totalReceivers?: number;
  onSwitchMode: () => void;
}

export function Header({ mode, onlineReceivers = 0, totalReceivers = 0, onSwitchMode }: HeaderProps) {
  const screensCount = Math.max(3, totalReceivers);

  return (
    <header className="flex h-[52px] shrink-0 items-center justify-between border-b border-[#e5e5e5] bg-[#fafafa] px-5">
      <div className="flex items-center gap-2.5">
        <img src="./favicon.svg" alt="SlideHub" className="h-6 w-6 rounded-[6px]" />
        <span className="text-sm font-semibold tracking-[-0.025em] text-[#0a0a0a]">SlideHub</span>

        {mode === 'server' && (
          <span className="ml-1 inline-flex items-center gap-1.5 rounded-[18px] bg-[#f5f5f5] px-2.5 py-1 text-xs font-medium text-[#171717] tabular-nums">
            <span
              className={`h-2 w-2 rounded-full ${
                onlineReceivers > 0 ? 'bg-emerald-500' : 'bg-[#a3a3a3]'
              }`}
            />
            {onlineReceivers}/{screensCount} telas
          </span>
        )}

        {mode === 'receiver' && (
          <span className="ml-1 inline-flex items-center rounded-[18px] bg-[#f5f5f5] px-2.5 py-1 text-xs font-medium text-[#171717]">
            Receptor
          </span>
        )}
      </div>

      {mode && (
        <Button variant="outline" size="sm" onClick={onSwitchMode}>
          <ArrowLeftRight className="h-3.5 w-3.5 text-[#737373]" />
          Trocar modo
        </Button>
      )}
    </header>
  );
}
