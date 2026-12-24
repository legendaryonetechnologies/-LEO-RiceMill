import React from 'react';
import { cn } from '@/lib/format';
import type { StatusMeta } from '@/data/statusConfig';

export function StatusChip({
  meta,
  className,
}: {
  meta: StatusMeta;
  className?: string;
}) {
  const toneClasses: Record<StatusMeta['tone'], string> = {
    neutral:
      'bg-stone-100 text-stone-700 border-stone-200 dark:bg-stone-800/70 dark:text-stone-300 dark:border-stone-700',
    info:
      'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
    success:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    warning:
      'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    danger:
      'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    gold:
      'bg-harvest-100 text-harvest-900 border-harvest-300 dark:bg-harvest-900/40 dark:text-harvest-300 dark:border-harvest-700/70',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap',
        toneClasses[meta.tone],
        className,
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full shrink-0',
          meta.tone === 'neutral' && 'bg-stone-400',
          meta.tone === 'info' && 'bg-sky-500',
          meta.tone === 'success' && 'bg-emerald-500',
          meta.tone === 'warning' && 'bg-amber-500',
          meta.tone === 'danger' && 'bg-rose-500',
          meta.tone === 'gold' && 'bg-harvest-600 dark:bg-harvest-400',
        )}
      />
      {meta.label}
    </span>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
  badge,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  badge?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-5">
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-ink dark:text-white">
            {title}
          </h1>
          {badge}
        </div>
        {subtitle && (
          <p className="mt-1 text-sm text-ink-muted dark:text-paddy-200/80 max-w-3xl">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap shrink-0 no-print">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="surface-card rounded-2xl p-10 text-center flex flex-col items-center justify-center">
      <div className="h-12 w-12 rounded-2xl bg-paddy-50 dark:bg-paddy-900/70 border border-paddy-200 dark:border-paddy-700 flex items-center justify-center mb-3">
        <Icon className="h-6 w-6 text-paddy-700 dark:text-paddy-300" />
      </div>
      <h3 className="font-display font-semibold text-base text-ink dark:text-white">{title}</h3>
      <p className="text-sm text-ink-muted dark:text-paddy-200/75 mt-1 max-w-md">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'gold' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'icon';
}) {
  return (
    <button
      type={props.type ?? 'button'}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-paddy-500/40 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer',
        size === 'sm' && 'px-2.5 py-1.5 text-xs',
        size === 'md' && 'px-3.5 py-2 text-sm',
        size === 'icon' && 'p-2',
        variant === 'primary' &&
          'bg-paddy-800 text-white hover:bg-paddy-900 dark:bg-paddy-600 dark:hover:bg-paddy-500 shadow-sm',
        variant === 'gold' &&
          'bg-harvest-600 text-white hover:bg-harvest-700 dark:bg-harvest-500 dark:text-paddy-950 dark:hover:bg-harvest-400 shadow-sm',
        variant === 'secondary' &&
          'bg-white text-ink border border-border-warm hover:bg-cream-soft dark:bg-[#172b24] dark:text-paddy-50 dark:border-[#2a473d] dark:hover:bg-[#1f382f]',
        variant === 'danger' &&
          'bg-rose-600 text-white hover:bg-rose-700 dark:bg-rose-700 dark:hover:bg-rose-600',
        variant === 'ghost' &&
          'text-ink-muted hover:text-ink hover:bg-black/5 dark:text-paddy-200 dark:hover:text-white dark:hover:bg-white/10',
        className,
      )}
      {...props}
    />
  );
}

export function InputField({
  label,
  error,
  hint,
  required,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-semibold text-ink dark:text-paddy-100 flex items-center gap-1">
        {label}
        {required && <span className="text-rose-500">*</span>}
      </span>
      {children}
      {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      {!error && hint && <p className="text-[11px] text-ink-muted dark:text-paddy-300/80">{hint}</p>}
    </label>
  );
}

export const inputCls =
  'w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-muted/70 focus:border-paddy-600 focus:outline-none focus:ring-2 focus:ring-paddy-500/20 dark:border-[#2a473d] dark:bg-[#0f1f1a] dark:text-white dark:placeholder:text-paddy-300/50';
