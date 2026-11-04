"use client";

import Link from "next/link";
import { useEffect } from "react";

import { ErrorScreen, errorScreenPrimaryButtonClass, errorScreenSecondaryButtonClass } from "@/components/layout/error-screen";
import "./globals.css";

// 최상위 레이아웃에서 오류가 나면 레이아웃 대신 이 화면을 그리므로 html·body를 직접 둔다.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="ko">
      <body>
        <title>rhojoonviet</title>
        <ErrorScreen
          title="앱을 열지 못했습니다"
          description="잠시 후 다시 시도해 주세요. 저장된 소비 내역은 그대로 있습니다."
          actions={
            <>
              <button type="button" onClick={() => retry()} className={errorScreenPrimaryButtonClass}>
                다시 시도
              </button>
              <Link href="/" className={errorScreenSecondaryButtonClass}>
                처음으로
              </Link>
            </>
          }
        />
      </body>
    </html>
  );
}
