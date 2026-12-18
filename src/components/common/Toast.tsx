interface ToastProps {
  message: string;
}

export function Toast({ message }: ToastProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-5 right-5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2.5 rounded-xl text-xs font-medium shadow-lg transition-all duration-200 z-50 pointer-events-none ${
        message ? 'translate-y-0 opacity-100' : 'translate-y-20 opacity-0'
      }`}
    >
      {message}
    </div>
  );
}
