import { createCalculatorIcon } from "./_icons/calculator-icon";

export const size = {
  width: 64,
  height: 64,
};

export const contentType = "image/png";

export default function Icon() {
  return createCalculatorIcon({ fontSize: 42, size: 64 });
}
