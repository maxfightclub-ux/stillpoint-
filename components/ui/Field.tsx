"use client";

/** Labeled text inputs with consistent error and hint presentation. */

import type { ChangeEvent } from "react";

interface CommonProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Quiet guidance shown beneath the label. */
  description?: string;
  /** Error line; presence marks the field invalid. */
  error?: string;
  /** Follow-up question shown beneath the error. */
  errorHint?: string;
  placeholder?: string;
  required?: boolean;
  onBlur?: () => void;
}

function FieldShell({
  id,
  label,
  description,
  error,
  errorHint,
  required,
  children,
}: Pick<
  CommonProps,
  "id" | "label" | "description" | "error" | "errorHint" | "required"
> & {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-sans text-sm font-medium text-ink">
        {label}
        {required && (
          <span className="text-clay" aria-hidden="true">
            {" "}
            *
          </span>
        )}
      </label>
      {description && (
        <p id={`${id}-description`} className="text-sm text-ink-soft">
          {description}
        </p>
      )}
      {children}
      {error && (
        <div id={`${id}-error`} className="mt-0.5">
          <p className="font-sans text-sm text-clay">{error}</p>
          {errorHint && <p className="text-sm italic text-ink-soft">{errorHint}</p>}
        </div>
      )}
    </div>
  );
}

const INPUT_CLASSES =
  "w-full rounded-md border border-line bg-paper px-3 py-2 text-base text-ink placeholder:text-stone aria-[invalid=true]:border-clay";

function describedBy(id: string, hasDescription: boolean, hasError: boolean) {
  const ids = [
    hasDescription ? `${id}-description` : null,
    hasError ? `${id}-error` : null,
  ].filter(Boolean);
  return ids.length > 0 ? ids.join(" ") : undefined;
}

export function TextField(props: CommonProps & { type?: string }) {
  const { id, value, onChange, placeholder, onBlur, type = "text" } = props;
  return (
    <FieldShell {...props}>
      <input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
        onBlur={onBlur}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={describedBy(id, !!props.description, !!props.error)}
        className={INPUT_CLASSES}
      />
    </FieldShell>
  );
}

export function TextAreaField(props: CommonProps & { rows?: number }) {
  const { id, value, onChange, placeholder, onBlur, rows = 3 } = props;
  return (
    <FieldShell {...props}>
      <textarea
        id={id}
        value={value}
        rows={rows}
        placeholder={placeholder}
        onChange={(e: ChangeEvent<HTMLTextAreaElement>) =>
          onChange(e.target.value)
        }
        onBlur={onBlur}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={describedBy(id, !!props.description, !!props.error)}
        className={`${INPUT_CLASSES} resize-y`}
      />
    </FieldShell>
  );
}
