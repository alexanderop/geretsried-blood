# Geretsried Blood

Read README.md first. Keep the existing Rathaus district usable as the world grows.
Use Blood for the simulation and geometry, GLSL for shaders and a small browser host.
Preserve offline use, keyboard and touch controls, reduced motion and map credits.
Keep hand-built details separate from imported survey data. Cite local references
in README.md and identify staged events as simulations.
When you change the traffic, work in this order:
1. Run pnpm scene after every edit. It takes about a second and says in text what is wrong, when, where and with whom.
2. For every traffic bug that is found, first write a scene that fails because of it, then repair it (README.md, Scenes).
3. Do not weaken a limit in tools/rules.mjs or a scene to make it pass.
4. Run the full check once, at the end.

Run pnpm check before finishing. Inspect visual changes at both tested widths.
Change shared numbers only in names.json. Update the geometry snapshot only for intended changes.
Keep the generated district.bin, traffic.bin, city.wasm and Geretsried.html together with their sources.
Use Conventional Commits.
