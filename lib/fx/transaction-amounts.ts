import { sanitizeCurrencyAmount, type CurrencyCode } from "@/lib/fx/currency";
import { convertCurrencyToKrw, convertKrwToVnd, convertVndToKrw } from "@/lib/fx/money";

type TransactionAmountInput = {
  amountVnd: string;
  amountKrw: string;
  inputCurrency: CurrencyCode;
  inputAmount: string;
  inputToKrw?: string;
  vndToKrw: string;
};

// 거래 저장용 KRW·VND 금액. VND로 입력한 금액은 KRW를 거쳐 되돌리면 반올림 때문에 달라지므로 입력값을 그대로 쓴다.
export function calculateTransactionAmounts(
  inputAmount: string,
  inputCurrency: CurrencyCode,
  inputToKrw: string,
  vndToKrw: string,
) {
  const amountKrw = convertCurrencyToKrw(inputAmount, inputCurrency, inputToKrw);

  if (!amountKrw) {
    return { amountVnd: "", amountKrw: "" };
  }

  if (inputCurrency === "VND") {
    return { amountVnd: normalizeIntegerAmount(inputAmount) ?? "", amountKrw };
  }

  return { amountVnd: convertKrwToVnd(amountKrw, vndToKrw), amountKrw };
}

export function validateConvertedTransactionAmounts(input: TransactionAmountInput) {
  try {
    if (input.inputCurrency === "VND") {
      // 옛 거래(input_to_krw 없음)는 vnd_to_krw로 KRW를 계산했다.
      const expectedKrw = input.inputToKrw
        ? convertCurrencyToKrw(input.inputAmount, "VND", input.inputToKrw)
        : convertVndToKrw(input.inputAmount, input.vndToKrw);

      if (input.amountKrw !== expectedKrw) {
        return `VND 금액과 환율로 계산한 KRW 금액이 일치하지 않습니다. 예상 KRW: ${expectedKrw}`;
      }

      // amount_vnd는 입력값이 기준이다. 2026-10-14~11-02 저장분은 KRW 왕복값이라 그 값도 인정한다(D-014: 재계산하지 않음).
      const inputVnd = normalizeIntegerAmount(input.inputAmount);
      const legacyRoundTripVnd = convertKrwToVnd(input.amountKrw, input.vndToKrw);
      return input.amountVnd === inputVnd || input.amountVnd === legacyRoundTripVnd
        ? null
        : `VND 금액이 입력 금액과 일치하지 않습니다. 예상 VND: ${inputVnd}`;
    }

    if (input.inputToKrw) {
      const expectedKrw = convertCurrencyToKrw(input.inputAmount, input.inputCurrency, input.inputToKrw);
      if (input.amountKrw !== expectedKrw) {
        return `${input.inputCurrency} 금액과 환율로 계산한 KRW 금액이 일치하지 않습니다. 예상 KRW: ${expectedKrw}`;
      }
      const expectedVnd = convertKrwToVnd(input.amountKrw, input.vndToKrw);
      return input.amountVnd === expectedVnd
        ? null
        : `KRW 금액과 환율로 계산한 VND 금액이 일치하지 않습니다. 예상 VND: ${expectedVnd}`;
    }

    const expectedVnd = convertKrwToVnd(input.inputAmount, input.vndToKrw);

    return input.amountVnd === expectedVnd
      ? null
      : `KRW 금액과 환율로 계산한 VND 금액이 일치하지 않습니다. 예상 VND: ${expectedVnd}`;
  } catch {
    return "금액과 환율 환산 결과를 확인해 주세요.";
  }
}

function normalizeIntegerAmount(value: string) {
  const sanitized = sanitizeCurrencyAmount(value, "VND");
  return /^\d+$/.test(sanitized) ? BigInt(sanitized).toString() : null;
}
