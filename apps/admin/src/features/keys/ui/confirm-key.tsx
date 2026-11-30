import { LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";

import { Status } from "@/components/feedback";
import { Modal } from "@/components/modal";
import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/use-action";

export const ConfirmKey = ({
  title,
  children,
  submitLabel,
  close,
  confirm,
  destructive = false,
}: {
  title: string;
  children: ReactNode;
  submitLabel: string;
  close: () => void;
  confirm: (dialog: HTMLDialogElement | null) => Promise<void>;
  destructive?: boolean;
}) => {
  const action = useAction();
  return (
    <Modal
      action={
        <Button
          aria-disabled={action.busy || undefined}
          onClick={(event) => {
            if (!action.busy) {
              const dialog = event.currentTarget.closest("dialog");
              void action.run(() => confirm(dialog));
            }
          }}
          type="button"
          variant={destructive ? "destructive" : "default"}
        >
          {action.busy && (
            <LoaderCircle aria-hidden="true" className="keys-spinner" />
          )}
          {submitLabel}
        </Button>
      }
      busy={action.busy}
      cancelLabel="Отменить"
      className="keys-dialog"
      close={close}
      title={title}
    >
      <p className="keys-caption">{children}</p>
      <Status
        error={action.error}
        message={action.busy ? "Выполняем запрос…" : undefined}
      />
    </Modal>
  );
};
