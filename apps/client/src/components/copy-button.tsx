import { Icon } from "@client/components/icon";

import { Status } from "@/components/feedback";
import { useAction } from "@/lib/use-action";

export const CopyButton = ({
  value,
  iconOnly = false,
  label,
  className = iconOnly ? "icon-btn" : "btn btn--outline btn--sm",
}: {
  className?: string;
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
  return (
    <div className="copy-action">
      <button
        aria-label={iconOnly ? label : undefined}
        className={className}
        disabled={action.busy}
        onClick={() => {
          void action.run(copy, "Скопировано");
        }}
        title={iconOnly ? label : undefined}
        type="button"
      >
        {iconOnly ? <Icon name="copy" size={15} /> : label}
      </button>
      <Status error={action.error} message={action.message} />
    </div>
  );
};
