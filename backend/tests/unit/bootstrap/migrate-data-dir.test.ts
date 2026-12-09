import { assert, assertEquals, assertFalse } from "@std/assert";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { migrateLegacyDataDir } from "../../../bootstrap/migrate-data-dir.ts";
import { currentAppDir } from "../../../core/app-dir.ts";

async function write(path: string, contents: string) {
  await Deno.mkdir(join(path, ".."), { recursive: true });
  await Deno.writeTextFile(path, contents);
}

async function legacyHome() {
  const home = await Deno.makeTempDir();
  const legacy = join(home, ".hiveai");
  const memory = join(legacy, "storage", "memory");
  await write(join(memory, "hiveai.db"), "db");
  await write(join(memory, "hiveai.db-wal"), "wal");
  await write(join(legacy, "config", ".master.key"), "key");
  await write(
    join(legacy, "storage", "drafts", "manifest.json"),
    JSON.stringify({
      drafts: [
        { name: "mine", dir: join(legacy, "storage", "drafts", "mine") },
        { name: "elsewhere", dir: "/somewhere/else" },
      ],
    }),
  );
  return { home, legacy, target: join(home, ".eutaxia") };
}

Deno.test("migrateLegacyDataDir - moves the folder, the database and the stored paths", async () => {
  const { home, legacy, target } = await legacyHome();

  assert(await migrateLegacyDataDir(home));
  // A second start finds nothing left to do.
  assert(await migrateLegacyDataDir(home));

  assertFalse(existsSync(legacy));
  const memory = join(target, "storage", "memory");
  assertEquals(await Deno.readTextFile(join(memory, "eutaxia.db")), "db");
  assertEquals(await Deno.readTextFile(join(memory, "eutaxia.db-wal")), "wal");
  assertFalse(existsSync(join(memory, "hiveai.db")));
  assertEquals(await Deno.readTextFile(join(target, "config", ".master.key")), "key");
  const { drafts } = JSON.parse(
    await Deno.readTextFile(join(target, "storage", "drafts", "manifest.json")),
  );
  assertEquals(drafts[0].dir, join(target, "storage", "drafts", "mine"));
  assertEquals(drafts[1].dir, "/somewhere/else");
});

Deno.test("migrateLegacyDataDir - never overwrites an existing new folder", async () => {
  const { home, legacy, target } = await legacyHome();
  await write(join(target, "config", ".master.key"), "new key");

  assert(await migrateLegacyDataDir(home));

  assert(existsSync(legacy));
  assertEquals(await Deno.readTextFile(join(target, "config", ".master.key")), "new key");
});

Deno.test("migrateLegacyDataDir - waits while the old app is still running", async () => {
  const { home, legacy, target } = await legacyHome();
  const server = Deno.serve({ port: 0, onListen: () => {} }, () => new Response("ok"));
  await write(
    join(legacy, "storage", "instance.json"),
    JSON.stringify({ port: server.addr.port, pid: 1, startedAt: Date.now() }),
  );

  try {
    assertFalse(await migrateLegacyDataDir(home));
    assert(existsSync(legacy));
    assertFalse(existsSync(target));
  } finally {
    await server.shutdown();
  }
});

Deno.test("currentAppDir - points at the old folder until it has been moved", async () => {
  const { home, legacy, target } = await legacyHome();

  assertEquals(currentAppDir(home), legacy);
  await migrateLegacyDataDir(home);
  assertEquals(currentAppDir(home), target);
});
