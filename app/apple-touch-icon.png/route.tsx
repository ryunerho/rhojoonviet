import { createCalculatorIcon } from "../_icons/calculator-icon";

export const dynamic = "force-static";

export function GET() {
  return createCalculatorIcon({ fontSize: 118, size: 180 });
}
