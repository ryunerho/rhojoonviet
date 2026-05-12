import "server-only";

import ExcelJS from "exceljs";

import { SPENDING_CATEGORIES, type SpendingCategory } from "@/types/transactions";
import type { DbExcelRowError, DbExcelScope } from "@/types/db-excel";

export const TRANSACTION_EXCEL_COLUMNS = [
  "spent_date",
  "category",
  "amount_vnd",
  "amount_krw",
  "input_currency",
  "input_amount",
  "vnd_to_krw",
  "exchange_rate_status",
  "memo",
] as const;

export const MAX_TRANSACTION_EXCEL_FILE_SIZE_BYTES = 2 * 1024 * 1024;
export const MAX_TRANSACTION_EXCEL_IMPORT_ROWS = 5000;

type TransactionExcelColumn = (typeof TRANSACTION_EXCEL_COLUMNS)[number];

export type TransactionImportRow = {
  spent_date: string;
  category: SpendingCategory;
  amount_vnd: string;
  amount_krw: string;
  input_currency: "VND" | "KRW";
  input_amount: string;
  vnd_to_krw: string;
  exchange_rate_status: "정상" | "이상";
  memo: string | null;
};

export type TransactionExportRow = {
  spent_date: string;
  category: string;
  amount_vnd: string | number;
  amount_krw: string | number;
  input_currency: string;
  input_amount: string | number;
  vnd_to_krw: string | number;
  exchange_rate_status: string;
  memo: string | null;
};

export type TransactionImportParseResult = {
  totalRows: number;
  validRows: TransactionImportRow[];
  errors: DbExcelRowError[];
};

export async function createTransactionsWorkbookBuffer(rows: TransactionExportRow[]) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("transactions");

  worksheet.addRow([...TRANSACTION_EXCEL_COLUMNS]);
  rows.forEach((row) => {
    worksheet.addRow([
      row.spent_date,
      row.category,
      row.amount_vnd.toString(),
      row.amount_krw.toString(),
      row.input_currency,
      row.input_amount.toString(),
      row.vnd_to_krw.toString(),
      row.exchange_rate_status,
      row.memo ?? "",
    ]);
  });

  worksheet.columns = [
    { width: 12 },
    { width: 10 },
    { width: 14 },
    { width: 14 },
    { width: 16 },
    { width: 14 },
    { width: 14 },
    { width: 20 },
    { width: 24 },
  ];

  const buffer = await workbook.xlsx.writeBuffer();

  return Buffer.from(buffer);
}

export async function parseTransactionsWorkbook(
  arrayBuffer: ArrayBuffer,
  options: {
    scope: DbExcelScope;
    from: string | null;
    to: string | null;
  },
): Promise<TransactionImportParseResult> {
  const errors: DbExcelRowError[] = [];
  const workbook = new ExcelJS.Workbook();

  try {
    await workbook.xlsx.load(arrayBuffer);
  } catch {
    return {
      totalRows: 0,
      validRows: [],
      errors: [
        {
          row: null,
          column: null,
          message: "Excel 파일을 읽을 수 없습니다. .xlsx 파일인지 확인해 주세요.",
        },
      ],
    };
  }

  const worksheet = workbook.getWorksheet("transactions") ?? workbook.worksheets[0];

  if (!worksheet) {
    return {
      totalRows: 0,
      validRows: [],
      errors: [
        {
          row: null,
          column: null,
          message: "Excel 파일에 시트가 없습니다.",
        },
      ],
    };
  }

  const rows = readWorksheetRows(worksheet);

  if (rows.length === 0) {
    return {
      totalRows: 0,
      validRows: [],
      errors: [
        {
          row: null,
          column: null,
          message: "Excel 파일에 데이터가 없습니다.",
        },
      ],
    };
  }

  if (rows.length - 1 > MAX_TRANSACTION_EXCEL_IMPORT_ROWS) {
    return {
      totalRows: rows.length - 1,
      validRows: [],
      errors: [
        {
          row: null,
          column: null,
          message: `업로드 가능한 데이터 행 수는 최대 ${MAX_TRANSACTION_EXCEL_IMPORT_ROWS.toLocaleString("en-US")}행입니다.`,
        },
      ],
    };
  }

  const headerIndexes = buildHeaderIndexes(rows[0] ?? []);
  const missingColumns = TRANSACTION_EXCEL_COLUMNS.filter((column) => headerIndexes[column] === undefined);

  if (missingColumns.length > 0) {
    return {
      totalRows: 0,
      validRows: [],
      errors: missingColumns.map((column) => ({
        row: 1,
        column,
        message: `필수 컬럼 ${column}이 없습니다.`,
      })),
    };
  }

  const validRows: TransactionImportRow[] = [];
  let totalRows = 0;

  for (let index = 1; index < rows.length; index += 1) {
    const row = rows[index] ?? [];

    if (isEmptyRow(row)) {
      continue;
    }

    totalRows += 1;

    const rowNumber = index + 1;
    const parsed = parseTransactionRow(row, headerIndexes, rowNumber, options);
    errors.push(...parsed.errors);

    if (parsed.transaction) {
      validRows.push(parsed.transaction);
    }
  }

  if (totalRows === 0) {
    errors.push({
      row: null,
      column: null,
      message: "업로드할 거래 데이터가 없습니다.",
    });
  }

  return {
    totalRows,
    validRows,
    errors,
  };
}

