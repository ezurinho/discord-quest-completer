# Panel map

The console runs one paste file. The work code lives in short functions in
`40-work.js` and `45-work-lanes.js`. This map uses the 1,300-line artifact.

| ID | What it is | Selector that opens it | Function that paints it | Source | Artifact |
| --- | --- | --- | --- | --- | --- |
| `#dqc-panel` | Root quest panel | Boot calls `mount()`. The `#dqc-bubble` button calls `mount()` again. | `mount()` | `src/30-panel.js:61` | `discord-quest-completer.js:392` |
| `#dqc-bubble` | Small QC chip shown after Hide | `#dqc-hide` calls `hide()`, which calls `bubble()` | `bubble()` | `src/30-panel.js:137` | `discord-quest-completer.js:465` |
| `#dqc-chart` | Quest status, daily count, seven days and four weeks | It sits inside the root panel | `tally()` | `src/40-work.js:78` | `discord-quest-completer.js:576` |
| `#dqc-queue` | Active quest queue | It sits inside the root panel | `tally()` | `src/40-work.js:78` | `discord-quest-completer.js:576` |
| `#dqc-body [data-list]` | Quest card list | It sits inside the root panel | `render()` | `src/40-work.js:142` | `discord-quest-completer.js:640` |
| `#dqc-log` | Activity log | It sits inside the root panel | `log()` | `src/30-panel.js:20` | `discord-quest-completer.js:355` |
| `#dqc-foot` | Count, lane limit, pause all and footer | It sits inside the root panel | `tally()` | `src/40-work.js:78` | `discord-quest-completer.js:576` |

The panel does not have tabs or separate windows. These IDs are regions of the
same root panel. The only selector that opens a hidden panel is `#dqc-bubble`.

| `#dqc-doctor` | Setup check screen | The `#dqc-doctor-open` button opens it | `openDoctor()` | `src/45-work-lanes.js:103` | `discord-quest-completer.js:757` |
