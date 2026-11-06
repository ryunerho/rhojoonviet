"use client";

import { useRef, useState } from "react";

import type { StatusMessageTone } from "@/components/ui/status-message";
import {
  deleteElectricReading,
  ELECTRIC_DELETE_FAILED_MESSAGE,
  ELECTRIC_EDIT_FAILED_MESSAGE,
  ELECTRIC_SAVE_FAILED_MESSAGE,
  ELECTRICITY_RATE_SAVE_FAILED_MESSAGE,
  saveElectricityRate,
  saveElectricReading,
  updateElectricReading,
  type ElectricExistingReading,
  type ElectricReadingDraft,
} from "@/lib/client/electric-save-gateway";
import type { CurrencyCode } from "@/lib/fx/currency";
import type { RateSnapshot } from "@/lib/client/rate-keeper";
import type { ElectricMeterReading, ElectricReadingsResponse } from "@/types/electric";

// 전기 화면 controller (Task 92). 쓰기 4곳의 진행 상태·결과 문구·교체 확인을 맡는다.
// 화면은 입력값과 표시만 갖고, 저장이 끝나면 아래 콜백으로 입력칸·선택을 비운다.

export type ElectricSaveState =
  | { type: "idle"; message: "" }
  | { type: StatusMessageTone; message: string };

export type ElectricPendingReplacement = {
  draft: ElectricReadingDraft;
  existingReading: ElectricExistingReading;
};

export type ElectricSaveCompleteAction = "saved" | "updated" | "deleted";

type ElectricMonthQuery = {
  update: (month: ElectricReadingsResponse) => void;
  reload: () => Promise<void>;
};

type UseElectricMutationsOptions = {
  electricQuery: ElectricMonthQuery;
  ratesForSaving: () => Promise<RateSnapshot | null>;
  /** 단가를 저장했다. 화면이 단가 수정 상태를 닫는다. */
  onRateSaved: () => void;
  /** 새 기록을 저장(또는 같은 날 교체)했다. 화면이 계량기 입력칸을 비운다. */
  onReadingSaved: () => void;
  /** 기록이 바뀌었다(저장·수정·삭제). 화면이 목록 선택·수정 폼을 닫는다. */
  onReadingsChanged: () => void;
};

const IDLE: ElectricSaveState = { type: "idle", message: "" };

