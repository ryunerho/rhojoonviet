"use client";

import { useMemo, useState } from "react";

import { TRANSACTIONS_SYNCED_EVENT } from "@/components/pwa/pwa-provider";
import type { StatusMessageTone } from "@/components/ui/status-message";
import {
  commitTransactionsExcel,
  downloadTransactionsExcel,
  EXCEL_COMMIT_FAILED_MESSAGE,
  EXCEL_DOWNLOAD_FAILED_MESSAGE,
  EXCEL_PREVIEW_FAILED_MESSAGE,
  previewTransactionsExcel,
} from "@/lib/client/db-excel-gateway";
import { invalidateMonthlyTransactionsCache } from "@/lib/client/transaction-cache";
import type { CurrencyCode } from "@/lib/fx/currency";
import type { DbExcelPreviewResponse, DbExcelScope } from "@/types/db-excel";

// 설정 탭 Excel controller (Task 93). 기간·파일·미리보기·반영 확인과 세 요청의 진행 상태·결과 문구를 맡는다.
// Excel 반영은 미리보기 → 서명 토큰 → 사용자 확인 후 기간 교체다. 오류가 있는 파일은 서버가 반영하지 않는다.

export type DatabaseStatus =
  | { type: "idle"; message: "" }
  | { type: StatusMessageTone; message: string };

const IDLE: DatabaseStatus = { type: "idle", message: "" };
const MAX_UPLOAD_FILE_SIZE_BYTES = 2 * 1024 * 1024;
const FILE_TOO_LARGE_MESSAGE = "Excel 파일 크기는 최대 2MB까지 업로드할 수 있습니다.";
const FILE_REQUIRED_MESSAGE = "업로드할 Excel 파일을 선택해 주세요.";

export const today = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");

  return `${year}-${month}-${day}`;
};

export const firstDayOfMonth = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");

  return `${year}-${month}-01`;
};

type UseTransactionsExcelOptions = {
  selectedCurrency: CurrencyCode;
  /** 반영이 끝났다(건수를 못 읽은 경우 포함). 화면이 검색 결과를 다시 읽는다. */
  onCommitted: () => Promise<void> | void;
};

