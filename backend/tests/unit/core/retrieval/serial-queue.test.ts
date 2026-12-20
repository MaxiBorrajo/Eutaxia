import { assertEquals } from "@std/assert";
import { createSerialQueue } from "../../../../core/retrieval/serial-queue.ts";

const tick = () => new Promise((resolve) => setTimeout(resolve, 1));

Deno.test("serial queue - runs one job at a time, in order", async () => {
  const queue = createSerialQueue(() => {});
  const events: string[] = [];
  const job = (name: string) => async () => {
    events.push(`start ${name}`);
    await tick();
    events.push(`end ${name}`);
  };

  queue.schedule("a", job("a"));
  queue.schedule("b", job("b"));
  await queue.idle();

  assertEquals(events, ["start a", "end a", "start b", "end b"]);
});

Deno.test("serial queue - a key already queued is not queued twice", async () => {
  const queue = createSerialQueue(() => {});
  let runs = 0;
  const job = async () => {
    runs++;
    await tick();
  };

  queue.schedule("a", job);
  queue.schedule("a", job);
  await queue.idle();
  queue.schedule("a", job);
  await queue.idle();

  assertEquals(runs, 2);
});

Deno.test("serial queue - a failed job is reported and the next one still runs", async () => {
  const failures: string[] = [];
  const queue = createSerialQueue((key) => failures.push(key));
  let ran = false;

  queue.schedule("broken", () => Promise.reject(new Error("boom")));
  queue.schedule("next", () => {
    ran = true;
    return Promise.resolve();
  });
  await queue.idle();

  assertEquals(failures, ["broken"]);
  assertEquals(ran, true);
});
