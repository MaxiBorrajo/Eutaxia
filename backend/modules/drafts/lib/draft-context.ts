import { join } from "node:path";
import type { EutaxiaMicrokernel } from "../../../core/microkernel/eutaxia-microkernel.ts";
import { JsonDraftPluginRepository } from "./draft-plugin-repository.ts";

export function getDraftsDir(kernel: EutaxiaMicrokernel): string {
  return join(kernel.getConfig().get("dataDir"), "drafts");
}

export function getDraftRepository(
  kernel: EutaxiaMicrokernel,
): JsonDraftPluginRepository {
  return new JsonDraftPluginRepository(getDraftsDir(kernel));
}
