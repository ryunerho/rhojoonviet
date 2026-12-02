import type { SVGProps } from "react";

// 막대그래프 축은 채우지 않고 막대 영역만 채워 활성/비활성 탭을 깔끔하게 구분한다.
export function AnalyticsTabIcon({ fill = "none", ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill={fill}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M3 3v16a2 2 0 0 0 2 2h16" fill="none" />
      <rect x="7" y="12" width="3" height="5" rx="0.75" />
      <rect x="12" y="8" width="3" height="9" rx="0.75" />
      <rect x="17" y="5" width="3" height="12" rx="0.75" />
    </svg>
  );
}
