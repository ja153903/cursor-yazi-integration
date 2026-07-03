# Yazi VSCode/Cursor Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a personal-use VSCode/Cursor extension that toggles a persistent, real `yazi` process in a native Terminal panel, with files opened in yazi handed off into a real editor tab.

**Architecture:** Pure, unit-tested modules compute every decision that doesn't need the `vscode` API — which CLI to shell out to (`code -g` vs `cursor -g`), whether `yazi` is installed, the initial cwd, and the content of a sandboxed yazi config. A thin `vscode`-API layer (`session.ts`, `extension.ts`) wires those decisions into a persistent-per-window `Terminal` running the real `yazi` binary. Hand-off works by generating a **Sandbox Config Directory** — passed to yazi via `YAZI_CONFIG_HOME` — that symlinks the user's real yazi config and layers in one opener rule pointing at `code -g`/`cursor -g`, never touching the user's real config files.

**Tech Stack:** TypeScript, VSCode Extension API, esbuild (bundling), Node.js built-in test runner via `tsx` (unit tests for pure modules — no `@vscode/test-electron`, since v1 is a personal tool and the vscode-API glue is thin enough to verify manually via the Extension Development Host).

## Global Constraints

- Platform: **macOS/Linux only** for the Sandbox Config Directory / Hand-off wiring (v1). On Windows, the extension still activates and registers the Toggle Command, but skips sandbox sync — yazi opens with its own default config, no Hand-off opener. This is a documented gap, not a silent failure.
- The extension **assumes `yazi` is already installed** by the user. It never installs, bundles, or manages the `yazi` binary — only detects its presence and configures it.
- v1 scope is **personal use**: local dev-mode install via the Extension Development Host (F5) or a locally packaged `.vsix`. Not published to a marketplace.
- **No custom process-kill logic** for Yazi Sessions — rely on VSCode's default terminal teardown when the window closes.
- **No auto-follow** of the active editor into yazi's cwd in v1 — only Hand-off (yazi → editor) is in scope.
- **Fail soft** when `yazi` isn't on `PATH`: no activation-time warnings; the error notification only surfaces when the Toggle Command is invoked and the launch fails.
- The extension **never edits the user's real `~/.config/yazi` files** — all Hand-off wiring lives in the extension-owned Sandbox Config Directory.
- Initial cwd is always the **first folder** in `vscode.workspace.workspaceFolders`; if no workspace is open, no cwd override is passed (stock yazi behavior).

---

## File Structure

```
package.json              — extension manifest, scripts, deps
tsconfig.json              — TypeScript config (Node16 module resolution)
esbuild.js                 — bundler script (produces dist/extension.js)
.gitignore
.vscode/launch.json        — F5 "Run Extension" debug config
.vscode/tasks.json         — npm build task for the debug config
README.md                  — how to build/run this extension locally
src/
  extension.ts             — activation: wiring only (registers command, runs sandbox sync)
  hostDetection.ts         — detectOpenerBinary(appName) → 'code' | 'cursor'
  hostDetection.test.ts
  yaziAvailability.ts      — isYaziAvailable(env) → boolean
  yaziAvailability.test.ts
  cwd.ts                   — resolveInitialCwd(workspaceFolders) → string | undefined
  cwd.test.ts
  sandboxConfig.ts         — getRealYaziConfigDir, buildOpenerYaziToml, syncSandboxConfigDir
  sandboxConfig.test.ts
  terminalOptions.ts       — buildTerminalOptions(sandboxDir, useSandbox, workspaceFolders)
  terminalOptions.test.ts
  session.ts               — YaziSessionManager (vscode-API glue; verified manually, no vscode dep in tests)
```

`session.ts` and `extension.ts` are the only files that import the `vscode` module. Every other module is plain Node.js and unit-testable without an extension host — this split is deliberate so the decision logic (which the ADRs and CONTEXT.md pinned down) is covered by fast automated tests, while the thin vscode-API wiring is verified by hand in the Extension Development Host.

---

### Task 1: Scaffold the extension project

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `esbuild.js`
- Create: `.gitignore`
- Create: `.vscode/launch.json`
- Create: `.vscode/tasks.json`
- Create: `README.md`
- Create: `src/extension.ts`

