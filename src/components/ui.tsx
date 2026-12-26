import React from 'react';
import { X, AlertTriangle, CheckCircle2, Info, AlertCircle } from 'lucide-react';
import { useWarehouseStore } from '../store/useWarehouseStore';

export function StatusBadge({
  label,
  tone = 'slate',
}: {
  label: string;
  tone?: 'slate' | 'steel' | 'lime' | 'amber' | 'rose' | 'indigo';
}) {
  const classes: Record<string, string> = {
    slate: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    steel: 'bg-steel-50 text-steel-700 border-steel-200 dark:bg-steel-900/50 dark:text-steel-200 dark:border-steel-700',
    lime: 'bg-limeaccent-100 text-limeaccent-800 border-limeaccent-200 dark:bg-limeaccent-900/40 dark:text-limeaccent-300 dark:border-limeaccent-800',
    amber: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800',
    rose: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800',
    indigo: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-900/30 dark:text-sky-300 dark:border-sky-800',
  };
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${classes[tone]}`}>
      {label}
    </span>
  );
}

export function getStatusTone(status: string): 'slate' | 'steel' | 'lime' | 'amber' | 'rose' | 'indigo' {
  const s = status.toLowerCase();
  if (s.includes('complete') || s.includes('approved') || s.includes('dispatched') || s.includes('active') || s.includes('available') || s.includes('resolved') || s.includes('picked') || s.includes('packed')) return 'lime';
  if (s.includes('pending') || s.includes('receiving') || s.includes('staged') || s.includes('expected') || s.includes('scheduled') || s.includes('investigating') || s.includes('progress') || s.includes('ready')) return 'amber';
  if (s.includes('quarantine') || s.includes('damage') || s.includes('reject') || s.includes('cancel') || s.includes('backorder') || s.includes('exception') || s.includes('open') || s.includes('urgent') || s.includes('lost') || s.includes('full')) return 'rose';
  if (s.includes('allocat') || s.includes('reserved') || s.includes('staging') || s.includes('high') || s.includes('claimed')) return 'steel';
  if (s.includes('hold') || s.includes('return') || s.includes('maintenance')) return 'indigo';
  return 'slate';
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  if (!open) return null;
  const maxW = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-3xl',
    xl: 'max-w-5xl',
  }[size];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`w-full ${maxW} max-h-[90vh] flex flex-col rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900`}>
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} size="sm">
      <div className="flex items-start gap-3">
        <div className={`rounded-full p-2 ${danger ? 'bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-400' : 'bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-400'}`}>
          <AlertTriangle className="h-5 w-5" />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{message}</p>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button className={danger ? 'btn-danger' : 'btn-primary'} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </Modal>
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
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/50 px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900/40">
      <div className="mb-3 rounded-full bg-steel-50 p-3 text-steel-600 dark:bg-steel-900/40 dark:text-steel-300">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ToastContainer() {
  const toasts = useWarehouseStore((s) => s.toasts);
  const dismissToast = useWarehouseStore((s) => s.dismissToast);
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0 no-print">
      {toasts.map((t) => {
        const icon =
          t.type === 'success' ? <CheckCircle2 className="h-4 w-4 text-limeaccent-600 shrink-0" /> :
          t.type === 'error' ? <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" /> :
          t.type === 'warning' ? <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" /> :
          <Info className="h-4 w-4 text-steel-600 shrink-0" />;
        const border =
          t.type === 'success' ? 'border-limeaccent-300 dark:border-limeaccent-800' :
          t.type === 'error' ? 'border-rose-300 dark:border-rose-800' :
          t.type === 'warning' ? 'border-amber-300 dark:border-amber-800' :
          'border-steel-300 dark:border-steel-700';
        return (
          <div
            key={t.id}
            className={`flex items-start gap-2.5 rounded-xl border ${border} bg-white p-3.5 shadow-lg dark:bg-slate-900`}
          >
            {icon}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{t.title}</p>
              {t.description && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t.description}</p>}
            </div>
            <button onClick={() => dismissToast(t.id)} className="text-slate-400 hover:text-slate-600">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  const [imgError, setImgError] = React.useState(false);
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      {!imgError ? (
        <img
          src="/legendaryone-logo.png"
          alt="Legendary One Logo"
          onError={() => setImgError(true)}
          className="h-8 w-8 shrink-0 rounded-lg bg-white p-0.5 object-contain shadow-sm"
        />
      ) : (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-limeaccent-500 text-xs font-black text-steel-950">
          LO
        </div>
      )}
      {!compact && (
        <div className="min-w-0">
          <div className="truncate text-sm font-bold tracking-tight text-white">
            LEO <span className="text-limeaccent-400">WarehouseX</span>
          </div>
          <div className="truncate text-[10px] font-medium text-steel-200/80">
            Fulfilment &amp; Bin Control
          </div>
        </div>
      )}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">{title}</h1>
        {description && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Field({
  label,
  required,
  error,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </span>
      {children}
      {error && <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">{error}</span>}
      {!error && hint && <span className="mt-1 block text-[11px] text-slate-500 dark:text-slate-400">{hint}</span>}
    </label>
  );
}
