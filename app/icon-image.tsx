import { ImageResponse } from "next/og";

const BACKGROUND = "#f8fafc";
const BORDER = "#e2e8f0";
const MONEY_EMOJI = "💵";

export function createMoneyIconResponse(size: number) {
  const borderWidth = Math.max(2, Math.round(size * 0.018));

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: BACKGROUND,
          border: `${borderWidth}px solid ${BORDER}`,
          borderRadius: Math.round(size * 0.2),
        }}
      >
        <span
          style={{
            fontSize: Math.round(size * 0.58),
            lineHeight: 1,
          }}
        >
          {MONEY_EMOJI}
        </span>
      </div>
    ),
    {
      width: size,
      height: size,
      emoji: "twemoji",
    },
  );
}

export function setIconCacheHeaders(response: Response) {
  response.headers.set("Cache-Control", "public, max-age=0, must-revalidate");

  return response;
}
