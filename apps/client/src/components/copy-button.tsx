import { Check, Copy } from "lucide-react";

import { Status } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/use-action";

export const CopyButton = ({
  value,
  iconOnly = false,
  label,
}: {
  iconOnly?: boolean;
  value: string;
  label: string;
}) => {
  const action = useAction();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      throw new Error("Выделите текст и скопируйте его вручную.");
    }
  };
  const Icon = action.message ? Check : Copy;
  return (
    <div className="copy-action">
      <Button
        disabled={action.busy}
        onClick={() => {
          void action.run(copy, "Скопировано");
        }}
        aria-label={iconOnly ? label : undefined}
        title={iconOnly ? label : undefined}
        size={iconOnly ? "icon-xs" : "sm"}
        type="button"
        variant={iconOnly ? "ghost" : "outline"}
      >
        <Icon aria-hidden="true" />
        {!iconOnly && label}
      </Button>
      <Status error={action.error} message={action.message} />
    </div>
  );
};
