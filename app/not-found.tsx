import Link from "next/link";

import { ErrorScreen, errorScreenPrimaryButtonClass } from "@/components/layout/error-screen";

export default function NotFound() {
  return (
    <ErrorScreen
      title="없는 화면입니다"
      description="주소가 바뀌었거나 잘못 입력되었습니다."
      actions={
        <Link href="/" className={`${errorScreenPrimaryButtonClass} col-span-2`}>
          처음으로
        </Link>
      }
    />
  );
}