export function isValidDateRange(from: string, to: string) {
  return isIsoDate(from) && isIsoDate(to) && from <= to;
}

function buildHeaderIndexes(headerRow: unknown[]) {
  const indexes: Partial<Record<TransactionExcelColumn, number>> = {};

  headerRow.forEach((cell, index) => {
    const name = stringifyCell(cell).trim().toLowerCase();

    if (TRANSACTION_EXCEL_COLUMNS.includes(name as TransactionExcelColumn)) {
      indexes[name as TransactionExcelColumn] = index;
    }
  });

  return indexes;
}

function readWorksheetRows(worksheet: ExcelJS.Worksheet) {
  const columnCount = Math.max(worksheet.actualColumnCount, TRANSACTION_EXCEL_COLUMNS.length);
  const rows: unknown[][] = [];

  for (let rowNumber = 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const values = Array.from({ length: columnCount }, (_, index) => row.getCell(index + 1).value ?? "");

    if (values.some((cell) => stringifyCell(cell).trim() !== "")) {
      rows.push(values);
    }
  }

  return rows;
}

function parseTransactionRow(
  row: unknown[],
  headerIndexes: Partial<Record<TransactionExcelColumn, number>>,
  rowNumber: number,
  options: {
    scope: DbExcelScope;
    from: string | null;
    to: string | null;
  },
) {
  const errors: DbExcelRowError[] = [];

  const spentDate = parseDateCell(getCell(row, headerIndexes.spent_date));
  const category = stringifyCell(getCell(row, headerIndexes.category)).trim();
  const amountVnd = parsePositiveNumericCell(getCell(row, headerIndexes.amount_vnd));
  const amountKrw = parsePositiveNumericCell(getCell(row, headerIndexes.amount_krw));
  const inputCurrency = stringifyCell(getCell(row, headerIndexes.input_currency)).trim().toUpperCase();
  const inputAmount = parsePositiveNumericCell(getCell(row, headerIndexes.input_amount));
  const vndToKrw = parsePositiveDecimalCell(getCell(row, headerIndexes.vnd_to_krw));
  const exchangeRateStatus = stringifyCell(getCell(row, headerIndexes.exchange_rate_status)).trim();
  const memo = stringifyCell(getCell(row, headerIndexes.memo)).trim() || null;

  if (!spentDate) {
    errors.push({
      row: rowNumber,
      column: "spent_date",
      message: "소비일자는 YYYY-MM-DD 형식이어야 합니다.",
    });
  } else if (options.scope === "range" && options.from && options.to && (spentDate < options.from || spentDate > options.to)) {
    errors.push({
      row: rowNumber,
      column: "spent_date",
      message: "지정한 기간 밖의 소비일자는 반영할 수 없습니다.",
    });
  }

  if (!SPENDING_CATEGORIES.includes(category as SpendingCategory)) {
    errors.push({
      row: rowNumber,
      column: "category",
      message: "카테고리는 식비, 생활, 유흥, 깨비, 주거, 기타 중 하나여야 합니다.",
    });
  }

  if (!amountVnd) {
    errors.push({
      row: rowNumber,
      column: "amount_vnd",
      message: "VND 금액은 0보다 큰 숫자여야 합니다.",
    });
  }

  if (!amountKrw) {
    errors.push({
      row: rowNumber,
      column: "amount_krw",
      message: "KRW 금액은 0보다 큰 숫자여야 합니다.",
    });
  }

  if (inputCurrency !== "VND" && inputCurrency !== "KRW") {
    errors.push({
      row: rowNumber,
      column: "input_currency",
      message: "입력 통화는 VND 또는 KRW여야 합니다.",
    });
  }

  if (!inputAmount) {
    errors.push({
      row: rowNumber,
      column: "input_amount",
      message: "입력 금액은 0보다 큰 숫자여야 합니다.",
    });
  }

  if (!vndToKrw) {
    errors.push({
      row: rowNumber,
      column: "vnd_to_krw",
      message: "저장 당시 환율은 0보다 큰 숫자이며 소수 8자리 이하여야 합니다.",
    });
  }

  if (exchangeRateStatus !== "정상" && exchangeRateStatus !== "이상") {
    errors.push({
      row: rowNumber,
      column: "exchange_rate_status",
      message: "환율 상태는 정상 또는 이상이어야 합니다.",
    });
  }

  if (inputCurrency === "VND" && inputAmount && amountVnd && inputAmount !== amountVnd) {
    errors.push({
      row: rowNumber,
      column: "input_amount",
      message: "입력 통화가 VND이면 입력 금액은 amount_vnd와 같아야 합니다.",
    });
  }

  if (inputCurrency === "KRW" && inputAmount && amountKrw && inputAmount !== amountKrw) {
    errors.push({
      row: rowNumber,
      column: "input_amount",
      message: "입력 통화가 KRW이면 입력 금액은 amount_krw와 같아야 합니다.",
    });
  }

  if (
    amountVnd &&
    amountKrw &&
    inputAmount &&
    vndToKrw &&
    (inputCurrency === "VND" || inputCurrency === "KRW")
  ) {
    const consistencyError = validateApproxConvertedTransactionAmounts({
      amountVnd,
      amountKrw,
      inputCurrency,
      inputAmount,
      vndToKrw,
    });

    if (consistencyError) {
      errors.push({
        row: rowNumber,
        column: "amount_krw",
        message: consistencyError,
      });
    }
  }

  if (errors.length > 0 || !spentDate || !amountVnd || !amountKrw || !inputAmount || !vndToKrw) {
    return {
      transaction: null,
      errors,
    };
  }

  return {
    transaction: {
      spent_date: spentDate,
      category: category as SpendingCategory,
      amount_vnd: amountVnd,
      amount_krw: amountKrw,
      input_currency: inputCurrency as "VND" | "KRW",
      input_amount: inputAmount,
      vnd_to_krw: vndToKrw,
      exchange_rate_status: exchangeRateStatus as "정상" | "이상",
      memo,
    },
    errors,
  };
}

