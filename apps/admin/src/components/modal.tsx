import { useEffect, useId, useRef } from "react";
import type { ReactNode, SyntheticEvent } from "react";

import { Button } from "@/components/ui/button";

export const closeModal = async (
  dialog: HTMLDialogElement | null,
  reason: "submitted" | "dismissed" = "submitted"
) => {
  if (!dialog?.open || Object.hasOwn(dialog.dataset, "closing")) {
    return;
  }
  // Keep the native dialog in the top layer until its exit animation finishes.
  dialog.dataset.closing = reason;
  await Promise.allSettled(
    dialog.getAnimations().map((animation) => animation.finished)
  );
  dialog.close();
};

const blockClosingInteraction = (event: SyntheticEvent<HTMLDialogElement>) => {
  if (Object.hasOwn(event.currentTarget.dataset, "closing")) {
    event.preventDefault();
    event.stopPropagation();
  }
};

export const Modal = ({
  title,
  children,
  close,
  action,
  busy = false,
  cancelLabel = "Закрыть",
  className,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  action?: ReactNode;
  busy?: boolean;
  cancelLabel?: string;
  className?: string;
}) => {
  const element = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = element.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
    };
  }, []);

  const dismiss = () => {
    if (!busy) {
      void closeModal(element.current, "dismissed");
    }
  };

  return (
    <dialog
      aria-labelledby={titleId}
      className={className ? `modal ${className}` : "modal"}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      onClickCapture={blockClosingInteraction}
      onClose={(event) => {
        if (
          !event.currentTarget.open &&
          event.currentTarget.dataset.closing !== "submitted"
        ) {
          close();
        }
      }}
      onSubmitCapture={blockClosingInteraction}
      ref={element}
    >
      <h2 id={titleId}>{title}</h2>
      {children}
      <footer>
        <Button
          aria-disabled={busy || undefined}
          onClick={dismiss}
          type="button"
          variant="outline"
        >
          {cancelLabel}
        </Button>
        {action}
      </footer>
    </dialog>
  );
};
