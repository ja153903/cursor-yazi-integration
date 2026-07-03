import assert from "node:assert/strict";
import { test } from "node:test";
import { buildTerminalOptions } from "./terminal-options.js";

test("sets YAZI_CONFIG_HOME and cwd when sandbox is enabled and a workspace is open", () => {
  const options = buildTerminalOptions("/sandbox", true, [{ uri: { fsPath: "/repo" } }]);
  assert.equal(options.name, "Yazi");
  assert.equal(options.cwd, "/repo");
  assert.equal(options.env.YAZI_CONFIG_HOME, "/sandbox");
});

test("omits YAZI_CONFIG_HOME when sandbox is disabled (e.g. on Windows)", () => {
  const options = buildTerminalOptions("/sandbox", false, [{ uri: { fsPath: "/repo" } }]);
  assert.equal(options.env.YAZI_CONFIG_HOME, undefined);
});

test("has no cwd override when no workspace folders are open", () => {
  const options = buildTerminalOptions("/sandbox", true, undefined);
  assert.equal(options.cwd, undefined);
});
