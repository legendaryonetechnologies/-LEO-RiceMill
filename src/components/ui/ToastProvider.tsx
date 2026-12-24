import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';
import { cn, uid } from '@/lib/format';

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: string;
  title: string;
  message?: string;
  tone: ToastTone;
}

interface ToastContextValue {
  toast: (title: string, message?: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback((title: string, message?: string, tone: ToastTone = 'info') => {
    const id = uid('toast');
    setItems((prev) => [...prev.slice(-4), { id, title, message, tone }]);
    setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[90] flex flex-col gap-2 max-w-sm w-full pointer-events-none no-print px-4 sm:px-0"
      >
        {items.map((item) => {
          const Icon =
            item.tone === 'success'
              ? CheckCircle2
              : item.tone === 'error'
                ? XCircle
                : item.tone === 'warning'
                  ? AlertTriangle
                  : Info;
          return (
            <div
              key={item.id}
              className={cn(
                'pointer-events-auto flex items-start gap-2.5 rounded-xl border p-3 shadow-lg bg-white dark:bg-[#152822] text-sm',
                item.tone === 'success' && 'border-emerald-200 dark:border-emerald-800/70',
                item.tone === 'error' && 'border-rose-200 dark:border-rose-800/70',
                item.tone === 'warning' && 'border-amber-200 dark:border-amber-800/70',
                item.tone === 'info' && 'border-paddy-200 dark:border-paddy-700/70',
              )}
            >
              <Icon
                className={cn(
                  'h-4 w-4 shrink-0 mt-0.5',
                  item.tone === 'success' && 'text-emerald-600 dark:text-emerald-400',
                  item.tone === 'error' && 'text-rose-600 dark:text-rose-400',
                  item.tone === 'warning' && 'text-amber-600 dark:text-amber-400',
                  item.tone === 'info' && 'text-paddy-600 dark:text-paddy-300',
                )}
              />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-ink dark:text-white leading-snug">{item.title}</p>
                {item.message && (
                  <p className="text-xs text-ink-muted dark:text-paddy-200/80 mt-0.5">{item.message}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 text-ink-muted"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