**Interfaces:**
- Produces: a working `npm run compile` that bundles `src/extension.ts` to `dist/extension.js`, and a `yaziIntegration.toggle` command registered (placeholder body) that later tasks will replace.

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "yazi-integration",
  "displayName": "Yazi Integration",
  "description": "Toggle a real yazi session in a VSCode/Cursor terminal panel, with file hand-off into the editor.",
  "version": "0.1.0",
  "private": true,
  "publisher": "local-dev",
  "engines": {
    "vscode": "^1.90.0"
  },
  "categories": ["Other"],
  "main": "./dist/extension.js",
  "activationEvents": [],
  "contributes": {
    "commands": [
      {
        "command": "yaziIntegration.toggle",
        "title": "Yazi: Toggle"
      }
    ]
  },
  "scripts": {
    "compile": "node esbuild.js",
    "watch": "node esbuild.js --watch",
    "typecheck": "tsc --noEmit",
    "test": "node --import tsx/esm --test 'src/**/*.test.ts'",
    "vscode:prepublish": "npm run compile"
  },
  "devDependencies": {
    "@types/node": "^20.14.0",
    "@types/vscode": "^1.90.0",
    "esbuild": "^0.23.0",
    "tsx": "^4.16.0",
    "typescript": "^5.5.0"
  }
}
```

- [ ] **Step 2: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "module": "Node16",
    "moduleResolution": "Node16",
    "target": "ES2022",
    "lib": ["ES2022"],
    "outDir": "out",
    "rootDir": "src",
    "strict": true,
    "sourceMap": true,
    "skipLibCheck": true
  },
  "include": ["src"],
  "exclude": ["node_modules", "dist", "out"]
}
```

- [ ] **Step 3: Create `esbuild.js`**

```js
const esbuild = require('esbuild');

const watch = process.argv.includes('--watch');
const production = process.argv.includes('--production');

async function main() {
  const ctx = await esbuild.context({
    entryPoints: ['src/extension.ts'],
    bundle: true,
    format: 'cjs',
    minify: production,
    sourcemap: !production,
    sourcesContent: false,
    platform: 'node',
    outfile: 'dist/extension.js',
    external: ['vscode'],
    logLevel: 'info',
  });
  if (watch) {
    await ctx.watch();
  } else {
    await ctx.rebuild();
    await ctx.dispose();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

- [ ] **Step 4: Create `.gitignore`**

```
node_modules/
dist/
out/
*.vsix
```

- [ ] **Step 5: Create `.vscode/launch.json`**

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Run Extension",
      "type": "extensionHost",
      "request": "launch",
      "args": ["--extensionDevelopmentPath=${workspaceFolder}"],
      "outFiles": ["${workspaceFolder}/dist/**/*.js"],
      "preLaunchTask": "npm: compile"
    }
  ]
}
```

- [ ] **Step 6: Create `.vscode/tasks.json`**

```json
{
  "version": "2.0.0",
  "tasks": [
    {
      "type": "npm",
      "script": "compile",
      "group": { "kind": "build", "isDefault": true },
      "problemMatcher": []
    }
  ]
}
```

- [ ] **Step 7: Create `README.md`**

```markdown
# Yazi Integration (personal build)

Toggles a real `yazi` process in a VSCode/Cursor Terminal panel. Enter/open on a
file inside yazi hands it off into a real editor tab via `code -g`/`cursor -g`.

Requires `yazi` to already be installed and on `PATH`. macOS/Linux only for v1.

## Develop

    npm install
    npm run compile

Then press F5 (Run Extension) to launch an Extension Development Host with this
extension loaded. Run "Yazi: Toggle" from the Command Palette, or use the default
keybinding (`cmd+alt+y` / `ctrl+alt+y`).

## Test

    npm test
```

- [ ] **Step 8: Create `src/extension.ts` (placeholder, replaced in Task 8)**

```ts
import * as vscode from 'vscode';

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('yaziIntegration.toggle', () => {
      vscode.window.showInformationMessage('Yazi Integration: toggle command placeholder');
    })
  );
}

export function deactivate(): void {}
```

- [ ] **Step 9: Install dependencies and build**

