import { describe, expect, it } from "vitest";
import type { Message } from "../types";
import type { AttachmentDto } from "../api/attachments";
import { chatTranscript, transcriptFilename } from "./chatTranscript";

const message = (role: Message["role"], content: string, extra: Partial<Message> = {}): Message => ({
  id: crypto.randomUUID(),
  role,
  content,
  timestamp: 0,
  ...extra,
});

describe("chatTranscript", () => {
  it("writes who said what, in order, one turn per paragraph", () => {
    const text = chatTranscript([
      message("user", "¿Qué es un semáforo?"),
      message("agent", "Un contador con dos operaciones:\n- wait\n- signal"),
    ]);

    expect(text).toBe(
      "User: ¿Qué es un semáforo?\n\nAgent: Un contador con dos operaciones:\n- wait\n- signal\n",
    );
  });

  it("names the attached files and leaves the app's errors out", () => {
    const attachment = { originalName: "Clase 04.pdf" } as AttachmentDto;
    const text = chatTranscript([
      message("user", "Resumime esto", { attachments: [attachment] }),
      message("agent", "The model could not be reached.", { isError: true }),
    ]);

    expect(text).toBe("User: Resumime esto\n[Attached: Clase 04.pdf]\n");
  });
});

describe("transcriptFilename", () => {
  it("is the chat's title, with slashes replaced", () => {
    expect(transcriptFilename("Semáforos / monitores")).toBe("Semáforos - monitores.txt");
    expect(transcriptFilename(undefined)).toBe("Chat.txt");
  });
});
