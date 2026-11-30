import type { ComponentProps, FormEvent } from "react";

import { Input } from "@/components/ui/input";

export const Field = ({
  label,
  ...props
}: ComponentProps<typeof Input> & { label: string }) => (
  <label className="field">
    {label}
    <Input {...props} />
  </label>
);

export const Select = ({
  label,
  children,
  ...props
}: ComponentProps<"select"> & { label: string }) => (
  <label className="field">
    {label}
    <select {...props}>{children}</select>
  </label>
);

export const formData = (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  return new FormData(event.currentTarget);
};
