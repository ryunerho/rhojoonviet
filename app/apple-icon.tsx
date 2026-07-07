import { createCalculatorIcon } from "./_icons/calculator-icon";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return createCalculatorIcon({ fontSize: 118, size: 180 });
}
