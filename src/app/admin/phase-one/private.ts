import "server-only";
import { existsSync } from "node:fs";

// This preview has no public deployment mode. It must run inside the
// owner's authenticated Cloud workspace, on a separately opted-in process.
export function privatePreview() {
  return (
    process.env.ARCHA_PRIVATE_PREVIEW === "1" &&
    existsSync("/run/codex/preview.py") &&
    !process.env.VERCEL
  );
}
