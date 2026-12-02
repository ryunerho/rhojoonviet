import type { CurrencyCode } from "@/lib/fx/currency";

type CurrencyToggleProps = {
  currency: CurrencyCode;
  options?: CurrencyCode[];
  activeClassName?: string;
  buttonClassName?: string;
  containerClassName?: string;
  inactiveClassName?: string;
  onChange: (currency: CurrencyCode) => void;
};

export function CurrencyToggle({
  currency,
  options = ["VND", "KRW"],
  activeClassName = "bg-[var(--surface)] text-[var(--accent-strong)]",
  buttonClassName = "min-h-11 min-w-11 rounded px-2 py-1.5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white",
  containerClassName = "grid grid-cols-2 rounded-md bg-white/15 p-1 text-xs font-semibold",
  inactiveClassName = "text-[var(--header-secondary)]",
  onChange,
}: CurrencyToggleProps) {
  return (
    <div className={`shrink-0 ${containerClassName}`}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={currency === option}
          onClick={() => onChange(option)}
          className={[
            buttonClassName,
            currency === option ? activeClassName : inactiveClassName,
          ].join(" ")}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
