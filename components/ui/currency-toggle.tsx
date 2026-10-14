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
  activeClassName = "bg-white text-[var(--accent-strong)]",
  buttonClassName = "min-h-11 min-w-11 rounded px-2 py-1.5",
  containerClassName = "grid grid-cols-2 rounded-md bg-white/15 p-1 text-xs font-semibold",
  inactiveClassName = "text-white/80",
  onChange,
}: CurrencyToggleProps) {
  return (
    <div className={`shrink-0 ${containerClassName}`}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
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
