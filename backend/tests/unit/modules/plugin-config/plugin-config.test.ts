import { assert, assertEquals, assertRejects } from "@std/assert";
import { SecretStore } from "../../../../core/secrets/secret-store.ts";
import { AppError } from "../../../../core/api/errors.ts";
import type { BeePlugin } from "../../../../core/microkernel/bee-plugin.ts";
import type { EutaxiaMicrokernel } from "../../../../core/microkernel/eutaxia-microkernel.ts";
import type { PluginConfigRow } from "../../../../infrastructure/db/schema/index.ts";
import type { PluginConfigRepository } from "../../../../infrastructure/db/repositories/plugin-config-repository.ts";
import type { PluginConfigDeps } from "../../../../modules/plugin-config/types.ts";
import {
  configId,
  getPluginConfig,
} from "../../../../modules/plugin-config/use-cases/get-plugin-config.ts";
import { setPluginConfig } from "../../../../modules/plugin-config/use-cases/set-plugin-config.ts";
import { deletePluginConfig } from "../../../../modules/plugin-config/use-cases/delete-plugin-config.ts";

class FakeRepo {
  rows = new Map<string, PluginConfigRow>();

  findByPlugin(pluginName: string) {
    return Promise.resolve(
      [...this.rows.values()].filter((r) => r.pluginName === pluginName),
    );
  }
  findOne(pluginName: string, key: string) {
    return Promise.resolve(
      [...this.rows.values()].find(
        (r) => r.pluginName === pluginName && r.key === key,
      ),
    );
  }
  upsert(row: PluginConfigRow) {
    this.rows.set(row.id, row);
    return Promise.resolve(row);
  }
  delete(id: string) {
    this.rows.delete(id);
    return Promise.resolve();
  }
}

function fakePlugin(overrides: Partial<BeePlugin> = {}): BeePlugin {
  return {
    name: "web_search",
    description: "test plugin",
    schema: {} as BeePlugin["schema"],
    selectionTests: [],
    executionTests: [],
    initialize: () => {},
    process: () => Promise.resolve(""),
    configFields: [
      { key: "SEARXNG_INSTANCE_URL", label: "SearXNG instance URL", secret: false },
      { key: "SOME_API_KEY", label: "Some API key", secret: true },
    ],
    ...overrides,
  };
}

async function setup(plugin: BeePlugin | undefined = fakePlugin()) {
  const dir = await Deno.makeTempDir();
  const secrets = new SecretStore(dir);
  const repo = new FakeRepo();
  const kernel = {
    getPlugin: (name: string) => (plugin?.name === name ? plugin : undefined),
    restartExternalPlugin: () => Promise.resolve(),
  } as unknown as EutaxiaMicrokernel;
  const deps: PluginConfigDeps = {
    repo: repo as unknown as PluginConfigRepository,
    secrets,
    kernel,
  };
  return { deps, secrets, repo, dir };
}

Deno.test("plugin config - a plugin with no configFields returns an empty list", async () => {
  const { deps, dir } = await setup(fakePlugin({ configFields: undefined }));
  const fields = await getPluginConfig(deps, "web_search");
  assertEquals(fields, []);
  await Deno.remove(dir, { recursive: true });
});

Deno.test("plugin config - unconfigured fields come back with null masked/value", async () => {
  const { deps, dir } = await setup();
  const fields = await getPluginConfig(deps, "web_search");
  assertEquals(fields.length, 2);
  assert(fields.every((f) => f.masked === null && f.value === null));
  await Deno.remove(dir, { recursive: true });
});

Deno.test("plugin config - setting a non-secret field stores it in SecretStore and returns it in clear", async () => {
  const { deps, secrets, dir } = await setup();
  await setPluginConfig(deps, "web_search", "SEARXNG_INSTANCE_URL", "https://searx.example.com");

  assertEquals(
    await secrets.get(configId("web_search", "SEARXNG_INSTANCE_URL")),
    "https://searx.example.com",
  );

  const fields = await getPluginConfig(deps, "web_search");
  const url = fields.find((f) => f.key === "SEARXNG_INSTANCE_URL")!;
  assertEquals(url.value, "https://searx.example.com");
  assertEquals(url.masked, null);
  await Deno.remove(dir, { recursive: true });
});