Run: `npm install && npm run compile`
Expected: installs succeed, `dist/extension.js` is created, esbuild logs no errors.

- [ ] **Step 10: Manual smoke test**

Press F5 in VSCode/Cursor with this folder open. In the new Extension Development
Host window, open the Command Palette and run "Yazi: Toggle".
Expected: an information message reading "Yazi Integration: toggle command placeholder" appears.

- [ ] **Step 11: Commit**

```bash
git add package.json tsconfig.json esbuild.js .gitignore .vscode README.md src/extension.ts package-lock.json
git commit -m "chore: scaffold yazi integration extension project"
```

---

### Task 2: Host editor detection

**Files:**
- Create: `src/hostDetection.ts`
- Test: `src/hostDetection.test.ts`

**Interfaces:**
- Produces: `detectOpenerBinary(appName: string): 'code' | 'cursor'`, used by Task 5 (sandbox config) and Task 8 (extension activation).

- [ ] **Step 1: Write the failing test**

```ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectOpenerBinary } from './hostDetection.js';

test('detects cursor from an appName containing Cursor', () => {
  assert.equal(detectOpenerBinary('Cursor'), 'cursor');
});

test('detects code for standard VS Code appName', () => {
  assert.equal(detectOpenerBinary('Visual Studio Code'), 'code');
});

test('falls back to code for unrecognized forks (e.g. VSCodium)', () => {
  assert.equal(detectOpenerBinary('VSCodium'), 'code');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL — `Cannot find module './hostDetection.js'` (file doesn't exist yet).

- [ ] **Step 3: Write minimal implementation**

```ts
export type OpenerBinary = 'code' | 'cursor';

export function detectOpenerBinary(appName: string): OpenerBinary {
  return appName.toLowerCase().includes('cursor') ? 'cursor' : 'code';
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test`
Expected: PASS, all 3 assertions in `hostDetection.test.ts` succeed.

- [ ] **Step 5: Commit**

```bash
git add src/hostDetection.ts src/hostDetection.test.ts
git commit -m "feat: detect code vs cursor opener binary from appName"
```

---

### Task 3: yazi PATH availability check

**Files:**
- Create: `src/yaziAvailability.ts`
- Test: `src/yaziAvailability.test.ts`

**Interfaces:**
- Produces: `isYaziAvailable(env?: NodeJS.ProcessEnv): boolean`, used by Task 8 (Toggle Command handler) to implement fail-soft behavior.

- [ ] **Step 1: Write the failing test**

```ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isYaziAvailable } from './yaziAvailability.js';

test('returns false when yazi is not on PATH', () => {
  const emptyDir = mkdtempSync(join(tmpdir(), 'yazi-test-empty-'));
  const result = isYaziAvailable({ ...process.env, PATH: emptyDir });
  assert.equal(result, false);
  rmSync(emptyDir, { recursive: true, force: true });
});

