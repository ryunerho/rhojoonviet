"use client";

import type { Dispatch, SetStateAction } from "react";

import { formatFullAmount } from "@/components/calendar/calendar-format";
import type { useBankNotificationQuickRegister } from "@/components/calendar/use-bank-notification-quick-register";
import type { useBankNotifications } from "@/components/calendar/use-bank-notifications";
import { formatDateLabel } from "@/lib/calendar/date";
import {
  BANK_NOTIFICATION_KIND_LABELS,
  type PendingBankNotification,
} from "@/lib/bank-notification/pending";
import { canQuickRegisterBankNotification } from "@/lib/bank-notification/quick-register";

// 분류 대기가 많아도 달력을 너무 밀어내지 않게 처음에는 이만큼만 보여준다.
const BANK_NOTIFICATION_PREVIEW_COUNT = 3;

type CalendarBankNotificationListProps = {
  bankNotifications: ReturnType<typeof useBankNotifications>;
  quickRegister: ReturnType<typeof useBankNotificationQuickRegister>;
  showAllBankNotifications: boolean;
  setShowAllBankNotifications: Dispatch<SetStateAction<boolean>>;
  openBankNotification: (notification: PendingBankNotification) => void;
};

export function CalendarBankNotificationList({
  bankNotifications,
  quickRegister,
  showAllBankNotifications,
  setShowAllBankNotifications,
  openBankNotification,
}: CalendarBankNotificationListProps) {
  return (
    <section data-bank-notifications className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3 text-[var(--foreground)]">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold text-[var(--foreground)]">분류 대기</p>
        <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-semibold tabular-nums text-[var(--accent-strong)]">
          {bankNotifications.notifications.length}건
        </span>
      </div>
      {bankNotifications.error && (
        <p role="alert" className="mb-2 text-xs font-medium text-[var(--danger-fg)]">{bankNotifications.error}</p>
      )}
      <div className="space-y-2">
        {(showAllBankNotifications
          ? bankNotifications.notifications
          : bankNotifications.notifications.slice(0, BANK_NOTIFICATION_PREVIEW_COUNT)
        ).map((notification) => {
          const kindLabel = BANK_NOTIFICATION_KIND_LABELS[notification.kind];
          const amountLabel = notification.amountVnd
            ? formatFullAmount(notification.amountVnd, "VND")
            : "금액 확인";
          const memoLabel = notification.memo || kindLabel;
          // 규칙이 카테고리까지 정한 알림은 시트 없이 바로 등록할 수 있다 (Task 78).
          const registrable = canQuickRegisterBankNotification(notification) ? notification : null;
          const registering = quickRegister.registeringId === notification.id;

          return (
            <div key={notification.id} data-bank-notification-row className="flex items-center rounded-md bg-[var(--surface-subtle)]">
              <button
                type="button"
                disabled={registering}
                onClick={() => openBankNotification(notification)}
                aria-label={`${formatDateLabel(notification.spentDate)} ${memoLabel} ${amountLabel}. 분류해서 등록하기`}
                className="flex min-h-11 min-w-0 flex-1 items-center justify-between rounded-md px-3 py-3 text-left transition hover:bg-[var(--accent-soft)]/50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus-ring)]"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[var(--foreground)]">{memoLabel}</p>
                  <p className="truncate text-xs text-[var(--text-muted)]">
                    {formatDateLabel(notification.spentDate)} · {kindLabel}{registrable ? ` · ${registrable.category}` : ""}
                  </p>
                </div>
                <p className="ml-3 shrink-0 text-sm font-semibold tabular-nums text-[var(--foreground)]">{amountLabel}</p>
              </button>
              {registrable && (
                <button
                  type="button"
                  data-bank-notification-register
                  disabled={quickRegister.registeringId !== null}
                  onClick={() => quickRegister.register(registrable)}
                  aria-label={`${formatDateLabel(registrable.spentDate)} ${memoLabel} ${amountLabel} ${registrable.category}. 바로 등록하기`}
                  className="mr-2 h-11 shrink-0 rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:bg-[var(--neutral-bg)] disabled:text-[var(--text-muted)]"
                >
                  {registering ? "등록 중" : "등록"}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {bankNotifications.notifications.length > BANK_NOTIFICATION_PREVIEW_COUNT && (
        <button
          type="button"
          aria-expanded={showAllBankNotifications}
          onClick={() => setShowAllBankNotifications((current) => !current)}
          className="mt-2 h-11 w-full rounded-md text-xs font-semibold text-[var(--accent-strong)] transition hover:bg-[var(--accent-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
        >
          {showAllBankNotifications ? "접기" : `${bankNotifications.notifications.length}건 모두 보기`}
        </button>
      )}
    </section>
  );
}
