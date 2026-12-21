import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { EutaxiaMicrokernel } from "./core/microkernel/eutaxia-microkernel.ts";
import { initORM } from "./infrastructure/db/orm.ts";
import { PluginStateRepository } from "./infrastructure/db/repositories/plugin-state-repository.ts";
import { homeDir } from "./core/env.ts";
import { appDir, currentAppDir } from "./core/app-dir.ts";
import { migrateLegacyDataDir } from "./bootstrap/migrate-data-dir.ts";
import { notifyUser } from "./bootstrap/notify.ts";
import { getSecretStore } from "./core/secrets/index.ts";
import {
  setKeyAliasResolver,
  setSecretResolver,
} from "./core/ai/providers/create-chat-model.ts";
import { setUsageRecorder } from "./core/ai/usage/usage-recorder.ts";
import { ApiKeyRepository } from "./infrastructure/db/repositories/api-key-repository.ts";
import { ModelUsageRepository } from "./infrastructure/db/repositories/model-usage-repository.ts";
import { createApp } from "./bootstrap/create-app.ts";
import { openDesktopWindow } from "./bootstrap/desktop.ts";
import { claimInstance } from "./bootstrap/single-instance.ts";
import { HIDDEN_FLAG, migrateLegacyAutostart } from "./modules/app-settings/autostart.ts";
import { startAppScheduler } from "./bootstrap/scheduler.ts";
import { loadPlugins } from "./bootstrap/load-plugins.ts";
import { EVAL_PROFILE_COMMAND } from "./modules/models/use-cases/eval-profile-jobs.ts";
import { createKnowledgeBaseDeps } from "./modules/knowledge-bases/lib/deps.ts";
import { resumeIndexing } from "./modules/knowledge-bases/lib/indexing.ts";
import { createPluginKnowledgeSearch } from "./modules/knowledge-bases/lib/plugin-search.ts";

globalThis.addEventListener("unhandledrejection", (event) => {
  event.preventDefault();
  console.error("[Unhandled rejection]", event.reason);
});

const __dirname = dirname(fileURLToPath(import.meta.url));
const kernel = EutaxiaMicrokernel.getInstance();

// `main.ts eval-profile ...`: the app re-launches itself this way to profile
// a model (see modules/models/use-cases/eval-profile-jobs.ts). Evals rewire
// the microkernel and open their own temp DB, so they must never run inside
// the server process. Cloud keys come from the app's own secret store.
if (Deno.args[0] === EVAL_PROFILE_COMMAND) {
  kernel.getConfig().setConfigDir(join(currentAppDir(), "config"));
  const { runProfile } = await import("./tests/llm-eval/profileModel.ts");
  Deno.exit(await runProfile(Deno.args.slice(1), (keyId) => getSecretStore().get(keyId)));
}

// Before anything reads or writes the app folder.
if (!(await migrateLegacyDataDir(homeDir))) {
  const message = "Close HiveAI completely, then open Eutaxia again.";
  console.log(message);
  notifyUser("Eutaxia", message);
  // Give the notification time to be delivered.
  await new Promise((resolve) => setTimeout(resolve, 2000));
  Deno.exit(0);
}

kernel.getConfig().setDataDir(join(appDir(), "storage"));
kernel.getConfig().setConfigDir(join(appDir(), "config"));
await kernel.getConfig().load();
const instance = await claimInstance(kernel.getConfig().get("dataDir"));
if (!instance.acquired) {
  console.log("Eutaxia is already running; brought its window forward.");
  Deno.exit(0);
}
const db = await initORM(kernel.getConfig().get("dataDir"));
kernel.setPluginStateRepository(new PluginStateRepository(db));
setSecretResolver((keyId) => getSecretStore().get(keyId));
const apiKeyRepository = new ApiKeyRepository(db);
setKeyAliasResolver(async (keyId) => (await apiKeyRepository.findById(keyId))?.alias);
setUsageRecorder(new ModelUsageRepository(db));
const knowledgeBaseDeps = createKnowledgeBaseDeps(db, kernel.getConfig().get("dataDir"));
kernel.setKnowledgeSearch(createPluginKnowledgeSearch(knowledgeBaseDeps));

const server = Deno.serve({ port: 0 }, createApp(kernel).fetch);
const port = (server.addr as Deno.NetAddr).port;
try {
  Deno.writeTextFileSync(
    join(__dirname, "../frontend/.env"),
    `VITE_API_URL=http://localhost:${port}`,
  );
} catch {
}

console.log(`\nBackend is running on http://localhost:${port} `);
instance.publishPort(port);
openDesktopWindow(port, {
  startHidden: Deno.args.includes(HIDDEN_FLAG),
  runInBackground: () => kernel.getConfig().get("runInBackground"),
});

kernel.configure({
  model: kernel.getConfig().get("model"),
  callbackBaseUrl: `http://localhost:${port}/api/external-plugin-callbacks`,
});

await migrateLegacyAutostart().catch((error) =>
  console.error("[migration] Could not move the startup entry:", error)
);

await loadPlugins(kernel, join(__dirname, "plugins"));

// Knowledge base files whose indexing a restart cut short, or that failed.
await resumeIndexing(knowledgeBaseDeps)
  .catch((error) => console.error("[Knowledge bases] Could not resume indexing:", error));

// After the plugins: a due run that needs one would otherwise fail on start-up.
const scheduler = await startAppScheduler(db, kernel);
Deno.addSignalListener("SIGINT", () => {
  scheduler.stop();
  Deno.exit(0);
});
