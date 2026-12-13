# Panel map

The console runs one paste file. The work code lives in short functions in
`40-work.js` and `45-work-lanes.js`. This map uses the 1,300-line artifact.

| ID | What it is | Selector that opens it | Function that paints it | Source | Artifact |
| --- | --- | --- | --- | --- | --- |
| `#dqc-panel` | Root quest panel | Boot calls `mount()`. The `#dqc-bubble` button calls `mount()` again. | `mount()` | `src/30-panel.js:65` | `discord-quest-completer.js:399` |
| `#dqc-bubble` | Small QC chip shown after Hide | `#dqc-hide` calls `hide()`, which calls `bubble()` | `bubble()` | `src/30-panel.js:141` | `discord-quest-completer.js:472` |
| `#dqc-chart` | Quest status, daily count, seven days and four weeks | It sits inside the root panel | `tally()` | `src/40-work.js:89` | `discord-quest-completer.js:595` |
| `#dqc-queue` | Active quest queue | It sits inside the root panel | `tally()` | `src/40-work.js:89` | `discord-quest-completer.js:595` |
| `#dqc-body [data-list]` | Quest card list | It sits inside the root panel | `render()` | `src/40-work.js:154` | `discord-quest-completer.js:660` |
| `#dqc-log` | Activity log | It sits inside the root panel | `log()` | `src/30-panel.js:22` | `discord-quest-completer.js:359` |
| `#dqc-foot` | Count, lane limit, pause all and footer | It sits inside the root panel | `tally()` | `src/40-work.js:89` | `discord-quest-completer.js:595` |

The panel does not have tabs or separate windows. These IDs are regions of the
same root panel. The only selector that opens a hidden panel is `#dqc-bubble`.

| `#dqc-doctor` | Setup check screen | The `#dqc-doctor-open` button opens it | `openDoctor()` | `src/45-work-lanes.js:116` | `discord-quest-completer.js:790` |
