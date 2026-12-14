# Panel map

The console runs one paste file. The work code lives in short functions in
`40-work.js` and `45-work-lanes.js`. This map uses the 1,297-line artifact.

| ID | What it is | Selector that opens it | Function that paints it | Source | Artifact |
| --- | --- | --- | --- | --- | --- |
| `#dqc-panel` | Root quest panel | Boot calls `mount()`. The `#dqc-bubble` button calls `mount()` again. | `mount()` | `src/30-panel.js:70` | `discord-quest-completer.js:393` |
| `#dqc-bubble` | Small QC chip shown after Hide | `#dqc-hide` calls `hide()`, which calls `bubble()` | `bubble()` | `src/30-panel.js:153` | `discord-quest-completer.js:473` |
| `#dqc-chart` | Quest status, daily count, seven days, four weeks, deadline runway, quest mix, Orbs by state, Orb goal and the ready Orbs strip | It sits inside the root panel | `tally()` | `src/40-work.js:94` | `discord-quest-completer.js:608` |
| `#dqc-focus` | Next up card at the top of the chart | It sits inside the chart | `renderFocus()` | `src/40-work.js:163` | `discord-quest-completer.js:677` |
| `#dqc-queue` | Active quest queue | It sits inside the root panel | `tally()` | `src/40-work.js:94` | `discord-quest-completer.js:608` |
| `#dqc-body [data-list]` | Quest card list | It sits inside the root panel | `render()` | `src/40-work.js:165` | `discord-quest-completer.js:679` |
| `#dqc-log` | Activity log | It sits inside the root panel | `log()` | `src/30-panel.js:25` | `discord-quest-completer.js:352` |
| `#dqc-foot` | Count, lane limit and footer | It sits inside the root panel | `tally()` | `src/40-work.js:94` | `discord-quest-completer.js:608` |

The panel does not have tabs or separate windows. These IDs are regions of the
same root panel. The only selector that opens a hidden panel is `#dqc-bubble`.

| `#dqc-doctor` | Setup check screen | The `#dqc-doctor-open` button opens it | `openDoctor()` | `src/45-work-lanes.js:114` | `discord-quest-completer.js:808` |
