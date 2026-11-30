import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import * as React from "react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "rounded-control aria-invalid:border-destructive inline-flex min-w-0 shrink-0 items-center justify-center gap-2 border border-transparent text-center text-sm leading-snug font-semibold [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-primary-hover shadow-xs",
        destructive:
          "bg-destructive hover:bg-destructive/90 text-destructive-foreground",
        outline:
          "border-action-border bg-secondary text-secondary-foreground hover:bg-accent shadow-xs",
        secondary:
          "border-action-border bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost:
          "border-action-border hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "min-h-(--ui-size-control) px-4 py-2",
        xs: "min-h-6 gap-1 rounded-md px-2 py-1 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "min-h-9 gap-1.5 px-3 py-1.5",
        lg: "min-h-11 px-5 py-2.5",
        icon: "size-(--ui-size-control)",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-9",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

const Button = ({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) => {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
};

export { Button, buttonVariants };
