import { formatCurrencyAmount, type CurrencyCode } from "@/lib/fx/currency";

export function formatFullAmount(value: string, currency: CurrencyCode) {
  return formatCurrencyAmount(value, currency);
}
