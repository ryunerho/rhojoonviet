"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";

import { ActionButton } from "@/components/ui/action-button";
import { clearPwaAppShellCache } from "@/lib/pwa/app-cache";

export function LogoutButton() {
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);

    try {
      await fetch("/api/logout", {
        method: "POST",
        cache: "no-store",
      });
    } finally {
      await clearPwaAppShellCache().catch(() => undefined);
      window.location.replace("/login");
    }
  }

  return (
    <ActionButton
      type="button"
      variant="muted"
      disabled={loggingOut}
      onClick={() => void handleLogout()}
    >
      <LogOut className="h-4 w-4" />
      {loggingOut ? "로그아웃 중" : "로그아웃"}
    </ActionButton>
  );
}
