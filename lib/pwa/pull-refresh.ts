export const PULL_REFRESH_THRESHOLD = 64;
const PULL_REFRESH_MAX_DISTANCE = 120;
const PULL_SLOP = 10;

export function getPullRefreshMode(userAgent: string, maxTouchPoints: number, standalone: boolean) {
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  const safari = /Safari/.test(userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS|Android/.test(userAgent);
  return ios && safari && !standalone ? "native-safari" : "custom";
}

export function measureRefreshPull(dx: number, dy: number) {
  if (dy < -PULL_SLOP || (Math.abs(dx) > PULL_SLOP && Math.abs(dx) > dy * 0.65)) {
    return { cancelled: true, distance: 0 };
  }
  // Continuous resistance: content follows the finger, then approaches a cap.
  return { cancelled: false, distance: PULL_REFRESH_MAX_DISTANCE * (1 - Math.exp(-Math.max(0, dy - PULL_SLOP) / 180)) };
}

type RefreshDependencies = {
  online: () => boolean;
  busy: () => boolean;
  dirty: () => boolean;
  confirmDiscard: () => boolean | Promise<boolean>;
  probe: () => Promise<boolean>;
  reload: () => void;
};

export async function refreshPageSafely(deps: RefreshDependencies) {
  if (!deps.online()) return "offline";
  if (deps.busy()) return "busy";
  try {
    if (!await deps.probe()) return "error";
    // Recheck after the asynchronous request: a user can begin editing/saving
    // while the connection is checked. Never discard without confirmation.
    if (!deps.online()) return "offline";
    if (deps.busy()) return "busy";
    if (deps.dirty()) {
      if (!(await deps.confirmDiscard())) return "cancelled";
      // Recheck after an asynchronous confirmation dialog in case connectivity
      // dropped or another action started while waiting for the user's answer.
      if (!deps.online()) return "offline";
      if (deps.busy()) return "busy";
    }
    deps.reload();
    return "reloading";
  } catch {
    return "error";
  }
}