function getCell(row: unknown[], index: number | undefined) {
  return index === undefined ? "" : row[index];
}

function isEmptyRow(row: unknown[]) {
  return row.every((cell) => stringifyCell(cell).trim() === "");
}

function stringifyCell(cell: unknown): string {
  if (cell === null || cell === undefined) {
    return "";
  }

  if (cell instanceof Date) {
    return formatDate(cell.getFullYear(), cell.getMonth() + 1, cell.getDate());
  }

  if (typeof cell === "object") {
    if ("text" in cell && typeof cell.text === "string") {
      return cell.text;
    }

    if ("result" in cell) {
      return stringifyCell(cell.result);
    }

    if ("richText" in cell && Array.isArray(cell.richText)) {
      return cell.richText.map((part) => stringifyCell(part?.text)).join("");
    }
  }

  return String(cell);
}

function parseDateCell(cell: unknown) {
  if (cell instanceof Date && !Number.isNaN(cell.getTime())) {
    return formatDate(cell.getFullYear(), cell.getMonth() + 1, cell.getDate());
  }

  if (typeof cell === "number") {
    const parsed = parseExcelSerialDate(cell);

    if (!parsed) {
      return null;
    }

    return parsed;
  }

  const value = stringifyCell(cell).trim();

  return isIsoDate(value) ? value : null;
}

