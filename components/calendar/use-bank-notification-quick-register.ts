"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { usePwa } from "@/components/pwa/pwa-provider";
import { useAppSettings } from "@/components/settings/app-settings-provider";
import { BANK_NOTIFICATION_NOT_PENDING } from "@/lib/bank-notification/pending";
import {
  buildQuickRegisterDraft,
  type QuickRegistrableBankNotification,
} from "@/lib/bank-notification/quick-register";
import { applyTransactionToCache, invalidateMonthlyTransactionsCache } from "@/lib/client/transaction-cache";

// 분류 대기 "바로 등록" (Task 78). 입력 시트와 같은 조건으로 저장한다:
// 온라인에서만, 환율을 다시 받는 중이면 끝날 때까지 기다린 뒤 최신 환율로, 같은 거래 API·알림 연결로.

export const QUICK_REGISTER_OFFLINE_MESSAGE = "알림 등록은 인터넷에 연결된 상태에서 할 수 있습니다.";
export const QUICK_REGISTER_RATE_MESSAGE = "환율 상태를 확인해 주세요.";
export const QUICK_REGISTER_FAILED_MESSAGE = "저장에 실패했습니다.";

type QuickRegisterOptions = {
  onRegistered: (id: string, spentDate: string) => void;
  onUnavailable: (id: string, message: string) => void;
  onError: (message: string) => void;
};

export function useBankNotificationQuickRegister({ onRegistered, onUnavailable, onError }: QuickRegisterOptions) {
  const { isOnline } = usePwa();
  const { loadingSettings, rateStatus, ratesToKrw, refreshingRates, refreshRatesIfOld } = useAppSettings();
  const ratePending = loadingSettings || refreshingRates;
  const [registeringId, setRegisteringId] = useState<string | null>(null);
  // 누른 알림. 환율을 다시 받는 중이면 끝난 뒤(아래 effect) 저장한다.
  const queuedRef = useRef<QuickRegistrableBankNotification | null>(null);
  const callbacksRef = useRef({ onRegistered, onUnavailable, onError });

  useEffect(() => {
    callbacksRef.current = { onRegistered, onUnavailable, onError };
  });

  const register = useCallback((notification: QuickRegistrableBankNotification) => {
    if (queuedRef.current || registeringId) return;

    if (!isOnline || !navigator.onLine) {
      onError(QUICK_REGISTER_OFFLINE_MESSAGE);
      return;
    }

    queuedRef.current = notification;
    setRegisteringId(notification.id);
    // 1분 넘은 환율이면 같은 렌더에서 refreshingRates가 켜져, 새 환율이 온 뒤 저장한다.
    refreshRatesIfOld();
  }, [isOnline, onError, refreshRatesIfOld, registeringId]);

  useEffect(() => {
    const notification = queuedRef.current;
    if (!notification || ratePending) return;
    queuedRef.current = null;

    const draft = buildQuickRegisterDraft(notification, {
      vndToKrw: ratesToKrw.VND,
      rateStatus,
      clientTransactionId: typeof crypto?.randomUUID === "function" ? crypto.randomUUID() : undefined,
    });

    void (async () => {
      const callbacks = callbacksRef.current;

      try {
        if (!draft) {
          callbacks.onError(QUICK_REGISTER_RATE_MESSAGE);
          return;
        }

        const response = await fetch("/api/transactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(draft),
        });

        if (!response.ok) {
          const payload = await response.json().catch(() => ({})) as { code?: string; error?: string };

          if (payload.code === BANK_NOTIFICATION_NOT_PENDING) {
            callbacks.onUnavailable(notification.id, payload.error ?? "이미 처리된 알림입니다.");
            return;
          }

          callbacks.onError(payload.error ?? QUICK_REGISTER_FAILED_MESSAGE);
          return;
        }

        const payload = await response.json().catch(() => ({})) as { transaction?: { id?: string } };
        const createdId = payload.transaction?.id ?? draft.clientTransactionId;

        if (createdId) {
          applyTransactionToCache({
            id: createdId,
            spentDate: draft.spentDate,
            category: draft.category,
            amountVnd: draft.amountVnd,
            amountKrw: draft.amountKrw,
            inputCurrency: draft.inputCurrency,
            inputAmount: draft.inputAmount,
            inputToKrw: draft.inputToKrw,
            vndToKrw: draft.vndToKrw,
            memo: draft.memo,
          });
        } else {
          invalidateMonthlyTransactionsCache();
        }

        callbacks.onRegistered(notification.id, draft.spentDate);
      } catch {
        // 응답 전에 끊겼다. 서버가 이미 저장했다면 다시 누를 때 409로 목록에서 빠진다(중복 저장 없음).
        callbacks.onError(QUICK_REGISTER_FAILED_MESSAGE);
      } finally {
        setRegisteringId(null);
      }
    })();
  }, [ratePending, rateStatus, ratesToKrw, registeringId]);

  return { register, registeringId };
}
