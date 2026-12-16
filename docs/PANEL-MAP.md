# Panel map

The console runs one paste file. The work code lives in short functions in
`40-work.js` and `45-work-lanes.js`. This map uses the 1290-line artifact.

| ID | What it is | Selector that opens it | Function that paints it | Source | Artifact |
| --- | --- | --- | --- | --- | --- |
| `#dqc-panel` | Root quest panel | Boot calls `mount()`. The `#dqc-bubble` button calls `mount()` again. | `mount()` | `src/30-panel.js:74` | `discord-quest-completer.js:365` |
| `#dqc-bubble` | Small QC chip shown after Hide | `#dqc-hide` calls `hide()`, which calls `bubble()` | `bubble()` | `src/30-panel.js:157` | `discord-quest-completer.js:445` |
| `#dqc-chart` | Quest status, daily count, seven days, four weeks, deadline runway, quest mix, Orbs by state, Orb goal, ready Orbs strip, claim-all bar, hidden filter, pinned filter, hidden reset, type filter, reward filter, Orbs floor, auto filter, fit filter and select all | It sits inside the root panel | `tally()` | `src/40-work.js:97` | `discord-quest-completer.js:583` |
| `#dqc-focus` | Next up card at the top of the chart | It sits inside the chart | `renderFocus()` | `src/40-work.js:173` | `discord-quest-completer.js:659` |
| `#dqc-queue` | Active quest queue | It sits inside the root panel | `tally()` | `src/40-work.js:97` | `discord-quest-completer.js:583` |
| `#dqc-body [data-list]` | Quest card list | It sits inside the root panel | `render()` | `src/40-work.js:175` | `discord-quest-completer.js:661` |
| `#dqc-log` | Activity log | It sits inside the root panel | `log()` | `src/30-panel.js:24` | `discord-quest-completer.js:320` |
| `#dqc-foot` | Count, lane limit and footer (save report, copy summary, copy plan, density, alert toggle, pace) | It sits inside the root panel | `tally()` | `src/40-work.js:97` | `discord-quest-completer.js:583` |

The panel does not have tabs or separate windows. These IDs are regions of the
same root panel. The only selector that opens a hidden panel is `#dqc-bubble`.

| `#dqc-doctor` | Setup check screen | The `#dqc-doctor-open` button opens it | `openDoctor()` | `src/45-work-lanes.js:110` | `discord-quest-completer.js:794` |
