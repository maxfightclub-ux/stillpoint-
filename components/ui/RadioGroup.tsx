"use client";

/** Accessible radio groups built on native inputs, styled as quiet cards. */

export interface RadioOption<T extends string> {
  value: T;
  label: string;
  description?: string;
}

interface RadioCardGroupProps<T extends string> {
  legend: string;
  name: string;
  options: readonly RadioOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  /** Layout density: cards stack; chips flow inline. */
  variant?: "cards" | "chips";
  error?: string;
}

export function RadioCardGroup<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  variant = "chips",
  error,
}: RadioCardGroupProps<T>) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 font-sans text-sm font-medium text-ink">
        {legend}
      </legend>
      <div
        className={
          variant === "cards"
            ? "flex flex-col gap-2"
            : "flex flex-wrap gap-2"
        }
      >
        {options.map((option) => (
          <label
            key={option.value}
            className={`flex cursor-pointer items-start gap-2.5 rounded-md border transition-colors duration-150 ${
              variant === "cards" ? "px-4 py-3" : "px-3.5 py-2"
            } ${
              value === option.value
                ? "border-pine bg-pine/[0.06]"
                : "border-line bg-paper hover:border-stone"
            }`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className={`mt-[0.4rem] size-2 shrink-0 rounded-full border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-bronze ${
                value === option.value
                  ? "border-pine bg-pine"
                  : "border-stone bg-transparent"
              }`}
            />
            <span className="flex flex-col">
              <span className="font-sans text-sm text-ink">{option.label}</span>
              {option.description && (
                <span className="mt-0.5 text-sm text-ink-soft">
                  {option.description}
                </span>
              )}
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p className="font-sans text-sm text-clay" role="status">
          {error}
        </p>
      )}
    </fieldset>
  );
}

interface ScaleInputProps {
  legend: string;
  name: string;
  value: number;
  onChange: (value: number) => void;
  lowLabel: string;
  highLabel: string;
}

/** A 1–5 scale rendered as five labeled radio circles. */
export function ScaleInput({
  legend,
  name,
  value,
  onChange,
  lowLabel,
  highLabel,
}: ScaleInputProps) {
  return (
    <fieldset>
      <legend className="mb-1.5 font-sans text-sm font-medium text-ink">
        {legend}
      </legend>
      <div className="flex items-center gap-2">
        <span className="font-sans text-xs text-stone">{lowLabel}</span>
        <div className="flex gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer">
              <input
                type="radio"
                name={name}
                value={n}
                checked={value === n}
                onChange={() => onChange(n)}
                className="peer sr-only"
              />
              <span
                className={`flex size-9 items-center justify-center rounded-full border font-sans text-sm transition-colors duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-bronze ${
                  value === n
                    ? "border-pine bg-pine text-paper"
                    : "border-line bg-paper text-ink-soft hover:border-stone"
                }`}
              >
                {n}
              </span>
              <span className="sr-only">
                {n} of 5
              </span>
            </label>
          ))}
        </div>
        <span className="font-sans text-xs text-stone">{highLabel}</span>
      </div>
    </fieldset>
  );
}
