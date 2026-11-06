import type { ExchangeRateStatus } from "@/lib/fx/exchange-rate";

// 화면에서 쓰는 환율을 한 곳에서 보관한다 (Task 84, D-023).
// - 입력 화면을 열면 항상 조회한다.
// - 저장 직전에는 마지막 조회가 RATE_REFRESH_AFTER_MS를 넘었을 때만 다시 조회해 그 환율을 돌려준다.
// - 조회가 진행 중이면 새로 부르지 않고 같은 조회를 기다린다.

export const RATE_REFRESH_AFTER_MS = 60_000;

export type RateSnapshot = {
  ratesToKrw: Record<string, string>;
  status: ExchangeRateStatus;
  // 서버가 외부 조회 실패·지연으로 저장된 환율을 대신 돌려줬다.
  stale: boolean;
};

export type RateKeeperState = {
  snapshot: RateSnapshot | null;
  refreshing: boolean;
};

type RateKeeperOptions = {
  fetchRates: () => Promise<RateSnapshot>;
  onChange: (state: RateKeeperState) => void;
  now?: () => number;
};

export type RateKeeper = {
  // 최신 환율을 받는다. 실패하면 reject하고 보관 중인 환율은 그대로 둔다.
  refresh: () => Promise<RateSnapshot>;
  // 입력 화면을 열 때. 첫 조회 전이면 그 조회를 쓰고, 아니면 항상 조회한다.
  refreshOnOpen: () => void;
  // 앱이 다시 보일 때. 오래된 환율일 때만 조회한다.
  refreshIfOld: () => void;
  // 저장에 쓸 환율. 받지 못하면 null.
  ratesForSaving: () => Promise<RateSnapshot | null>;
  // 서버 조회 없이 정한 환율(로컬 QA 스냅샷)을 넣는다.
  accept: (snapshot: RateSnapshot) => void;
};

export function createRateKeeper({ fetchRates, onChange, now = Date.now }: RateKeeperOptions): RateKeeper {
  let snapshot: RateSnapshot | null = null;
  let receivedAt = 0;
  let inFlight: Promise<RateSnapshot> | null = null;
  let firstRequestStarted = false;

  const emit = () => onChange({ snapshot, refreshing: inFlight !== null });

  function refresh() {
    if (inFlight) return inFlight;
    firstRequestStarted = true;
    const request = fetchRates()
      .then((next) => {
        snapshot = next;
        receivedAt = now();
        return next;
      })
      .finally(() => {
        inFlight = null;
        emit();
      });
    inFlight = request;
    emit();
    return request;
  }

  const isFresh = () => snapshot !== null && now() - receivedAt < RATE_REFRESH_AFTER_MS;

  return {
    refresh,
    refreshOnOpen() {
      // 첫 조회가 진행 중이거나 아직 시작 전이면 그 결과가 곧 최신이다.
      if (inFlight || !firstRequestStarted) return;
      void refresh().catch(() => undefined);
    },
    refreshIfOld() {
      if (inFlight || !firstRequestStarted || isFresh()) return;
      void refresh().catch(() => undefined);
    },
    async ratesForSaving() {
      try {
        if (inFlight) return await inFlight;
        if (isFresh()) return snapshot;
        return await refresh();
      } catch {
        return null;
      }
    },
    accept(next) {
      snapshot = next;
      receivedAt = now();
      emit();
    },
  };
}
