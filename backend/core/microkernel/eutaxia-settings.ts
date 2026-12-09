import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import type { ModelProvider } from "../ai/providers/types.ts";

export interface EutaxiaSettings {
  dataDir: string;
  configDir: string;
  model: string;
  modelProvider: ModelProvider;
  modelKeyId: string;
  ollamaKvCacheType: string;
  ollamaFlashAttention: string;
  ollamaServerPromptDismissed: boolean;
  /** Closing the window hides it to the tray instead of quitting. */
  runInBackground: boolean;
  callbackBaseUrl: string;
}

const PERSISTED_KEYS = ["model", "modelProvider", "modelKeyId", "ollamaKvCacheType", "ollamaFlashAttention", "ollamaServerPromptDismissed", "runInBackground"] as const;
type PersistedSettings = Pick<EutaxiaSettings, (typeof PERSISTED_KEYS)[number]>;

const SETTINGS_FILE_NAME = "settings.json";

export class EutaxiaConfig {
  constructor(private settings: EutaxiaSettings) {}

  get<K extends keyof EutaxiaSettings>(key: K): EutaxiaSettings[K] {
    return this.settings[key];
  }

  set(patch: Partial<EutaxiaSettings>): void {
    Object.assign(this.settings, patch);
    this.persist();
  }

  setDataDir(dataDir: string): void {
    this.settings.dataDir = dataDir;
  }

  setConfigDir(configDir: string): void {
    this.settings.configDir = configDir;
  }

  private getSettingsPath(): string {
    return join(this.settings.configDir, SETTINGS_FILE_NAME);
  }

  private persist(): void {
    if (!this.settings.configDir) return;

    const toPersist: PersistedSettings = Object.fromEntries(
      PERSISTED_KEYS.map((key) => [key, this.settings[key]]),
    ) as PersistedSettings;

    mkdir(this.settings.configDir, { recursive: true })
      .then(() =>
        Deno.writeTextFile(
          this.getSettingsPath(),
          JSON.stringify(toPersist, null, 2) + "\n",
        ),
      )
      .catch((error) => {
        console.error("Failed to persist Eutaxia settings:", error);
      });
  }

  async load(): Promise<void> {
    if (!this.settings.configDir) return;

    try {
      const raw = await Deno.readTextFile(this.getSettingsPath());
      const persisted = JSON.parse(raw) as Partial<PersistedSettings>;
      const known = Object.fromEntries(
        PERSISTED_KEYS.filter((key) => persisted[key] !== undefined).map(
          (key) => [key, persisted[key]],
        ),
      ) as Partial<PersistedSettings>;
      Object.assign(this.settings, known);
    } catch (error) {
      if (!(error instanceof Deno.errors.NotFound)) {
        console.error("Failed to load Eutaxia settings:", error);
      }
    }
  }
}
