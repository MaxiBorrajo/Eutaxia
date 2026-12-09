import { assert, assertFalse } from "@std/assert";
import { EutaxiaMicrokernel } from "../../../../core/microkernel/eutaxia-microkernel.ts";
import { initORM } from "../../../../infrastructure/db/orm.ts";
import { PluginStateRepository } from "../../../../infrastructure/db/repositories/plugin-state-repository.ts";
import CounterPlugin from "../../../../plugins/counter/index.ts";

async function makeKernel(pluginName: string) {
  const tempDir = await Deno.makeTempDir();
  const db = await initORM(tempDir);
  const repository = new PluginStateRepository(db);

  const kernel = new EutaxiaMicrokernel();
  kernel.configure({ dataDir: tempDir });
  kernel.setPluginStateRepository(repository);

  const plugin = new CounterPlugin();
  plugin.name = pluginName;
  await kernel.register(plugin);

  return { kernel, repository, tempDir, pluginName };
}

Deno.test("activate() persists the active state so it survives a fresh EutaxiaMicrokernel instance", async () => {
  const { kernel, repository, pluginName } = await makeKernel("persist-activate");

  await kernel.activate(pluginName);

  const persisted = await repository.findAll();
  assert(persisted.get(pluginName));
});

Deno.test("deactivate() persists the inactive state", async () => {
  const { kernel, repository, pluginName } = await makeKernel("persist-deactivate");

  await kernel.activate(pluginName);
  await kernel.deactivate(pluginName);

  const persisted = await repository.findAll();
  assertFalse(persisted.get(pluginName));
});

Deno.test("restorePersistedActiveStates() re-activates a plugin that was persisted as active on a fresh instance (simulated restart)", async () => {
  const { repository, pluginName, tempDir } = await makeKernel(
    "restart-reactivate",
  );

  await repository.setActive(pluginName, true);
  
  const restarted = new EutaxiaMicrokernel();
  restarted.configure({ dataDir: tempDir });
  restarted.setPluginStateRepository(repository);
  const plugin = new CounterPlugin();
  plugin.name = pluginName;
  await restarted.register(plugin);

  assertFalse(restarted.isActive(pluginName));
  await restarted.restorePersistedActiveStates();
  assert(restarted.isActive(pluginName));
});

Deno.test("restorePersistedActiveStates() deactivates a plugin that was persisted as inactive, overriding the default-active startup state", async () => {
  const { kernel, repository, pluginName, tempDir } = await makeKernel(
    "restart-deactivate",
  );

  await kernel.activate(pluginName);
  
  await kernel.deactivate(pluginName);

  const restarted = new EutaxiaMicrokernel();
  restarted.configure({ dataDir: tempDir });
  restarted.setPluginStateRepository(repository);
  const plugin = new CounterPlugin();
  plugin.name = pluginName;
  await restarted.register(plugin);

  const persisted = await restarted.getPersistedActiveState(pluginName);
  if (persisted !== false) {
    await restarted.activate(pluginName);
  }

  assertFalse(restarted.isActive(pluginName));
  await restarted.restorePersistedActiveStates();
  assertFalse(restarted.isActive(pluginName));
});

Deno.test("startup default-activation does not clobber a persisted 'false' before restorePersistedActiveStates runs", async () => {
  const { repository, pluginName, tempDir } = await makeKernel(
    "startup-guard",
  );

  await repository.setActive(pluginName, false);

  const restarted = new EutaxiaMicrokernel();
  restarted.configure({ dataDir: tempDir });
  restarted.setPluginStateRepository(repository);
  const plugin = new CounterPlugin();
  plugin.name = pluginName;
  await restarted.register(plugin);

  const persisted = await restarted.getPersistedActiveState(pluginName);
  if (persisted !== false) {
    await restarted.activate(pluginName);
  }

  assertFalse(restarted.isActive(pluginName));

  const stillPersistedFalse = await repository.findAll();
  assertFalse(stillPersistedFalse.get(pluginName));
});

Deno.test("forgetPersistedState() removes the row so a re-imported plugin with the same name starts fresh", async () => {
  const { kernel, repository, pluginName } = await makeKernel("forget-state");

  await kernel.activate(pluginName);
  assert((await repository.findAll()).has(pluginName));

  await kernel.forgetPersistedState(pluginName);
  assertFalse((await repository.findAll()).has(pluginName));
});

Deno.test("restorePersistedActiveState() re-applies the persisted flag to one plugin (publish after editing)", async () => {
  const { kernel, repository, pluginName } = await makeKernel("restore-one");
  const other = new CounterPlugin();
  other.name = "restore-other";
  await kernel.register(other);

  await repository.setActive(pluginName, true);
  await repository.setActive(other.name, true);
  assertFalse(kernel.isActive(pluginName));

  await kernel.restorePersistedActiveState(pluginName);

  assert(kernel.isActive(pluginName));
  assertFalse(kernel.isActive(other.name));

  // Unknown or never-persisted plugins are left alone.
  await kernel.restorePersistedActiveState("not-registered");
});
