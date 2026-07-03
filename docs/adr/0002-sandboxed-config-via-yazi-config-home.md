# Wire up the Hand-off opener via a sandboxed YAZI_CONFIG_HOME, not a direct edit to the user's config

Hand-off requires yazi to open files via `code -g`/`cursor -g` instead of `$EDITOR`.
The direct approach — parsing and surgically editing the user's real
`~/.config/yazi/open.toml` — risks a botched edit to files the extension doesn't
own, and leaves cleanup on uninstall ambiguous (do we revert our edit? what if the
user changed it since?).

We chose instead to give the extension its own **Sandbox Config Directory**
(under extension global storage), pointed to via the `YAZI_CONFIG_HOME` env var on
Yazi Sessions the extension launches. It symlinks the user's real `keymap.toml`,
`init.lua`, and theme files so their personal setup keeps working, and adds only
its own `yazi.toml` with `prepend_opener`/`prepend_open` for the Hand-off rule.
Yazi's config is tiered (shipped defaults → flavor → user Tier-3 file) and does not
merge across separate `YAZI_CONFIG_HOME` directories — so this required deliberately
reconstructing the user's Tier-3 file via symlinks rather than just pointing at a
fresh config dir. The result is fully reversible: deleting the extension's storage
removes the sandbox, and the user's real yazi config is never touched. See
[[Sandbox Config Directory]] and [[Opener Config]] in CONTEXT.md.
