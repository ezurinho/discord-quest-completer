# Round 65 research — quest details and keyboard shortcuts

Date: 2026-12-16

## Sources

1. Herzchens/QuestUI — a Vencord quest dashboard with live cards, a compact
   toolbar and a one-row status summary; it shows Orb rewards and status per
   quest and sorts and filters the list.
   https://github.com/Herzchens/QuestUI
2. norvramis/questku — quest dashboard whose cards name the task, reward and
   state; console-only quests are detected and excluded from the queue.
   https://github.com/norvramis/questku
3. devutkal/discord-quest-tracker-n-helper — read-only tracker that lists task
   type, requirements, expiration dates and rewards for each quest and
   recommends setting reminders for expiring quests.
   https://github.com/devutkal/discord-quest-tracker-n-helper
4. Lengader/OrbDesk — dashboard with per-task status, counters and recent
   events; rewards are tied to the account and shown per quest.
   https://github.com/Lengader/OrbDesk
5. W3C WAI-ARIA Authoring Practices, keyboard interface — shortcuts must not
   fire while typing in a text field and must leave browser/assistive
   combinations alone; visible help makes shortcuts discoverable.
   https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/

## Competitors and gap

QuestUI and questku show the reward and state on each card, and the read-only
tracker lists requirements and dates. None of the panels this repo compares
against puts the full requirement, application, reward and enrolled/claimed
dates behind one compact per-card disclosure saved per account, and most rely
on mouse-only controls. This round adds both without changing requests, pacing,
enrollment or claims.

## What shipped

1. **Per-card details** (shipped). Each card gains a lowercase `details` button
   (`less` when open) with `aria-expanded` and a descriptive label. `cardFor()`
   paints a `.dqc-detail` line from `questDetails()`: task type and target
   (seconds for timed work, plain target for activity/achievement), application
   name, Orbs reward, exact local expiry time, and enrolled/claimed times when
   present. A missing task config, app, expiry or enrollment reads `no task
   config`, `unknown`, `no end date` or `not started`. Open ids live in
   `state.expanded`, load per account from `dqc-expanded`, and are part of the
   render signature so the card repaints when toggled.
2. **Keyboard shortcuts and keys help** (shipped). A panel keydown handler
   ignores events from inputs, textareas, selects and contenteditable targets
   and ignores Ctrl/Cmd/Alt combinations. `/` focuses the name box, `a` toggles
   select all visible drivable quests, `p` toggles pause all, `r` resets every
   narrowing filter (state filter, name, type, reward, Orbs floor, auto, fit),
   `d` cycles density, `t` cycles dark → light → rgb, and `?` or Escape toggles
   the help. The footer `keys` control opens the same one-line help list with
   `aria-expanded` and keyboard activation.

## Verification

- `tools/details-keys.test.js` drives the real `mount()`, `cardFor()`,
  `render()` and `toggleDetails()`: detail fields for video, game and activity
  quests, claimed date, missing data, keyboard toggle on the details control,
  per-account reload and isolation, keys help button and `?`/Escape, `/` focus,
  ignored input and Ctrl combos, `a`, `d`, `t`, `p`, and `r` with every filter
  active.
- `npm run check` and `npm run test:panel` run the full unit/smoke suite and
  real-browser screenshots at 320 to 1440 px.

## Limits

- Details are read from the quest config and user status the client already
  exposes; the panel does not fetch extra data and does not translate dates
  beyond the local locale.
- Shortcut handling is attached to the panel, so focus must be inside the
  panel (click any panel control first). `/` moves focus into the name box.
