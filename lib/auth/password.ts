import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

export function passwordsMatch(actual: string, expected: string) {
  const actualDigest = createHash("sha256").update(actual, "utf8").digest();
  const expectedDigest = createHash("sha256").update(expected, "utf8").digest();

  return timingSafeEqual(actualDigest, expectedDigest);
}
