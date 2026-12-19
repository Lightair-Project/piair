// Lightair's tools: the same names, methods and parameters as Lightair's MCP server
// (lightair-tools.json, synced from lightair-remote's `TOOLS` by scripts/sync-mcp-tools.ts).
import table from "./lightair-tools.json" with { type: "json" };
import { call } from "../protocol.ts";
import { text, type Tool } from "./types.ts";

type Entry = (typeof table)[number];

/** Tools PiAir leaves out: it talks instead of writing to chat, doesn't run raw command batches,
 *  is the co-host itself, and doesn't stop itself (the kill switch is the streamer's). */
const LEFT_OUT = new Set(["send_chat", "run_commands", "list_commands", "cohost", "piair"]);

/** What chat, guests and events may read: what's on air, chat itself and performance. Never a
 *  source's settings, the whole workspace, window titles, automations or a picture. */
const PUBLIC_READS = new Set(["get_state", "read_chat", "get_stats"]);

/** The method a call reaches: the tool's own, or its action's (with the arguments that adds). */
function methodOf(t: Entry, args: Record<string, unknown>): string {
  const actions = (t.actions ?? {}) as Record<string, { method: string; args: Record<string, unknown> }>;
  if (Object.keys(actions).length === 0) return t.method;
  const name = String(args.action ?? ("status" in actions ? "status" : ""));
  delete args.action;
  const a = actions[name];
  if (!a) throw new Error(`${t.name} needs an action: ${Object.keys(actions).join(", ")}`);
  Object.assign(args, a.args ?? {});
  // a look's name is its effect kind
  if (t.name === "studio_fx" && typeof args.look === "string") {
    args.kind = `studio.${args.look}`;
    args.effect = `studio.${args.look}`;
  }
  return a.method;
}

export function lightairTools(): Tool[] {
  return table
    .filter((t) => !LEFT_OUT.has(t.name))
    .map((t) => ({
      name: t.name,
      label: t.title,
      description: t.description,
      parameters: { type: "object", properties: t.properties, required: t.required, additionalProperties: true },
      // chat and guests may read only what's public anyway
      untrustedOk: t.readOnly && PUBLIC_READS.has(t.name),
      readOnly: t.readOnly,
      destructive: !!t.destructive,
      async execute(_id: string, params: any) {
        const args = { ...(params ?? {}) };
        const method = methodOf(t, args);
        const result = await call(method, args, 30_000);
        if (method === "screenshot" && result?.data) {
          return {
            content: [
              { type: "image" as const, data: result.data, mimeType: result.mime ?? "image/png" },
              { type: "text" as const, text: `The program, ${result.width}×${result.height}` },
            ],
            details: {},
          };
        }
        if (method === "editor.snapshot" && (result?.png ?? result?.data)) {
          return {
            content: [
              { type: "image" as const, data: result.png ?? result.data, mimeType: "image/png" },
              { type: "text" as const, text: `The Editor's canvas at ${result.at_ms} ms, ${result.width}×${result.height}` },
            ],
            details: {},
          };
        }
        return text(JSON.stringify(result ?? null).slice(0, 12_000));
      },
    }));
}
