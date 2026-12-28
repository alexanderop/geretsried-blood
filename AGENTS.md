# Geretsried Blood

Read README.md first. Keep the existing Rathaus district usable as the world grows.
Use Blood for the simulation and geometry, GLSL for shaders and a small browser host.
Preserve offline use, keyboard and touch controls, reduced motion and map credits.
Keep hand-built details separate from imported survey data. Cite local references
in README.md and identify staged events as simulations.
Check in this order:
1. After every edit of the traffic run pnpm scene. It takes about a second and says in text what is wrong, when, where and with whom.
2. When a step works, whatever you changed, run pnpm quick. It takes 1 to 30 seconds, chooses its tests by the changed files and names what it
   skipped (README.md, Quick check). Give the place you work on, such as pnpm quick 2,2. Add --accept if the model is meant to change.
3. Once, when everything is done, run pnpm check. It takes about three minutes, and six if the traffic has to be planned again. Leave the computer alone
   meanwhile, because the last steps measure how smoothly the page runs. Never use it as a loop: if it fails, repair that with 1 and 2
   and the single test that failed, then run it once more.

For every traffic bug that is found, first write a scene that fails because of it, then repair it (README.md, Scenes).
Do not weaken a limit in tools/rules.mjs, a test or a scene to make it pass.
Inspect visual changes at both tested widths. pnpm quick prints the paths of two screenshots.
Change shared numbers only in names.json. Update the geometry snapshot only for intended changes.
Keep the generated district.bin, traffic.bin, city.wasm and Geretsried.html together with their sources.
Use Conventional Commits.
