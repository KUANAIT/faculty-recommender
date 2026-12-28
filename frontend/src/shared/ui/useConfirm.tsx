import { useCallback, useState, type ReactNode } from "react";
import { Button } from "./Button";
import { Modal } from "./Modal";

export interface ConfirmOptions {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  /** Destructive action: red button, and the keyboard focus starts on Cancel. */
  danger?: boolean;
}

/**
 * Replacement for window.confirm in the style of the application.
 * `confirm(options)` resolves to true or false; render `dialog` once in the component.
 */
export function useConfirm() {
  const [pending, setPending] = useState<
    (ConfirmOptions & { resolve: (confirmed: boolean) => void }) | null
  >(null);

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => setPending({ ...options, resolve })),
    [],
  );

  const answer = (confirmed: boolean) => {
    pending?.resolve(confirmed);
    setPending(null);
  };

  const dialog = pending && (
    <Modal open size="sm" title={pending.title} onClose={() => answer(false)}>
      <p className="text-sm leading-6 text-slate-600">{pending.message}</p>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="secondary" autoFocus={pending.danger} onClick={() => answer(false)}>
          Cancel
        </Button>
        <Button
          variant={pending.danger ? "danger" : "primary"}
          autoFocus={!pending.danger}
          onClick={() => answer(true)}
        >
          {pending.confirmLabel}
        </Button>
      </div>
    </Modal>
  );

  return { confirm, dialog };
}
