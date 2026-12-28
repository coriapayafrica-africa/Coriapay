import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useCoriapay } from '../../context/CoriapayContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useCoriapay();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2.5rem)]">
      {toasts.map((toast) => {
        const icon =
          toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#27AE60] shrink-0 mt-0.5" />
          ) : toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-[#F28C28] shrink-0 mt-0.5" />
          );
        const border =
          toast.type === 'success'
            ? 'border-emerald-200 dark:border-emerald-800'
            : toast.type === 'error'
            ? 'border-rose-200 dark:border-rose-800'
            : 'border-amber-200 dark:border-amber-800';
        return (
          <div
            key={toast.id}
            role="status"
            className={`flex items-start gap-2.5 bg-white dark:bg-[#12221B] border ${border} rounded-xl p-3.5 shadow-lg text-sm text-[#202B25] dark:text-[#EDF4F0]`}
          >
            {icon}
            <p className="flex-1 leading-snug">{toast.text}</p>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="text-[#607368] hover:text-[#123D2B] dark:hover:text-white cursor-pointer"
              aria-label="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