function parseExcelSerialDate(value: number) {
  if (!Number.isInteger(value) || value <= 0) {
    return null;
  }

  const date = new Date(Date.UTC(1899, 11, 30));
  date.setUTCDate(date.getUTCDate() + value);

  return formatDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

type ApproxTransactionAmountInput = {
  amountVnd: string;
  amountKrw: string;
  inputCurrency: "VND" | "KRW";
  inputAmount: string;
  vndToKrw: string;
};

function validateApproxConvertedTransactionAmounts(input: ApproxTransactionAmountInput) {
  const amountVnd = Number(input.amountVnd);
  const amountKrw = Number(input.amountKrw);
  const inputAmount = Number(input.inputAmount);
  const vndToKrw = Number(input.vndToKrw);

  if (![amountVnd, amountKrw, inputAmount, vndToKrw].every((value) => Number.isFinite(value) && value > 0)) {
    return "금액과 환율 환산 결과를 확인해 주세요.";
  }

  if (input.inputCurrency === "VND") {
    const expectedKrw = inputAmount * vndToKrw;

    return roundToTenth(amountKrw) === roundToTenth(expectedKrw)
      ? null
      : `VND 금액과 환율로 계산한 KRW 금액이 일치하지 않습니다. 예상 KRW: ${formatRoundedTenth(expectedKrw)}`;
  }

  const expectedVnd = inputAmount / vndToKrw;

  return roundToTenth(amountVnd) === roundToTenth(expectedVnd)
    ? null
    : `KRW 금액과 환율로 계산한 VND 금액이 일치하지 않습니다. 예상 VND: ${formatRoundedTenth(expectedVnd)}`;
}

function roundToTenth(value: number) {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

function formatRoundedTenth(value: number) {
  return roundToTenth(value).toFixed(1).replace(/\.0$/, "");
}

function parsePositiveNumericCell(cell: unknown) {
  if (typeof cell === "number") {
    if (!Number.isFinite(cell) || cell <= 0) {
      return null;
    }

    return normalizePositiveNumericString(cell.toString());
  }

  return normalizePositiveNumericString(stringifyCell(cell).trim().replace(/,/g, ""));
}

function parsePositiveDecimalCell(cell: unknown) {
  if (typeof cell === "number") {
    if (!Number.isFinite(cell) || cell <= 0) {
      return null;
    }

    const fixed = cell.toFixed(8);

    return /^0\.0+$/.test(fixed) ? null : fixed.replace(/\.?0+$/, "");
  }

  const normalized = stringifyCell(cell).trim().replace(/,/g, "");

  if (!/^\d+(\.\d{1,8})?$/.test(normalized)) {
    return null;
  }

  const [integerPart, fractionPart] = normalized.split(".");
  const normalizedInteger = integerPart.replace(/^0+(?=\d)/, "");

  if (BigInt(normalizedInteger) === BigInt(0) && (!fractionPart || BigInt(fractionPart) === BigInt(0))) {
    return null;
  }

  return fractionPart ? `${normalizedInteger}.${fractionPart}` : normalizedInteger;
}

function normalizePositiveNumericString(value: string) {
  if (!/^\d+(\.\d+)?$/.test(value)) {
    return null;
  }

  const [integerPart, fractionPart] = value.split(".");
  const normalizedInteger = integerPart.replace(/^0+(?=\d)/, "") || "0";
  const normalizedFraction = fractionPart?.replace(/0+$/, "") ?? "";
  const hasPositiveInteger = BigInt(normalizedInteger) > BigInt(0);
  const hasPositiveFraction = /[1-9]/.test(normalizedFraction);

  if (!hasPositiveInteger && !hasPositiveFraction) {
    return null;
  }

  return normalizedFraction ? `${normalizedInteger}.${normalizedFraction}` : normalizedInteger;
}

function isIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function formatDate(year: number, month: number, day: number) {
  return `${year.toString().padStart(4, "0")}-${month.toString().padStart(2, "0")}-${day
    .toString()
    .padStart(2, "0")}`;
}
