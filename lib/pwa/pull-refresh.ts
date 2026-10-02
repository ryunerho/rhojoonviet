export const PULL_REFRESH_THRESHOLD = 64;

export function measureRefreshPull(dx: number, dy: number) {
  if (dy < -8 || (Math.abs(dx) > 8 && Math.abs(dx) > dy * 0.65)) {
    return { cancelled: true, distance: 0 };
  }
  return { cancelled: false, distance: dy > 8 ? Math.min(96, dy * 0.45) : 0 };
}

type RefreshDependencies = {
  online: () => boolean;
  busy: () => boolean;
  dirty: () => boolean;
  confirmDiscard: () => boolean;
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
    if (deps.dirty() && !deps.confirmDiscard()) return "cancelled";
    deps.reload();
    return "reloading";
  } catch {
    return "error";
  }
}
