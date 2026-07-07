import { createMoneyIconResponse } from "../icon-image";

export const runtime = "edge";

export async function GET() {
  const png = new Uint8Array(await createMoneyIconResponse(64).arrayBuffer());
  const ico = new Uint8Array(22 + png.length);
  const view = new DataView(ico.buffer);

  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true);
  view.setUint16(4, 1, true);

  ico[6] = 64;
  ico[7] = 64;
  ico[8] = 0;
  ico[9] = 0;

  view.setUint16(10, 1, true);
  view.setUint16(12, 32, true);
  view.setUint32(14, png.length, true);
  view.setUint32(18, 22, true);
  ico.set(png, 22);

  return new Response(ico, {
    headers: {
      "Cache-Control": "public, max-age=0, must-revalidate",
      "Content-Type": "image/x-icon",
    },
  });
}