export function useElectricMutations({
  electricQuery,
  ratesForSaving,
  onRateSaved,
  onReadingSaved,
  onReadingsChanged,
}: UseElectricMutationsOptions) {
  const [saving, setSaving] = useState(false);
  const [rateSaving, setRateSaving] = useState(false);
  const [mutatingId, setMutatingId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<ElectricSaveState>(IDLE);
  const [saveCompleteAction, setSaveCompleteAction] = useState<ElectricSaveCompleteAction | null>(null);
  const [pendingReplacement, setPendingReplacement] = useState<ElectricPendingReplacement | null>(null);
  // 수정 폼은 목록 아래쪽에 있어 위쪽 상태 문구가 보이지 않는다. 수정 결과(날짜 중복·오류)는 팝업으로 알린다.
  const [editNotice, setEditNotice] = useState<{ title: string; description: string } | null>(null);
  // 같은 렌더 안의 두 번째 탭도 막는다(state는 다음 렌더에 반영된다).
  const mutationPendingRef = useRef(false);

  // 응답 본문이 없으면(2xx) 화면에 넣을 값이 없으니 전기 기록을 다시 불러온다.
  // 이미 저장된 뒤라 다시 불러오기가 실패해도 저장 실패로 바꾸지 않는다(불러오기 오류는 조회 hook이 보여준다).
  async function applyMonth(month: ElectricReadingsResponse | null) {
    if (month) {
      electricQuery.update(month);
      return;
    }
    await electricQuery.reload().catch(() => undefined);
  }

  function finishReadingChange(action: ElectricSaveCompleteAction) {
    onReadingsChanged();
    setSaveCompleteAction(action);
  }

  async function saveRate(amount: string, currency: CurrencyCode) {
    setRateSaving(true);
    setSaveState(IDLE);
    try {
      const result = await saveElectricityRate(amount, currency);
      if (result.kind !== "ok") {
        setSaveState({ type: "error", message: result.message });
        return;
      }
      onRateSaved();
      setSaveState({ type: "success", message: "전기 단가를 저장했습니다." });
      await electricQuery.reload().catch(() => undefined);
    } catch {
      setSaveState({ type: "error", message: ELECTRICITY_RATE_SAVE_FAILED_MESSAGE });
    } finally {
      setRateSaving(false);
    }
  }

  async function saveReading(draft: ElectricReadingDraft, existingReading?: ElectricExistingReading) {
    if (mutationPendingRef.current) return;

    mutationPendingRef.current = true;
    setSaving(true);
    setSaveState(IDLE);

    try {
      // 저장 직전 환율(교체 확인 후 저장도 같다). 받지 못하면 저장하지 않는다 (D-023).
      const rates = await ratesForSaving();
      const vndToKrw = rates?.ratesToKrw.VND;
      if (!vndToKrw) {
        setSaveState({ type: "error", message: "최신 환율을 받지 못했습니다. 잠시 후 다시 저장해 주세요." });
        return;
      }

      const result = await saveElectricReading(draft, vndToKrw, existingReading);

      if (result.kind === "readingExists") {
        setPendingReplacement({ draft, existingReading: result.existingReading });
        if (existingReading) {
          setSaveState({ type: "error", message: "기존 기록이 변경되었습니다. 최신 수치를 다시 확인해 주세요." });
        }
        return;
      }

      if (result.kind !== "ok") {
        setSaveState({ type: "error", message: result.message });
        return;
      }

      setPendingReplacement(null);
      onReadingSaved();
      finishReadingChange(existingReading ? "updated" : "saved");
      await applyMonth(result.month);
    } catch {
      setSaveState({ type: "error", message: ELECTRIC_SAVE_FAILED_MESSAGE });
    } finally {
      mutationPendingRef.current = false;
      setSaving(false);
    }
  }

  async function updateReading(reading: ElectricMeterReading, edit: ElectricReadingDraft) {
    if (mutationPendingRef.current || pendingReplacement) return;

    setSaveState(IDLE);

    if (!edit.readingDate) {
      setEditNotice({ title: "수정할 수 없습니다", description: "일자를 입력해 주세요." });
      return;
    }

    if (!edit.meterValue) {
      setEditNotice({ title: "수정할 수 없습니다", description: "계량기 수치를 입력해 주세요." });
      return;
    }

    mutationPendingRef.current = true;
    setMutatingId(reading.id);

    try {
      const result = await updateElectricReading(reading.id, edit);

      if (result.kind === "dateExists") {
        setEditNotice({
          title: "이미 기록이 존재합니다",
          description: "선택한 날짜에 이미 계량기 기록이 있습니다. 날짜를 확인해 주세요.",
        });
        return;
      }

      if (result.kind !== "ok") {
        setEditNotice({ title: "수정할 수 없습니다", description: result.message });
        return;
      }

      finishReadingChange("updated");
      await applyMonth(result.month);
    } catch {
      setEditNotice({ title: "수정할 수 없습니다", description: ELECTRIC_EDIT_FAILED_MESSAGE });
    } finally {
      mutationPendingRef.current = false;
      setMutatingId(null);
    }
  }

  async function deleteReading(reading: ElectricMeterReading) {
    if (mutationPendingRef.current || pendingReplacement) return;

    setSaveState(IDLE);
    mutationPendingRef.current = true;
    setMutatingId(reading.id);

    try {
      const result = await deleteElectricReading(reading.id);

      if (result.kind !== "ok") {
        setSaveState({ type: "error", message: result.message });
        return;
      }

      finishReadingChange("deleted");
      await applyMonth(result.month);
    } catch {
      setSaveState({ type: "error", message: ELECTRIC_DELETE_FAILED_MESSAGE });
    } finally {
      mutationPendingRef.current = false;
      setMutatingId(null);
    }
  }

  return {
    saving,
    rateSaving,
    mutatingId,
    saveState,
    setSaveState,
    saveCompleteAction,
    closeSaveComplete: () => setSaveCompleteAction(null),
    pendingReplacement,
    /** 교체 확인 취소. 저장 중에는 닫지 않는다. */
    cancelReplacement: () => {
      if (mutationPendingRef.current) return;
      setPendingReplacement(null);
      setSaveState(IDLE);
    },
    editNotice,
    closeEditNotice: () => setEditNotice(null),
    /** 진행 중인 쓰기가 있으면 true(같은 렌더 안에서도 정확하다). */
    isMutationPending: () => mutationPendingRef.current,
    saveRate,
    saveReading,
    updateReading,
    deleteReading,
  };
}
