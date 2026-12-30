import type { Message } from "../types";

const SPEAKERS: Record<Message["role"], string> = { user: "User", agent: "Agent" };

/**
 * The conversation as plain text: who said what, in order. Errors are left
 * out, since they are the app's, not part of the conversation.
 */
export function chatTranscript(messages: Message[]): string {
  const turns = messages
    .filter((m) => !m.isError && (m.content.trim() || m.attachments?.length))
    .map((m) => {
      const files = m.attachments?.length
        ? `\n[Attached: ${m.attachments.map((a) => a.originalName).join(", ")}]`
        : "";
      return `${SPEAKERS[m.role]}: ${m.content.trim()}${files}`;
    });
  return `${turns.join("\n\n")}\n`;
}

/** Named after the chat; a slash would make the name a path. */
export function transcriptFilename(title?: string): string {
  return `${(title?.trim() || "Chat").replace(/[\\/]/g, "-")}.txt`;
}