test('returns true when a yazi executable is on PATH', () => {
  const binDir = mkdtempSync(join(tmpdir(), 'yazi-test-bin-'));
  const fakeYazi = join(binDir, 'yazi');
  writeFileSync(fakeYazi, '#!/bin/sh\necho "yazi 0.0.0-fake"\n');
  chmodSync(fakeYazi, 0o755);
  const result = isYaziAvailable({ ...process.env, PATH: binDir });
  assert.equal(result, true);
  rmSync(binDir, { recursive: true, force: true });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL — `Cannot find module './yaziAvailability.js'`.

- [ ] **Step 3: Write minimal implementation**

```ts
import { execFileSync } from 'node:child_process';

export function isYaziAvailable(env: NodeJS.ProcessEnv = process.env): boolean {
  try {
    execFileSync('yazi', ['--version'], { env, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test`
Expected: PASS, both assertions succeed. (macOS/Linux only — matches v1 platform scope.)

- [ ] **Step 5: Commit**

```bash
git add src/yaziAvailability.ts src/yaziAvailability.test.ts
git commit -m "feat: detect whether yazi is installed on PATH"
```

---

### Task 4: Initial cwd resolution

**Files:**
- Create: `src/cwd.ts`
- Test: `src/cwd.test.ts`

**Interfaces:**
- Produces: `WorkspaceFolderLike` interface and `resolveInitialCwd(workspaceFolders): string | undefined`, used by Task 6 (`terminalOptions.ts`).

- [ ] **Step 1: Write the failing test**

```ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveInitialCwd } from './cwd.js';

test('returns the first folder fsPath when folders exist', () => {
  const result = resolveInitialCwd([
    { uri: { fsPath: '/repo-a' } },
    { uri: { fsPath: '/repo-b' } },
  ]);
  assert.equal(result, '/repo-a');
});

test('returns undefined when workspaceFolders is undefined', () => {
  assert.equal(resolveInitialCwd(undefined), undefined);
});

test('returns undefined when workspaceFolders is empty', () => {
  assert.equal(resolveInitialCwd([]), undefined);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL — `Cannot find module './cwd.js'`.

- [ ] **Step 3: Write minimal implementation**

```ts
export interface WorkspaceFolderLike {
  uri: { fsPath: string };
}

export function resolveInitialCwd(
  workspaceFolders: readonly WorkspaceFolderLike[] | undefined
): string | undefined {
  if (!workspaceFolders || workspaceFolders.length === 0) {
    return undefined;
  }
  return workspaceFolders[0].uri.fsPath;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test`
Expected: PASS, all 3 assertions succeed.

- [ ] **Step 5: Commit**

```bash
git add src/cwd.ts src/cwd.test.ts
git commit -m "feat: resolve initial yazi cwd from workspace folders"
```

---

### Task 5: Sandbox Config Directory builder

**Files:**
- Create: `src/sandboxConfig.ts`
- Test: `src/sandboxConfig.test.ts`

**Interfaces:**
- Consumes: `OpenerBinary` type from `./hostDetection.js` (Task 2).
- Produces: `HANDOFF_OPENER_NAME` constant, `getRealYaziConfigDir(env?, homedir?): string`, `buildOpenerYaziToml(openerBinary): string`, `syncSandboxConfigDir(sandboxDir, realConfigDir, openerBinary): void` — used by Task 8 (extension activation).

- [ ] **Step 1: Write the failing test**

```ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, writeFileSync, readFileSync, lstatSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  getRealYaziConfigDir,
  buildOpenerYaziToml,
  syncSandboxConfigDir,
  HANDOFF_OPENER_NAME,
} from './sandboxConfig.js';

test('getRealYaziConfigDir prefers XDG_CONFIG_HOME when set', () => {
  const result = getRealYaziConfigDir({ XDG_CONFIG_HOME: '/xdg' }, '/home/user');
  assert.equal(result, '/xdg/yazi');
});

test('getRealYaziConfigDir falls back to ~/.config/yazi', () => {
  const result = getRealYaziConfigDir({}, '/home/user');
  assert.equal(result, '/home/user/.config/yazi');
});

test('buildOpenerYaziToml embeds the detected binary and opener name', () => {
  const toml = buildOpenerYaziToml('cursor');
  assert.match(toml, /cursor -g "\$@"/);
  assert.match(toml, new RegExp(HANDOFF_OPENER_NAME));
  assert.match(toml, /url = "\*"/);
});

test('syncSandboxConfigDir symlinks existing real config files and skips missing ones', () => {
  const realConfigDir = mkdtempSync(join(tmpdir(), 'yazi-real-'));
  const sandboxDir = join(mkdtempSync(join(tmpdir(), 'yazi-sandbox-')), 'sandbox');
  writeFileSync(join(realConfigDir, 'keymap.toml'), '# fake keymap\n');
  // init.lua and theme.toml intentionally absent from realConfigDir

  syncSandboxConfigDir(sandboxDir, realConfigDir, 'code');

  const keymapLink = lstatSync(join(sandboxDir, 'keymap.toml'));
  assert.ok(keymapLink.isSymbolicLink());
  assert.equal(readFileSync(join(sandboxDir, 'keymap.toml'), 'utf8'), '# fake keymap\n');
  assert.throws(() => lstatSync(join(sandboxDir, 'init.lua')));

  const yaziToml = readFileSync(join(sandboxDir, 'yazi.toml'), 'utf8');
  assert.match(yaziToml, /code -g "\$@"/);

  rmSync(realConfigDir, { recursive: true, force: true });
  rmSync(sandboxDir, { recursive: true, force: true });
});

test('syncSandboxConfigDir is idempotent and picks up a changed opener binary', () => {
  const realConfigDir = mkdtempSync(join(tmpdir(), 'yazi-real-'));
  const sandboxDir = join(mkdtempSync(join(tmpdir(), 'yazi-sandbox-')), 'sandbox');
  writeFileSync(join(realConfigDir, 'keymap.toml'), '# v1\n');

  syncSandboxConfigDir(sandboxDir, realConfigDir, 'code');
  syncSandboxConfigDir(sandboxDir, realConfigDir, 'cursor');

  const yaziToml = readFileSync(join(sandboxDir, 'yazi.toml'), 'utf8');
  assert.match(yaziToml, /cursor -g "\$@"/);

  rmSync(realConfigDir, { recursive: true, force: true });
  rmSync(sandboxDir, { recursive: true, force: true });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL — `Cannot find module './sandboxConfig.js'`.

- [ ] **Step 3: Write minimal implementation**

```ts
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import type { OpenerBinary } from './hostDetection.js';

export const HANDOFF_OPENER_NAME = 'vscode-handoff';
const LINKED_FILENAMES = ['keymap.toml', 'init.lua', 'theme.toml'];

export function getRealYaziConfigDir(
  env: NodeJS.ProcessEnv = process.env,
  homedir: string = os.homedir()
): string {
  const xdgConfigHome = env.XDG_CONFIG_HOME;
  const base = xdgConfigHome && xdgConfigHome.length > 0 ? xdgConfigHome : path.join(homedir, '.config');
  return path.join(base, 'yazi');
}

export function buildOpenerYaziToml(openerBinary: OpenerBinary): string {
  const desc = openerBinary === 'cursor' ? 'Open in Cursor' : 'Open in VS Code';
  return [
    '[opener]',
    `${HANDOFF_OPENER_NAME} = [{ run = '${openerBinary} -g "$@"', desc = "${desc}", block = false }]`,
    '',
    '[open]',
    `prepend_open = [{ url = "*", use = "${HANDOFF_OPENER_NAME}" }]`,
    '',
  ].join('\n');
}

function removeIfExists(target: string): void {
  try {
    fs.lstatSync(target);
    fs.rmSync(target, { force: true });
  } catch {
    // nothing at target; nothing to remove
  }
}

export function syncSandboxConfigDir(
  sandboxDir: string,
  realConfigDir: string,
  openerBinary: OpenerBinary
): void {
  fs.mkdirSync(sandboxDir, { recursive: true });

  for (const filename of LINKED_FILENAMES) {
    const source = path.join(realConfigDir, filename);
    const linkPath = path.join(sandboxDir, filename);
    removeIfExists(linkPath);
    if (fs.existsSync(source)) {
      fs.symlinkSync(source, linkPath);
    }
  }

  fs.writeFileSync(path.join(sandboxDir, 'yazi.toml'), buildOpenerYaziToml(openerBinary), 'utf8');
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test`
Expected: PASS, all 6 assertions across the 5 tests succeed.

- [ ] **Step 5: Commit**

```bash
git add src/sandboxConfig.ts src/sandboxConfig.test.ts
git commit -m "feat: build sandboxed yazi config directory with Hand-off opener"
```

**Note for Task 9:** the exact `[open]`/`[opener]` TOML keys above (`prepend_open`, `url`, `use`) are based on yazi's documented opener-rule format as of mid-2026, but haven't been validated against a real running `yazi` yet. Task 9 includes a manual step to confirm the sandbox config loads without a parse error and to adjust `buildOpenerYaziToml` in this file if yazi's actual schema differs.

---

### Task 6: Terminal options builder

**Files:**
- Create: `src/terminalOptions.ts`
- Test: `src/terminalOptions.test.ts`

**Interfaces:**
- Consumes: `WorkspaceFolderLike`, `resolveInitialCwd` from `./cwd.js` (Task 4).
- Produces: `TerminalOptionsLike` interface and `buildTerminalOptions(sandboxDir, useSandbox, workspaceFolders): TerminalOptionsLike`, used by Task 7 (`session.ts`). This file has **no `vscode` import** — kept pure and testable on purpose.

- [ ] **Step 1: Write the failing test**

```ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildTerminalOptions } from './terminalOptions.js';

test('sets YAZI_CONFIG_HOME and cwd when sandbox is enabled and a workspace is open', () => {
  const options = buildTerminalOptions('/sandbox', true, [{ uri: { fsPath: '/repo' } }]);
  assert.equal(options.name, 'Yazi');
  assert.equal(options.cwd, '/repo');
  assert.equal(options.env.YAZI_CONFIG_HOME, '/sandbox');
});

test('omits YAZI_CONFIG_HOME when sandbox is disabled (e.g. on Windows)', () => {
  const options = buildTerminalOptions('/sandbox', false, [{ uri: { fsPath: '/repo' } }]);
  assert.equal(options.env.YAZI_CONFIG_HOME, undefined);
});

test('has no cwd override when no workspace folders are open', () => {
  const options = buildTerminalOptions('/sandbox', true, undefined);
  assert.equal(options.cwd, undefined);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL — `Cannot find module './terminalOptions.js'`.

- [ ] **Step 3: Write minimal implementation**

```ts
import { resolveInitialCwd, type WorkspaceFolderLike } from './cwd.js';

export interface TerminalOptionsLike {
  name: string;
  cwd?: string;
  env: Record<string, string>;
}

export function buildTerminalOptions(
  sandboxDir: string,
  useSandbox: boolean,
  workspaceFolders: readonly WorkspaceFolderLike[] | undefined
): TerminalOptionsLike {
  const cwd = resolveInitialCwd(workspaceFolders);
  const env: Record<string, string> = {};
  if (useSandbox) {
    env.YAZI_CONFIG_HOME = sandboxDir;
  }
  return { name: 'Yazi', cwd, env };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test`
Expected: PASS, all 3 assertions succeed.

- [ ] **Step 5: Commit**

```bash
git add src/terminalOptions.ts src/terminalOptions.test.ts
git commit -m "feat: build yazi terminal launch options (cwd + env)"
```

---

### Task 7: Session manager (vscode-API glue)

**Files:**
- Create: `src/session.ts`

**Interfaces:**
- Consumes: `buildTerminalOptions` from `./terminalOptions.js` (Task 6).
- Produces: `YaziSessionManager` class with `toggle(workspaceFolders): void` and `dispose(): void`, used by Task 8 (`extension.ts`).

This file imports `vscode`, which only resolves inside the extension host — it is **not covered by `npm test`**. Correctness here is verified manually in Task 8's and Task 9's Extension Development Host checks. The only automated check for this file is that it type-checks and bundles cleanly.

- [ ] **Step 1: Write `src/session.ts`**

```ts
import * as vscode from 'vscode';
import { buildTerminalOptions } from './terminalOptions.js';

export class YaziSessionManager {
  private terminal: vscode.Terminal | undefined;
  private visible = false;
  private readonly disposables: vscode.Disposable[] = [];

  constructor(private readonly sandboxDir: string, private readonly useSandbox: boolean) {
    this.disposables.push(
      vscode.window.onDidCloseTerminal((closed) => {
        if (closed === this.terminal) {
          this.terminal = undefined;
          this.visible = false;
        }
      })
    );
  }

  toggle(workspaceFolders: readonly vscode.WorkspaceFolder[] | undefined): void {
    if (!this.terminal) {
      const options = buildTerminalOptions(this.sandboxDir, this.useSandbox, workspaceFolders);
      this.terminal = vscode.window.createTerminal({
        name: options.name,
        cwd: options.cwd,
        env: options.env,
      });
      this.terminal.sendText('yazi', true);
      this.terminal.show();
      this.visible = true;
      return;
    }

    if (this.visible) {
      vscode.commands.executeCommand('workbench.action.togglePanel');
      this.visible = false;
    } else {
      this.terminal.show();
      this.visible = true;
    }
  }

  dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
```

- [ ] **Step 2: Type-check and bundle**

Run: `npm run typecheck && npm run compile`
Expected: both succeed with no errors. This confirms `session.ts` compiles against the real `vscode` type definitions even though it isn't unit-tested.

- [ ] **Step 3: Commit**

```bash
git add src/session.ts
git commit -m "feat: add YaziSessionManager for reveal-or-create/hide toggling"
```

---

### Task 8: Wire activation, register the Toggle Command, and verify end-to-end toggling

**Files:**
- Modify: `src/extension.ts` (replaces the Task 1 placeholder)
- Modify: `package.json` (adds keybinding)

**Interfaces:**
- Consumes: `detectOpenerBinary` (Task 2), `isYaziAvailable` (Task 3), `getRealYaziConfigDir`/`syncSandboxConfigDir` (Task 5), `YaziSessionManager` (Task 7).
- Produces: the fully wired `activate()`/`deactivate()` entry point.

- [ ] **Step 1: Replace `src/extension.ts`**

```ts
import * as vscode from 'vscode';
import * as path from 'node:path';
import { detectOpenerBinary } from './hostDetection.js';
import { isYaziAvailable } from './yaziAvailability.js';
import { getRealYaziConfigDir, syncSandboxConfigDir } from './sandboxConfig.js';
import { YaziSessionManager } from './session.js';

export function activate(context: vscode.ExtensionContext): void {
  const useSandbox = process.platform !== 'win32';
  const sandboxDir = path.join(context.globalStorageUri.fsPath, 'yazi-sandbox');

  if (useSandbox) {
    try {
      const openerBinary = detectOpenerBinary(vscode.env.appName);
      syncSandboxConfigDir(sandboxDir, getRealYaziConfigDir(), openerBinary);
    } catch (err) {
      console.error('Yazi Integration: failed to sync sandbox config directory', err);
    }
  }

  const sessionManager = new YaziSessionManager(sandboxDir, useSandbox);
  context.subscriptions.push(sessionManager);

  context.subscriptions.push(
    vscode.commands.registerCommand('yaziIntegration.toggle', () => {
      if (!isYaziAvailable()) {
        vscode.window.showErrorMessage(
          'yazi was not found on PATH. Install it from https://yazi-rs.github.io/docs/installation/ to use this extension.'
        );
        return;
      }
      sessionManager.toggle(vscode.workspace.workspaceFolders);
    })
  );
}

export function deactivate(): void {}
```

- [ ] **Step 2: Add the default keybinding to `package.json`**

In the `contributes` object, add a `keybindings` array alongside `commands`:

```json
"keybindings": [
  {
    "command": "yaziIntegration.toggle",
    "key": "ctrl+alt+y",
    "mac": "cmd+alt+y"
  }
]
```

- [ ] **Step 3: Build**

Run: `npm run typecheck && npm run compile`
Expected: both succeed with no errors.

- [ ] **Step 4: Manual verification — toggle open/hide/reuse**

Press F5. In the Extension Development Host, open a real folder (File > Open Folder) so a workspace root exists.

1. Press `cmd+alt+y` (mac) / `ctrl+alt+y` (other). Expected: the integrated Terminal panel opens, running `yazi`, cwd'd to the opened folder.
2. Navigate a directory or two inside yazi (arrow keys / `j`/`k`).
3. Press the keybinding again. Expected: the panel hides.
4. Press the keybinding a third time. Expected: the panel reappears showing the **same** yazi process at the directory you navigated to in step 2 — not restarted at the workspace root. This confirms the persistent-per-window session behavior.
5. Close the Extension Development Host window entirely, then relaunch via F5 and repeat step 1. Expected: a **fresh** yazi session starts at the workspace root (the old one was torn down with the window, per VSCode's default terminal teardown — no custom kill logic needed).

- [ ] **Step 5: Manual verification — fail-soft when yazi is missing**

Temporarily rename or move the `yazi` binary off `PATH` (or test in an environment without it), relaunch the Extension Development Host, and invoke "Yazi: Toggle" from the Command Palette.
Expected: no error at extension activation; an error notification appears only when the command is invoked, reading "yazi was not found on PATH...". Restore `yazi` on `PATH` afterward.

- [ ] **Step 6: Commit**

```bash
git add src/extension.ts package.json
git commit -m "feat: wire up Toggle Command with sandbox sync and fail-soft PATH check"
```

---

### Task 9: Manual verification of Hand-off (yazi → editor tab)

**Files:** none (verification-only task; may produce a follow-up fix to `src/sandboxConfig.ts` from Task 5 if yazi's opener TOML schema doesn't match).

**Interfaces:** none produced; this task validates the integration of every prior task's output against a real `yazi` binary.

- [ ] **Step 1: Confirm the sandbox config loads without a parse error**

In a real terminal (not the extension), find the sandbox path the extension used in Task 8 (log it temporarily via `console.log(sandboxDir)` in `activate()` if needed, or compute it: `<extension global storage path>/yazi-sandbox` — the exact global storage path is printed by VSCode if you run `Developer: Open Extension Logs Folder` and look for this extension's folder, or you can inspect `context.globalStorageUri.fsPath` directly). Run:

```bash
YAZI_CONFIG_HOME=<sandboxDir> yazi --debug
```

Expected: yazi starts without printing a TOML parse error referencing `yazi.toml`. If it does error, read the message, fix the key names/structure in `buildOpenerYaziToml` in `src/sandboxConfig.ts` (Task 5) to match, update `sandboxConfig.test.ts`'s regex assertions to match the corrected output, rerun `npm test`, then rebuild (`npm run compile`) and repeat this step.

- [ ] **Step 2: Confirm Hand-off opens a file in a real editor tab**

With the fix (if any) from Step 1 applied and rebuilt, press F5, open a real folder with a few files in the Extension Development Host, and invoke the Toggle Command.

1. In the yazi terminal, navigate to any text file.
2. Press Enter (or your yazi "open" key) on that file.

Expected: the Extension Development Host window opens that file as a real editor tab (not `$EDITOR` taking over the terminal). The yazi terminal panel remains open/usable underneath.

- [ ] **Step 3: Confirm Hand-off targets the correct binary for the host editor**

Repeat Step 2 once inside a plain VSCode window and once inside Cursor (if you have both installed), each with the extension loaded via F5 from that respective editor.
Expected: in VSCode, Hand-off runs `code -g`; in Cursor, `cursor -g` — confirmed by the file opening in the same window that's hosting the yazi terminal in each case (this exercises `detectOpenerBinary`'s `vscode.env.appName` branch end-to-end, which Task 2's unit tests only exercise with synthetic strings).

- [ ] **Step 4: Commit any fixes from Step 1**

If `buildOpenerYaziToml` or its test needed changes:

```bash
git add src/sandboxConfig.ts src/sandboxConfig.test.ts
git commit -m "fix: correct yazi opener TOML schema based on real yazi validation"
```

If no fixes were needed, no commit is required for this task.

---

## Self-Review Notes

- **Spec coverage:** every CONTEXT.md/ADR decision maps to a task — shelling out to real yazi (Task 8), Toggle Command + native Terminal panel (Tasks 7–8), persistent session per window (Task 7, verified Task 8 Step 4), workspace-root cwd with no auto-follow (Task 4/6), Hand-off via `code -g`/`cursor -g` (Task 2, verified Task 9), Sandbox Config Directory via symlinks + `YAZI_CONFIG_HOME` (Task 5), Windows gap (Task 5/8's `useSandbox` flag), fail-soft PATH check (Task 3, verified Task 8 Step 5), multi-root → first folder (Task 4), no custom kill logic (Task 8 Step 4.5), personal-use scope (Task 1 — no marketplace packaging steps included).
- **Placeholder scan:** no TBD/TODO markers; the one open uncertainty (exact yazi TOML opener schema) is called out explicitly in Task 5's note and given a concrete verification-and-fix procedure in Task 9, not left vague.
- **Type consistency:** `WorkspaceFolderLike` (Task 4) is reused unchanged by `terminalOptions.ts` (Task 6); `OpenerBinary` (Task 2) is reused unchanged by `sandboxConfig.ts` (Task 5) and `extension.ts` (Task 8); `TerminalOptionsLike`/`buildTerminalOptions` (Task 6) is consumed unchanged by `session.ts` (Task 7).
