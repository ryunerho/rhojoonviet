"use client";

import Link from "next/link";
import { useEffect } from "react";

import { ErrorScreen, errorScreenPrimaryButtonClass, errorScreenSecondaryButtonClass } from "@/components/layout/error-screen";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    // 오류 내용은 화면에 보이지 않고 브라우저 콘솔에만 남긴다.
    console.error(error);
  }, [error]);

  return (
    <ErrorScreen
      title="화면을 표시하지 못했습니다"
      description="잠시 후 다시 시도해 주세요. 계속되면 처음 화면으로 돌아가 주세요. 저장된 소비 내역은 그대로 있습니다."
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
  );
}
