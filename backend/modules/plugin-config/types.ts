import type { SecretStore } from "../../core/secrets/secret-store.ts";
import type { EutaxiaMicrokernel } from "../../core/microkernel/eutaxia-microkernel.ts";
import type {
  PluginConfigField,
  PluginConfigOption,
  PluginConfigOptionsSource,
} from "../../core/microkernel/bee-plugin.ts";
import type { PluginConfigRepository } from "../../infrastructure/db/repositories/plugin-config-repository.ts";

export interface PluginConfigDeps {
  repo: PluginConfigRepository;
  secrets: SecretStore;
  kernel: EutaxiaMicrokernel;
  /**
   * Where the declared config fields come from. Defaults to the registered
   * plugin; drafts are not registered, so they bring their own resolver.
   * Returns undefined when the plugin does not exist.
   */
  resolveFields?: (
    pluginName: string,
  ) => Promise<PluginConfigField[] | undefined>;
  /** Fills in the choices of fields declared with `optionsFrom`. */
  listOptions?: (
    source: PluginConfigOptionsSource,
  ) => Promise<PluginConfigOption[]>;
}

export interface PluginConfigFieldDto {
  key: string;
  label: string;
  secret: boolean;
  masked: string | null;
  value: string | null;
  /** Present when the value is picked from a list. */
  options?: PluginConfigOption[];
  description?: string;
}
