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
