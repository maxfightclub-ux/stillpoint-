"use client";

/** Accessible choice groups built on native inputs, styled as quiet cards. */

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

const chipShell = (selected: boolean, variant: "cards" | "chips") =>
  `flex cursor-pointer items-start gap-2.5 rounded-md border transition-colors duration-150 ${
    variant === "cards" ? "px-4 py-3" : "px-3.5 py-2"
  } ${
    selected
      ? "border-jade/70 bg-jade/[0.08]"
      : "border-line bg-paper hover:border-stone"
  }`;

const dotShell = (selected: boolean) =>
  `mt-[0.4rem] size-2 shrink-0 rounded-full border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-bronze ${
    selected ? "border-jade bg-jade" : "border-stone bg-transparent"
  }`;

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
          variant === "cards" ? "flex flex-col gap-2" : "flex flex-wrap gap-2"
        }
      >
        {options.map((option) => (
          <label
            key={option.value}
            className={chipShell(value === option.value, variant)}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="peer sr-only"
            />
            <span aria-hidden="true" className={dotShell(value === option.value)} />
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

interface CheckboxCardGroupProps<T extends string> {
  legend: string;
  options: readonly RadioOption<T>[];
  values: T[];
  onChange: (values: T[]) => void;
  error?: string;
}

/** Multi-select sibling of RadioCardGroup. */
export function CheckboxCardGroup<T extends string>({
  legend,
  options,
  values,
  onChange,
  error,
}: CheckboxCardGroupProps<T>) {
  const toggle = (value: T) => {
    onChange(
      values.includes(value)
        ? values.filter((v) => v !== value)
        : [...values, value],
    );
  };
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 font-sans text-sm font-medium text-ink">
        {legend}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const selected = values.includes(option.value);
          return (
            <label key={option.value} className={chipShell(selected, "chips")}>
              <input
                type="checkbox"
                value={option.value}
                checked={selected}
                onChange={() => toggle(option.value)}
                className="peer sr-only"
              />
              <span aria-hidden="true" className={dotShell(selected)} />
              <span className="font-sans text-sm text-ink">{option.label}</span>
            </label>
          );
        })}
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
  /** 1–5, "not-measured", or null while still unanswered. */
  value: number | "not-measured" | null;
  onChange: (value: number | "not-measured") => void;
  lowLabel: string;
  highLabel: string;
  /** Offer an explicit "Not measured" choice alongside the numbers. */
  allowNotMeasured?: boolean;
  error?: string;
}

/**
 * A 1–5 scale rendered as five labeled radio circles. It begins with nothing
 * selected — a rating is an answer, never an assumption.
 */
export function ScaleInput({
  legend,
  name,
  value,
  onChange,
  lowLabel,
  highLabel,
  allowNotMeasured = false,
  error,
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
                    ? "border-jade bg-pine text-snow"
                    : "border-line bg-paper text-ink-soft hover:border-stone"
                }`}
              >
                {n}
              </span>
              <span className="sr-only">{n} of 5</span>
            </label>
          ))}
        </div>
        <span className="font-sans text-xs text-stone">{highLabel}</span>
      </div>
      {allowNotMeasured && (
        <div className="mt-3 flex justify-center">
          <label className={chipShell(value === "not-measured", "chips")}>
            <input
              type="radio"
              name={name}
              value="not-measured"
              checked={value === "not-measured"}
              onChange={() => onChange("not-measured")}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className={dotShell(value === "not-measured")}
            />
            <span className="font-sans text-sm text-ink">Not measured</span>
          </label>
        </div>
      )}
      {error && (
        <p className="mt-2 text-center font-sans text-sm text-clay" role="status">
          {error}
        </p>
      )}
    </fieldset>
  );
}
