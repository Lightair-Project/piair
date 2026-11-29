import type { AgentTool } from "@earendil-works/pi-agent-core";

/** Who caused a turn. Only the streamer (their own mic, or typing in Lightair) is trusted. Chat,
 * a guest on another heard track, and content (a video or game playing) are untrusted: they can
 * talk, remember what a viewer told it, and read what's public (the on-air state, chat, stats),
 * nothing else. */
export type Source = "streamer" | "guest" | "chat" | "event" | "content" | "self";

export type Tool = AgentTool<any> & {
  /** Allowed in turns caused by chat, guests or events (default false: streamer only); a function
   *  decides from the call's arguments. */
  untrustedOk?: boolean | ((args: any) => boolean);
  /** It only reads (Lightair's read-only tools): allowed inside a computer task. */
  readOnly?: boolean;
  /** It removes or replaces something, or goes live or ends the stream (Lightair's destructive
   *  tools): only in the streamer's own turns, besides what AI streamer mode's policy allows. */
  destructive?: boolean;
};

export function text(s: string) {
  return { content: [{ type: "text" as const, text: s }], details: {} };
}
