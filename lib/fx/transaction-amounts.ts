import type { CurrencyCode } from "@/lib/fx/currency";
import { convertKrwToVnd, convertVndToKrw } from "@/lib/fx/money";

type TransactionAmountInput = {
  amountVnd: string;
  amountKrw: string;
  inputCurrency: CurrencyCode;
  inputAmount: string;
  vndToKrw: string;
};

export function validateConvertedTransactionAmounts(input: TransactionAmountInput) {
  try {
    if (input.inputCurrency === "VND") {
      const expectedKrw = convertVndToKrw(input.inputAmount, input.vndToKrw);

      return input.amountKrw === expectedKrw
        ? null
        : `VND 금액과 환율로 계산한 KRW 금액이 일치하지 않습니다. 예상 KRW: ${expectedKrw}`;
    }

    const expectedVnd = convertKrwToVnd(input.inputAmount, input.vndToKrw);

    return input.amountVnd === expectedVnd
      ? null
      : `KRW 금액과 환율로 계산한 VND 금액이 일치하지 않습니다. 예상 VND: ${expectedVnd}`;
  } catch {
    return "금액과 환율 환산 결과를 확인해 주세요.";
  }
}
