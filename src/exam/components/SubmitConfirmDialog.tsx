import { createPortal } from 'react-dom';
import { useEffect, type ReactNode } from 'react';
import { AlertTriangle, Send } from 'lucide-react';

/**
 * Large, centred "Submit entire test?" confirmation. Rendered on <body> so page animations
 * or transformed parents can never push it off-centre.
 */
export default function SubmitConfirmDialog({ message, warnings = [], confirmLabel = 'Yes, submit', onCancel, onConfirm }: {
  message: ReactNode;
  warnings?: ReactNode[];
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="codexam-theme exam-student fixed inset-0 z-[70] grid place-items-center bg-foreground/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="submit-test-title">
      <div className="exam-dialog w-full max-w-md rounded-2xl border bg-card p-6 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-accent/15">
          <AlertTriangle className="h-7 w-7 text-accent" />
        </div>
        <h2 id="submit-test-title" className="font-display text-xl font-bold">Submit entire test?</h2>
        <p className="mt-2 text-sm text-muted-foreground">{message}</p>
        {warnings.filter(Boolean).map((w, i) => (
          <p key={i} className="mt-3 rounded-xl bg-accent/10 px-3 py-2 text-sm font-medium text-accent">⚠ {w}</p>
        ))}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row">
          <button type="button" onClick={onCancel} autoFocus
            className="h-11 flex-1 rounded-xl bg-muted text-sm font-semibold text-foreground transition-colors hover:bg-muted/80">Cancel</button>
          <button type="button" onClick={onConfirm}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-destructive text-sm font-semibold text-destructive-foreground transition-all hover:opacity-90 active:scale-[0.98]">
            <Send className="h-4 w-4" /> {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
