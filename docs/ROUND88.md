# Round 88 — repo agent

Date: 2026-12-29

## Sources

No web fetch this round: the web quota is exhausted until 2026-12-30 00:00 UTC.
The design comes from the shared repo agent spec (2026-12-29) and the repo's
own checks.

- Shared repo agent spec: one module `agent` with `observe`, `decide`, `act`,
  `learn`, `run_cycle` and `status`; no LLM and no chat.
- Repo checks: `tools/check.js`, `tools/check-english.js`,
  `tools/english-comments.test.js`, `tools/readme.test.js`,
  `tools/build.js --check`, `tools/build-userscript.js --check`,
  `tools/panel-map.test.js`, `tools/panel-remount.test.js`, `SHA256SUMS.txt`,
  version pins in `package.json`, `src/`, `README.md`, `docs/VERIFY.md` and
  `tools/round*.test.js`.
- ezur-bot research agent pattern: OBSERVE, DECIDE with rules, ACT and LEARN
  from memory. Same loop, same report line.

## What changed

- `src/agent.js`: pure core built into the bundle. It runs in Node (the CLI)
  and in the panel (`window.QuestCompleterAgent`). Memory schema version 1
  with `stats`, `blocked` and `history` (200 newest rows).
- `tools/agent-cli.mjs`: `run [--dry-run] [--json]`, `status [--json]` and
  `reset-memory`.
- Checks: version pins (package, lock, banner, setup, README badge and latest
  release link, round test pins), build freshness, checksums, `tools/check.js`,
  English gate, README truth, docs sections, panel map, tests, CI state,
  dependencies and memory validity.
- Actions: `sync_version_pin`, `rebuild_artifacts`, `refresh_checksums`,
  `repair_tools_check`, `fix_failing_tests`, `fix_english_copy`,
  `fix_readme_truth`, `refresh_panel_map`, `fix_docs_round`, `repair_memory`
  and `repair_storage` (panel storage).
- Learning: Laplace prior rate `(wins + 1) / (wins + losses + 2)`, score
  `base * (0.25 + 0.75 * rate)`, blocked after two consecutive failures for
  one kind and context, cleared by a success. The hit rate is total wins over
  total tries.
- Panel: one agent line in the footer (own flat style, light mode included)
  and a click or Enter runs a browser cycle. Memory stays in local storage
  under `dqc-agent-memory` with the same schema.
- Tests: `tools/round458.test.js`; version pins in round427–457,
  `tools/check.js` invariants, `package.json` scripts, `src/README.md`
  fragment table and the paste budget wall (1,300 to 1,600 lines).
