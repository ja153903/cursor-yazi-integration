# Context: Yazi-in-VSCode Extension

## Glossary

### Yazi
The external, real `yazi` binary — a mature Rust terminal file manager. Yazi is the
**source of truth** for file-browsing state (current directory, selection, marks,
tabs) when it is running. The extension does not reimplement yazi's UI, keybindings,
or file-listing logic; it shells out to the real process. The extension assumes
yazi is already installed on the user's system — it does not install, bundle, or
manage the yazi binary itself, only detects its presence and configures it. Scope
for v1 is **personal use** (local/dev-mode install, not marketplace-published);
marketplace publishing is a possible later step once the UX is proven out.

### The Extension
The VSCode/Cursor extension being designed in this session. Its role is **integration
glue**: hosting a real yazi process and synchronizing state between yazi and the
editor (e.g., opening files yazi selects, reflecting the editor's active file back
into yazi's cwd). It is not a file manager implementation itself.

### Yazi Session
A running instance of the yazi process hosted by the extension, attached to a VSCode
integrated terminal (or terminal-like surface). Distinct from a plain user-opened
terminal running yazi manually — a Yazi Session is one the extension owns, tracks,
and can communicate with.

### Toggle Command
The user-facing command + keybinding that shows/hides the Yazi Session. Implemented
as reveal/focus/hide of a native VSCode Terminal panel (not a floating overlay —
VSCode's extension API has no true floating/always-on-top panel; a Webview +
embedded xterm.js could visually fake one later, but v1 uses the native Terminal
panel as-is).

A Yazi Session is **persistent per VSCode window**: the Toggle Command reveals-or-creates
it and hides it, but never kills the underlying yazi process just to re-show it.
State (cwd, tabs, marks, selection) survives across toggles within the same window.

A Yazi Session's cwd starts at the **workspace root** and does not auto-follow the
active editor tab in v1 (no VSCode → yazi sync channel exists yet; only Hand-off,
yazi → VSCode, is in scope). cwd changes only from the user driving yazi directly.

### Sandbox Config Directory
An extension-owned directory (under the extension's global storage path) passed to
yazi via the `YAZI_CONFIG_HOME` environment variable when the extension launches a
Yazi Session. It symlinks the user's real `~/.config/yazi/{keymap.toml,init.lua,
theme files}` so their personal setup keeps working, and adds its own `yazi.toml`
using `prepend_opener`/`prepend_open` to layer in the Opener Config without ever
writing to the user's real config files. Fully reversible: deleting the extension's
storage removes the sandbox, the user's real yazi config is untouched.

The Sandbox Config Directory relies on symlinks, which are unreliable on Windows
without Developer Mode/admin rights. **v1 targets macOS/Linux only** for this
feature; on Windows, yazi launches with its own default config (no Sandbox, no
Hand-off opener wired up) — a documented gap, not a silent failure.

If `yazi` isn't found on `PATH`, the extension fails soft: no activation-time
warning, no blocked startup. The error only surfaces when the user invokes the
Toggle Command and the launch fails — a notification pointing to yazi's install
docs, not a silent no-op or an unhandled exception in the terminal.

If the Toggle Command is invoked with no workspace open, the extension passes no
cwd override at all — yazi launches with whatever its own stock/default behavior
would be (typically the shell's cwd), same as running plain `yazi` from a fresh
terminal. No special-casing beyond "no workspace root → don't override."

In multi-root workspaces, the initial cwd is always the **first folder** in
`vscode.workspace.workspaceFolders` — deterministic, no active-editor tracking.

A Yazi Session terminates via VSCode's default terminal teardown when its owning
window closes — the extension writes no custom process-kill logic; it relies on
the platform already killing child processes of closed terminals.

### Opener Config
The opener rule, defined inside the Sandbox Config Directory's `yazi.toml`, that
points yazi's "open" action at `code -g`/`cursor -g` (chosen via detecting the host
editor through `vscode.env.appName`). This is how Hand-off is wired up — a config
write into the sandbox, not a running IPC channel, and not a write to the user's
real yazi config.

### Hand-off
The act of a file selected/opened inside a Yazi Session being opened as a real
VSCode editor tab. This is the core v1 behavior: yazi is used for navigation, the
hand-off delivers the chosen file to the editor. Distinct from yazi's default
"open" behavior (shelling out to `$EDITOR` inside the terminal), which the
extension replaces or augments.
