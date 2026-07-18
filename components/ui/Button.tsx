"use client";

import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "quiet" | "danger";

const VARIANT_CLASSES: Record<Variant, string> = {
  primary:
    "bg-gradient-to-b from-pine to-pine-deep text-snow border border-pine/80 shadow-md shadow-black/25 hover:from-pine-deep hover:to-pine-deep hover:border-pine-deep active:translate-y-px",
  secondary:
    "border border-stone/60 bg-transparent text-ink hover:border-bronze hover:text-jade",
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