export function useTransactionsExcel({ selectedCurrency, onCommitted }: UseTransactionsExcelOptions) {
  const [currencyForView, setCurrencyForView] = useState(selectedCurrency);
  const [scope, setScope] = useState<DbExcelScope>("all");
  const [from, setFrom] = useState(firstDayOfMonth);
  const [to, setTo] = useState(today);
  // 화면을 연 시점의 기본 기간. 자정을 넘겨도 "기간을 바꿨다"로 보지 않도록 현재 날짜가 아니라 이 값과 비교한다.
  const [initialRange] = useState(() => ({ from, to }));
  const rangeChanged = from !== initialRange.from || to !== initialRange.to;
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<DbExcelPreviewResponse | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [status, setStatus] = useState<DatabaseStatus>(IDLE);
  const [fileInputError, setFileInputError] = useState("");

  // 통화는 계산 탭에서 바뀐다. 바뀌면 이전 통화 기준의 미리보기를 비운다.
  if (currencyForView !== selectedCurrency) {
    setCurrencyForView(selectedCurrency);
    setPreview(null);
    setConfirmed(false);
    setStatus(IDLE);
  }

  const rangeError = useMemo(() => {
    if (scope === "all") return "";
    if (!from || !to) return "시작일과 종료일을 선택해 주세요.";
    if (from > to) return "시작일은 종료일보다 늦을 수 없습니다.";
    return "";
  }, [from, scope, to]);

  const canCommit = Boolean(preview?.canCommit && preview.previewToken && file && confirmed && !committing);
  const visibleFileInputError = Boolean(fileInputError && fileInputError === status.message);

  function resetPreview() {
    setPreview(null);
    setConfirmed(false);
    setStatus(IDLE);
  }

  function handleScopeChange(nextScope: DbExcelScope) {
    setScope(nextScope);
    resetPreview();
  }

  function handleFileChange(nextFile: File | null) {
    setFileInputError("");
    if (nextFile && nextFile.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
      setFile(null);
      resetPreview();
      setStatus({ type: "error", message: FILE_TOO_LARGE_MESSAGE });
      setFileInputError(FILE_TOO_LARGE_MESSAGE);
      return;
    }

    setFile(nextFile);
    resetPreview();
  }

  function buildUploadFormData(uploadFile: File, previewToken?: string | null) {
    const formData = new FormData();
    formData.set("scope", scope);
    formData.set("currency", selectedCurrency);

    if (scope === "range") {
      formData.set("from", from);
      formData.set("to", to);
    }

    formData.set("file", uploadFile);

    if (previewToken) {
      formData.set("preview_token", previewToken);
    }

    return formData;
  }

  async function handleDownload() {
    setStatus(IDLE);

    if (rangeError) {
      setStatus({ type: "error", message: rangeError });
      return;
    }

    setDownloading(true);

    try {
      const params = new URLSearchParams({ scope });
      params.set("currency", selectedCurrency);

      if (scope === "range") {
        params.set("from", from);
        params.set("to", to);
      }

      const result = await downloadTransactionsExcel(params);

      if (result.kind !== "ok") {
        setStatus({ type: "error", message: result.message });
        return;
      }

      const url = URL.createObjectURL(result.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = scope === "all" ? `transactions-${selectedCurrency}-all.xlsx` : `transactions-${selectedCurrency}-${from}_${to}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      setStatus({ type: "success", message: "Excel 다운로드를 시작했습니다." });
    } catch {
      setStatus({ type: "error", message: EXCEL_DOWNLOAD_FAILED_MESSAGE });
    } finally {
      setDownloading(false);
    }
  }

  async function handlePreview() {
    setStatus(IDLE);
    setConfirmed(false);

    if (rangeError) {
      setStatus({ type: "error", message: rangeError });
      return;
    }

    if (!file) {
      setStatus({ type: "error", message: FILE_REQUIRED_MESSAGE });
      setFileInputError(FILE_REQUIRED_MESSAGE);
      return;
    }

    setPreviewing(true);

    try {
      const result = await previewTransactionsExcel(buildUploadFormData(file));

      if (result.kind !== "ok") {
        setPreview(null);
        setStatus({ type: "error", message: result.message });
        return;
      }

      setPreview(result.preview);
      setStatus({
        type: result.preview.canCommit ? "success" : "info",
        message: result.preview.errors.length > 0 ? "업로드 파일에서 오류를 확인했습니다." : "미리보기가 준비되었습니다.",
      });
    } catch {
      setPreview(null);
      setStatus({ type: "error", message: EXCEL_PREVIEW_FAILED_MESSAGE });
    } finally {
      setPreviewing(false);
    }
  }

  async function handleCommit() {
    if (!file || !preview) return;

    setStatus(IDLE);
    setCommitting(true);

    try {
      const result = await commitTransactionsExcel(buildUploadFormData(file, preview.previewToken));

      if (result.kind === "rejected") {
        setStatus({ type: "error", message: result.message });
        return;
      }

      // 반영됐거나(ok) 반영 여부를 모른다(unknown). 어느 쪽이든 달력·분석이 서버 값을 다시 읽게 한다.
      invalidateMonthlyTransactionsCache();
      window.dispatchEvent(new CustomEvent(TRANSACTIONS_SYNCED_EVENT));

      if (result.kind === "unknown") {
        // 미리보기는 남겨 다시 누를 수 있다. 서버가 기존 건수를 확인하므로 두 번 들어가지 않는다.
        setStatus({ type: "error", message: result.message });
        return;
      }

      setStatus({
        type: "success",
        message: result.result
          ? `반영 완료: 기존 ${result.result.deletedRows}건 삭제, 신규 ${result.result.insertedRows}건 삽입`
          : "반영했습니다.",
      });
      setPreview(null);
      setConfirmed(false);
      // 이미 반영된 뒤다. 검색 갱신이 실패해도 반영 실패로 바꾸지 않는다(검색 hook이 자기 문구를 보여준다).
      await Promise.resolve(onCommitted()).catch(() => undefined);
    } catch {
      setStatus({ type: "error", message: EXCEL_COMMIT_FAILED_MESSAGE });
    } finally {
      setCommitting(false);
    }
  }

  return {
    scope,
    from,
    to,
    setFrom,
    setTo,
    rangeChanged,
    file,
    preview,
    confirmed,
    setConfirmed,
    downloading,
    previewing,
    committing,
    status,
    rangeError,
    canCommit,
    visibleFileInputError,
    resetPreview,
    handleScopeChange,
    handleFileChange,
    handleDownload,
    handlePreview,
    handleCommit,
  };
}