Deno.test("plugin config - setting a secret field never surfaces the raw value, only a mask", async () => {
  const { deps, dir } = await setup();
  await setPluginConfig(deps, "web_search", "SOME_API_KEY", "sk-abcd1234");

  const fields = await getPluginConfig(deps, "web_search");
  const key = fields.find((f) => f.key === "SOME_API_KEY")!;
  assertEquals(key.value, null);
  assertEquals(key.masked, "••••1234");
  assert(!JSON.stringify(fields).includes("sk-abcd1234"));
  await Deno.remove(dir, { recursive: true });
});

Deno.test("plugin config - rejects a key the plugin never declared", async () => {
  const { deps, repo, dir } = await setup();
  await assertRejects(
    () => setPluginConfig(deps, "web_search", "NOT_A_REAL_KEY", "value"),
    AppError,
  );
  assertEquals(repo.rows.size, 0);
  await Deno.remove(dir, { recursive: true });
});

Deno.test("plugin config - rejects an empty value", async () => {
  const { deps, dir } = await setup();
  await assertRejects(
    () => setPluginConfig(deps, "web_search", "SEARXNG_INSTANCE_URL", "   "),
    AppError,
  );
  await Deno.remove(dir, { recursive: true });
});

Deno.test("plugin config - operating on an unregistered plugin fails clearly", async () => {
  const { deps, dir } = await setup(undefined);
  await assertRejects(() => getPluginConfig(deps, "ghost_plugin"), AppError);
  await assertRejects(
    () => setPluginConfig(deps, "ghost_plugin", "X", "y"),
    AppError,
  );
  await assertRejects(
    () => deletePluginConfig(deps, "ghost_plugin", "X"),
    AppError,
  );
  await Deno.remove(dir, { recursive: true });
});

Deno.test("plugin config - deleting a value clears both the secret and the row", async () => {
  const { deps, secrets, repo, dir } = await setup();
  await setPluginConfig(deps, "web_search", "SEARXNG_INSTANCE_URL", "https://searx.example.com");
  assertEquals(repo.rows.size, 1);

  await deletePluginConfig(deps, "web_search", "SEARXNG_INSTANCE_URL");

  assertEquals(repo.rows.size, 0);
  assertEquals(
    await secrets.get(configId("web_search", "SEARXNG_INSTANCE_URL")),
    undefined,
  );
  const fields = await getPluginConfig(deps, "web_search");
  const url = fields.find((f) => f.key === "SEARXNG_INSTANCE_URL")!;
  assertEquals(url.value, null);
  await Deno.remove(dir, { recursive: true });
});

Deno.test("plugin config - config is isolated per plugin (same key name, different plugins)", async () => {
  const dir = await Deno.makeTempDir();
  const secrets = new SecretStore(dir);
  const repo = new FakeRepo();
  const pluginA = fakePlugin({
    name: "plugin_a",
    configFields: [{ key: "API_KEY", label: "API key", secret: true }],
  });
  const pluginB = fakePlugin({
    name: "plugin_b",
    configFields: [{ key: "API_KEY", label: "API key", secret: true }],
  });
  const kernel = {
    getPlugin: (name: string) =>
      ({ plugin_a: pluginA, plugin_b: pluginB })[name],
    restartExternalPlugin: () => Promise.resolve(),
  } as unknown as EutaxiaMicrokernel;
  const deps: PluginConfigDeps = {
    repo: repo as unknown as PluginConfigRepository,
    secrets,
    kernel,
  };

  await setPluginConfig(deps, "plugin_a", "API_KEY", "key-for-a");
  await setPluginConfig(deps, "plugin_b", "API_KEY", "key-for-b");

  assertEquals(await secrets.get(configId("plugin_a", "API_KEY")), "key-for-a");
  assertEquals(await secrets.get(configId("plugin_b", "API_KEY")), "key-for-b");

  await deletePluginConfig(deps, "plugin_a", "API_KEY");
  assertEquals(await secrets.get(configId("plugin_a", "API_KEY")), undefined);
  assertEquals(await secrets.get(configId("plugin_b", "API_KEY")), "key-for-b");

  await Deno.remove(dir, { recursive: true });
});

