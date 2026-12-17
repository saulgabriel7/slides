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
    <header className="flex h-13 shrink-0 items-center justify-between border-b border-black bg-white px-5">
      <div className="flex items-center gap-3">
        <img
          src="./favicon.svg"
          alt="SlideHub"
          className="h-7 w-7 rounded-full border border-black bg-black"
        />
        <span className="font-display text-lg tracking-tight text-black">SlideHub</span>

        {mode === 'server' && (
          <span className="inline-flex items-center gap-2 rounded-full border border-black bg-[#dceeff] px-3 py-1 text-xs font-bold tracking-[0.03em] text-black tabular-nums">
            <span
              className={`h-2 w-2 rounded-full border border-black ${
                onlineReceivers > 0 ? 'bg-[#55db9c]' : 'bg-[#ffd731]'
              }`}
            />
            {onlineReceivers}/{screensCount} telas
          </span>
        )}

        {mode === 'receiver' && (
          <span className="inline-flex items-center rounded-full border border-black bg-[#55db9c] px-3 py-1 text-xs font-bold tracking-[0.03em] text-black">
            Receptor
          </span>
        )}
      </div>

      {mode && (
        <Button variant="secondary" size="sm" onClick={onSwitchMode}>
          <ArrowLeftRight className="h-3.5 w-3.5" />
          Trocar modo
        </Button>
      )}
    </header>
  );
}
