"use client";

import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "quiet" | "danger";

const VARIANT_CLASSES: Record<Variant, string> = {
  primary:
    "bg-pine text-paper hover:bg-pine-deep border border-pine hover:border-pine-deep",
  secondary:
    "border border-stone/60 bg-transparent text-ink hover:border-bronze hover:text-pine-deep",
  quiet:
    "border border-transparent text-ink-soft hover:text-ink underline-offset-4 hover:underline",
  danger:
    "border border-transparent text-clay hover:border-clay/60",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

export default function Button({
  variant = "primary",
  className = "",
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center rounded-md px-5 py-2.5 font-sans text-sm tracking-wide transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${className}`}
      {...rest}
    />
  );
}
