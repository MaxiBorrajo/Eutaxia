import { assertEquals, assertRejects, assertStringIncludes } from "@std/assert";
import { join } from "node:path";
import {
  isAutostartEnabled,
  linuxEntryContents,
  migrateLegacyAutostart,
  setAutostart,
} from "../../../../modules/app-settings/autostart.ts";

async function linuxEnv() {
  const home = await Deno.makeTempDir();
  return { os: "linux" as const, home, execPath: "/opt/Eutaxia App/eutaxia" };
}

Deno.test("linux autostart writes a .desktop entry that launches hidden", async () => {
  const env = await linuxEnv();
  assertEquals(await isAutostartEnabled(env), false);

  await setAutostart(true, env);
  assertEquals(await isAutostartEnabled(env), true);

  const entry = await Deno.readTextFile(join(env.home, ".config/autostart/eutaxia.desktop"));
  assertStringIncludes(entry, 'Exec="/opt/Eutaxia App/eutaxia" --hidden');
  assertEquals(entry, linuxEntryContents(env.execPath));
});

Deno.test("linux autostart honours XDG_CONFIG_HOME and can be removed twice", async () => {
  const env = { ...(await linuxEnv()), configHome: await Deno.makeTempDir() };
  await setAutostart(true, env);
  assertEquals((await Deno.stat(join(env.configHome, "autostart/eutaxia.desktop"))).isFile, true);

  await setAutostart(false, env);
  await setAutostart(false, env);
  assertEquals(await isAutostartEnabled(env), false);
});

Deno.test("the entry registered under the old name moves to the new one", async () => {
  const env = await linuxEnv();
  const legacy = join(env.home, ".config/autostart/hiveai.desktop");
  await Deno.mkdir(join(legacy, ".."), { recursive: true });
  await Deno.writeTextFile(legacy, "old");

  await migrateLegacyAutostart(env);

  assertEquals(await isAutostartEnabled(env), true);
  await assertRejects(() => Deno.stat(legacy), Deno.errors.NotFound);
});

Deno.test("without an old entry, nothing is turned on", async () => {
  const env = await linuxEnv();
  await migrateLegacyAutostart(env);
  assertEquals(await isAutostartEnabled(env), false);
});
