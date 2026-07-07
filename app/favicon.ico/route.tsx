import { createCalculatorIcon } from "../_icons/calculator-icon";

export const dynamic = "force-static";

export function GET() {
  return createCalculatorIcon({ fontSize: 42, size: 64 });
}
