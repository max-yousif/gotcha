import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from './ui';

interface ConfirmOptions {
  /** Tekst op de bevestigknop, bv. "Opnieuw trekken". */
  confirmLabel?: string;
  /** Rode knop voor iets dat je niet kan terugdraaien. */
  danger?: boolean;
}

type Confirm = (message: ReactNode, options?: ConfirmOptions) => Promise<boolean>;

// Zonder provider (bv. in tests): het gewone browservenster.
const ConfirmContext = createContext<Confirm>((message) => Promise.resolve(window.confirm(String(message))));

/** Vraagt een bevestiging in een eigen venster: `if (await confirm('Zeker?')) ...` */
export const useConfirm = () => useContext(ConfirmContext);

interface Pending extends ConfirmOptions {
  message: ReactNode;
  resolve: (ok: boolean) => void;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);

  const confirm = useCallback<Confirm>((message, options) => new Promise((resolve) => setPending({ message, resolve, ...options })), []);

  const close = (ok: boolean) => {
    pending?.resolve(ok);
    setPending(null);
  };

  useEffect(() => {
    confirmButton.current?.focus();
  }, [pending]);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending && (
        <div
          className="app fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/40 p-4 sm:items-center"
          role="alertdialog"
          aria-modal="true"
          onKeyDown={(e) => e.key === 'Escape' && close(false)}
          onClick={(e) => e.target === e.currentTarget && close(false)}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="text-slate-800">{pending.message}</div>
            <div className="mt-5 flex justify-end gap-2">
              <Button onClick={() => close(false)}>Annuleren</Button>
              <Button
                ref={confirmButton}
                variant={pending.danger ? 'dangerSolid' : 'primary'}
                onClick={() => close(true)}
              >
                {pending.confirmLabel ?? 'OK'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}
