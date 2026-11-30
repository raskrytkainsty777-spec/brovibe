import * as React from "react";

import { cn } from "@/lib/utils";

const Input = ({
  className,
  type,
  ...props
}: React.ComponentProps<"input">) => (
  <input
    type={type}
    data-slot="input"
    className={cn(
      "selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground",
      className
    )}
    {...props}
  />
);

export { Input };
