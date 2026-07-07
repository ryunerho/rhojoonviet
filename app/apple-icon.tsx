import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          alignItems: "center",
          background: "#f8fafc",
          display: "flex",
          fontSize: 118,
          height: "100%",
          justifyContent: "center",
          width: "100%",
        }}
      >
        🧮
      </div>
    ),
    {
      ...size,
    },
  );
}
