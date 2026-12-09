import type { EutaxiaConfig } from "../../microkernel/eutaxia-settings.ts";
import { type ModelRef, normalizeModelRef } from "./types.ts";

export function getCurrentModelRef(config: EutaxiaConfig): ModelRef {
  return normalizeModelRef(config.get("model"), {
    provider: config.get("modelProvider"),
    keyId: config.get("modelKeyId"),
  });
}
