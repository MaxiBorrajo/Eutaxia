import { assertEquals } from "@std/assert";
import { parseHandshakeLine, runnerEnv } from "../../../../../core/microkernel/external-plugins/runner-launcher.ts";

Deno.test("parseHandshakeLine reads the port from the handshake line", () => {
  assertEquals(parseHandshakeLine('{"port":38929}'), 38929);
  assertEquals(parseHandshakeLine('  {"port":1234}\r'), 1234);
});

Deno.test("parseHandshakeLine ignores the packaged runtime's banner lines", () => {
  assertEquals(
    parseHandshakeLine("Runtime loaded successfully from: /usr/lib/eutaxia/Eutaxia.so"),
    null,
  );
  assertEquals(parseHandshakeLine("Runtime started"), null);
  assertEquals(parseHandshakeLine(""), null);
});

Deno.test("parseHandshakeLine rejects JSON that is not a port", () => {
  assertEquals(parseHandshakeLine("{not json"), null);
  assertEquals(parseHandshakeLine('{"port":"80"}'), null);
  assertEquals(parseHandshakeLine('{"port":0}'), null);
  assertEquals(parseHandshakeLine('{"other":1}'), null);
});

Deno.test("runnerEnv drops the app's server address but keeps the rest", () => {
  const env = runnerEnv({
    DENO_SERVE_ADDRESS: "tcp:127.0.0.1:40129",
    HOME: "/home/maxi",
    PATH: "/usr/bin",
  });
  assertEquals(env, { HOME: "/home/maxi", PATH: "/usr/bin" });
});
