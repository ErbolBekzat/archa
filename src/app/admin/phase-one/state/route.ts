import { readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { join } from "node:path";
import { privatePreview } from "../private";
import { seed } from "../seed";
import { bishkek } from "../pricing";
import { transact } from "../transactions";
import type { State } from "../model";

const file = join(process.cwd(), ".phase-one-data.json");
function read(): { revision: string; data: State } {
  return existsSync(file)
    ? JSON.parse(readFileSync(file, "utf8"))
    : { revision: "initial", data: seed() };
}
function respond(body: object, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
export async function GET() {
  if (!privatePreview()) return new Response(null, { status: 404 });
  return respond({ ...read(), now: bishkek() });
}
export async function POST(request: Request) {
  if (!privatePreview()) return new Response(null, { status: 404 });
  if (
    request.headers.get("x-archa-preview") !== "1" ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return new Response(null, { status: 403 });
  try {
    const cmd = await request.json();
    // Single private server. No await between revision check and atomic rename.
    const state = read();
    const now = bishkek();
    if (cmd.revision !== state.revision)
      return respond({ ...state, now, error: "changed" }, 409);
    const data = transact(state.data, cmd, now);
    const next = { revision: crypto.randomUUID(), data };
    writeFileSync(file + ".tmp", JSON.stringify(next), { mode: 0o600 });
    renameSync(file + ".tmp", file);
    return respond({ ...next, now });
  } catch (err) {
    const error =
      err instanceof Error &&
      ["stock", "reserved", "changed", "complex"].includes(err.message)
        ? err.message
        : "invalid";
    return respond({ error, now: bishkek() }, 400);
  }
}
