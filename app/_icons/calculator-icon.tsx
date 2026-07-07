import { ImageResponse } from "next/og";

type CalculatorIconOptions = {
  fontSize: number;
  size: number;
};

export function createCalculatorIcon({ fontSize, size }: CalculatorIconOptions) {
  return new ImageResponse(
    (
      <div
        style={{
          alignItems: "center",
          background: "#f8fafc",
          display: "flex",
          height: "100%",
          justifyContent: "center",
          width: "100%",
        }}
      >
        <span
          style={{
            fontSize,
            lineHeight: 1,
          }}
        >
          🧮
        </span>
      </div>
    ),
    {
      height: size,
      width: size,
    },
  );
}
