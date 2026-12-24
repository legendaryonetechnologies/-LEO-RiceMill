import { useState } from 'react';
import { Wheat } from 'lucide-react';
import { cn } from '@/lib/format';

interface BrandLogoProps {
  compact?: boolean;
  darkSurface?: boolean;
  className?: string;
}

export function BrandLogo({ compact = false, darkSurface = false, className }: BrandLogoProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div className={cn('flex items-center gap-2.5 min-w-0', className)}>
      <div
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg overflow-hidden border',
          darkSurface
            ? 'bg-paddy-800/80 border-paddy-600/50'
            : 'bg-paddy-50 dark:bg-paddy-900 border-paddy-200 dark:border-paddy-700',
        )}
      >
        {!imgError ? (
          <img
            src="https://www.legendaryone.in/logo.png"
            alt="Legendary One logo"
            className="h-7 w-7 object-contain"
            onError={() => setImgError(true)}
          />
        ) : (
          <Wheat className="h-5 w-5 text-harvest-400" aria-hidden="true" />
        )}
      </div>
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div
            className={cn(
              'font-display font-bold text-sm tracking-tight truncate',
              darkSurface ? 'text-white' : 'text-ink dark:text-white',
            )}
          >
            LEO RiceMill
          </div>
          <div
            className={cn(
              'text-[10px] font-medium tracking-wide truncate',
              darkSurface ? 'text-paddy-200/80' : 'text-ink-muted dark:text-paddy-300',
            )}
          >
            Powered by Legendary One
          </div>
        </div>
      )}
    </div>
  );
}
