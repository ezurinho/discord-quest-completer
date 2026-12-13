# Research for round 53

Date: 2026-12-13

## 1. Orbs are a currency, not a quest count

Source: [Discord Quests FAQ](https://support.discord.com/hc/en-us/articles/22225719947543-Discord-Quests-FAQ)

The FAQ says a quest pays a reward when the task is complete, and the reward is
claimed in a separate step. The amount differs per quest. The panel already
shows the total and the split by state, but a total with no target is hard to
read after a few weeks.

Borrow: an Orb goal. The user picks a target from a short list, and the bar
counts claimed Orbs toward it. The value is a device setting, not account data.

## 2. The quest store lists the reward and the task key

Source: [Discord Userdoccers: Quests](https://docs.discord.food/resources/quests)

The quest object carries `config.rewards` and the task map. The key names and
the task shape can change between client builds, which is why this repo reads
them with fallbacks. The task object depends only on the quest config.

Borrow: cache the parsed task per config object with a `WeakMap`. A render
calls `taskOf` for every quest many times; the cache removes the repeat parse
and a replaced config is parsed again.

## 3. Storage can fail, and the check should say so

Source: [MDN: Window.localStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage)

MDN says `localStorage` throws when the browser blocks storage, for example in
private mode or when the quota is full. A saved goal, a pause and the journal
all depend on it. The setup check should test it, not assume it.

Borrow: a **Panel storage** row that writes, reads and removes a probe key.
The row says `read and write` or `blocked`.

## 4. A control needs a name and a keyboard path

Source: [MDN: progressbar role](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/progressbar_role)

A progress control needs a name and its current value in text. The Orb goal is
a real button, so Enter and Space work without a custom key handler, and its
`aria-label` names the goal, the claimed Orbs and the percent.

Borrow: a flat button with a visible value and a full label on every render.
