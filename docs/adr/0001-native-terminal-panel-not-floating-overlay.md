# Use the native VSCode Terminal panel, not a floating overlay

The goal was a "modal" popup for yazi — a centered, floating panel like a tmux
popup or command palette. VSCode's extension API has no true floating/always-on-top
panel; the only surfaces available are the docked Terminal panel (native pty
support) or a Webview Panel confined to an editor-group slot (which could fake a
floating look with a custom `xterm.js` + `node-pty` terminal, at the cost of
reimplementing pty plumbing VSCode already provides for free).

We chose the native Terminal panel for v1, toggled via reveal/focus/hide commands.
It's not visually floating, but it ships with full pty support and zero custom
terminal-rendering code. Revisit the Webview + embedded xterm.js route later if the
docked panel doesn't scratch the itch once used — see [[Toggle Command]] in
CONTEXT.md.