Deno.test("a custom field resolver lets unregistered plugins (drafts) be configured", async () => {
  const dir = await Deno.makeTempDir();
  const secrets = new SecretStore(dir);
  const repo = new FakeRepo();
  const deps = {
    repo: repo as unknown as PluginConfigRepository,
    secrets,
    kernel: { getPlugin: () => undefined, restartExternalPlugin: () => Promise.resolve() } as unknown as EutaxiaMicrokernel,
    resolveFields: (name: string) =>
      Promise.resolve(
        name === "draft_pg" ? [{ key: "DATABASE_URL", label: "Database URL", secret: true }] : undefined,
      ),
  } satisfies PluginConfigDeps;

  assertEquals((await getPluginConfig(deps, "draft_pg")).map((f) => f.key), ["DATABASE_URL"]);

  await setPluginConfig(deps, "draft_pg", "DATABASE_URL", "postgres://u:p@h/db");
  assertEquals(await secrets.get(configId("draft_pg", "DATABASE_URL")), "postgres://u:p@h/db");
  const [field] = await getPluginConfig(deps, "draft_pg");
  assertEquals(field.masked, "••••h/db");
  assertEquals(field.value, null);

  await assertRejects(() => setPluginConfig(deps, "draft_pg", "OTHER", "x"), AppError, "does not declare");
  await assertRejects(() => getPluginConfig(deps, "ghost"), AppError, "not found");

  await deletePluginConfig(deps, "draft_pg", "DATABASE_URL");
  assertEquals(await secrets.get(configId("draft_pg", "DATABASE_URL")), undefined);
});

Deno.test("plugin config - a field with options only accepts one of them", async () => {
  const { deps, secrets, dir } = await setup(fakePlugin({
    configFields: [{
      key: "SEARCH_PROVIDER",
      label: "Provider",
      secret: false,
      options: [{ value: "brave", label: "Brave" }, { value: "serper", label: "Serper" }],
      description: "Which provider to try first.",
    }],
  }));

  const [field] = await getPluginConfig(deps, "web_search");
  assertEquals(field.options?.map((o) => o.value), ["brave", "serper"]);
  assertEquals(field.description, "Which provider to try first.");

  await assertRejects(
    () => setPluginConfig(deps, "web_search", "SEARCH_PROVIDER", "google"),
    AppError,
    "not one of the choices",
  );
  await setPluginConfig(deps, "web_search", "SEARCH_PROVIDER", "serper");
  assertEquals(await secrets.get(configId("web_search", "SEARCH_PROVIDER")), "serper");
  await Deno.remove(dir, { recursive: true });
});

Deno.test("plugin config - a field picked from an app list gets the list's current entries", async () => {
  const { deps, dir } = await setup(fakePlugin({
    name: "knowledge_search",
    configFields: [{
      key: "KNOWLEDGE_BASE",
      label: "Knowledge base",
      secret: false,
      optionsFrom: "knowledge-bases",
    }],
  }));
  let bases = [{ value: "1", label: "Concurrent Programming" }];
  const listed: string[] = [];
  deps.listOptions = (source) => {
    listed.push(source);
    return Promise.resolve(bases);
  };

  const [field] = await getPluginConfig(deps, "knowledge_search");
  assertEquals(field.options, [{ value: "1", label: "Concurrent Programming" }]);
  assertEquals(listed, ["knowledge-bases"]);

  await setPluginConfig(deps, "knowledge_search", "KNOWLEDGE_BASE", "1");
  // A base created after the plugin loaded can be picked: the list is read each time.
  bases = [...bases, { value: "2", label: "Operating Systems" }];
  await setPluginConfig(deps, "knowledge_search", "KNOWLEDGE_BASE", "2");
  await assertRejects(
    () => setPluginConfig(deps, "knowledge_search", "KNOWLEDGE_BASE", "3"),
    AppError,
    "not one of the choices",
  );
  await Deno.remove(dir, { recursive: true });
});
