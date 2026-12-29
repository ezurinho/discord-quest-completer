# Panel map

The console runs one paste file. The work code lives in short functions in
`40-work.js` and `45-work-lanes.js`. This map uses the 1600-line artifact.

| ID | What it is | Selector that opens it | Function that paints it | Source | Artifact |
| --- | --- | --- | --- | --- | --- |
| `#dqc-panel` | Root quest panel | Boot calls `mount()`. The `#dqc-bubble` button calls `mount()` again. | `mount()` | `src/30-panel.js:97` | `discord-quest-completer.js:360` |
| `#dqc-scroll` | Scroll area for the chart, queue, quest list and log | It sits inside the root panel | `mount()` | `src/30-panel.js:97` | `discord-quest-completer.js:360` |
| `#dqc-bubble` | Small QC chip shown after Hide | `#dqc-hide` calls `hide()`, which calls `bubble()` | `bubble()` | `src/30-panel.js:195` | `discord-quest-completer.js:455` |
| `#dqc-chart` | Quest status, daily count, seven days, four weeks, deadline runway, quest mix, Orbs by state, Orb goal, ready Orbs strip, claim-all bar, hidden filter, pinned filter, hidden reset, type filter, reward filter, Orbs floor, auto filter, fit filter, hide done filter, select all and time budget plan | It sits inside the root panel | `tally()` | `src/40-work.js:68` | `discord-quest-completer.js:568` |
| `#dqc-focus` | Next up card at the top of the chart | It sits inside the chart | `renderFocus()` | `src/40-work.js:130` | `discord-quest-completer.js:630` |
| `#dqc-queue` | Active quest queue | It sits inside the root panel | `tally()` | `src/40-work.js:68` | `discord-quest-completer.js:568` |
| `#dqc-body [data-list]` | Quest card list, including each card `details`/`less` toggle and the `.dqc-detail` line painted by `cardFor()` | It sits inside the root panel | `render()` | `src/40-work.js:132` | `discord-quest-completer.js:632` |
| `#dqc-keys` | Keyboard shortcut help row (hidden until `keys` or `?`) | It sits inside `#dqc-foot`; `[data-keys]` calls `toggleKeys()` | `mount()` | `src/30-panel.js:97` | `discord-quest-completer.js:360` |
| `#dqc-prefs` | Panel preferences dialog: copy or paste a `dqc-prefs` JSON snapshot; `[data-prefs]` calls `togglePrefs()` | `togglePrefs()` | `mount()` | `src/30-panel.js:97` | `discord-quest-completer.js:360` |
| `#dqc-history` | Claim history dialog: list, copy and clear the local claims; `[data-history-open]` calls `toggleHistory()` | `toggleHistory()` | `paintHistory()` | `src/30-panel.js:83` | `discord-quest-completer.js:348` |
| `#dqc-log` | Activity log | It sits inside the root panel | `log()` | `src/30-panel.js:26` | `discord-quest-completer.js:297` |
| `#dqc-foot` | Count, stats in two columns (including the Orb balance) and the tools row (save report, copy summary, copy plan, copy today, copy csv, copy debug, history, prefs, density, alert toggle, notify toggle, hide activity toggle, pace) | It sits inside the root panel | `tally()` | `src/40-work.js:68` | `discord-quest-completer.js:568` |
| `#dqc-agent` | Repo agent line in the footer: last decision, hit rate and blocked count; click or Enter runs a browser cycle | It sits inside `#dqc-foot` | `paintAgent()` | `src/30-panel.js:58` | `discord-quest-completer.js:326` |

The panel does not have tabs or separate windows. These IDs are regions of the
same root panel. The only selector that opens a hidden panel is `#dqc-bubble`.

| `#dqc-doctor` | Setup check screen | The `#dqc-doctor-open` button opens it | `openDoctor()` | `src/45-work-lanes.js:84` | `discord-quest-completer.js:745` |
