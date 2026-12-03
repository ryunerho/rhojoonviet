import { ImageResponse } from "next/og";

const BACKGROUND = "#f8fafc";
const MONEY_EMOJI = "💵";

export function renderMoneyIconElement(size: number) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: BACKGROUND,
      }}
    >
      <span
        style={{
          fontSize: Math.round(size * 0.52),
          lineHeight: 1,
        }}
      >
        {MONEY_EMOJI}
      </span>
    </div>
  );
}

export function createMoneyIconResponse(size: number) {
  return new ImageResponse(renderMoneyIconElement(size), {
    width: size,
    height: size,
    emoji: "twemoji",
  });
}

export function setIconCacheHeaders(response: Response) {
  response.headers.set("Cache-Control", "public, max-age=0, must-revalidate");

  return response;
}
