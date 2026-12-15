# Round 58 research

## Sources

1. Herzchens/QuestUI. The Vencord quest dashboard groups claimed, claimable
   and ignored quests, and offers claim-all and ignore controls. It confirms
   that a ready reward should be claimable without opening every card, and
   that a noisy quest needs a way out of the list.
   https://github.com/Herzchens/QuestUI
2. Discord Support, "Discord Quests FAQ". A completed quest is claimed from
   the quest bar or Quest Home; the reward and its claim step are separate.
   A claim-all control must send each claim, not assume the reward is taken.
   https://support.discord.com/hc/en-us/articles/22225719947543-Discord-Quests-FAQ
3. Discord Support, "Discord Orbs FAQ". Orbs are the reward people compare
   between quests. A one-line summary carries the ready Orbs, the nearest
   deadline and the best reward.
   https://support.discord.com/hc/en-us/articles/30593690165783-Discord-Orbs-FAQ
4. W3C WAI, "ARIA22: Using role=status to present status messages". A change
   that does not take focus needs a polite status message; a title count is
   an extra cue, not the only one.
   https://www.w3.org/WAI/ARIA/Techniques/ARIA22
5. MDN Web Docs, "WebAudio API best practices" and "AudioContext". Browsers
   create or resume audio inside a user gesture: the Start click is the right
   moment to create the context, and a missing audio API is a silent fallback.
   https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices
   https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/AudioContext

## Competitors

- QuestUI and Questify show claim-all and per-quest ignore/hide, plus ready
  notices. questku adds type and reward filters and select-all.
- QuestCompleter and Questcord auto-enroll, rank by expiry and claim in their
  own lane. Questy runs several accounts.
- Shared gap in this repo after 4.3.92: no claim-all bar, no per-quest hide
  with persistence, no ready beep or tab-title count, and no short summary
  for pasting into a message.

## Three ideas

1. **Claim-all bar (shipped).** One button beside the ready Orbs strip shows
   `claim all (N)`. The first click arms an inline confirm for six seconds,
   the second loops every ready unclaimed visible quest through the existing
   `claim(quest, true)`, so the shared request queue, 429 cooldown and single
   retry apply unchanged. The log ends with `claimed X of N`.
2. **Hidden quests (shipped).** Each card has a `hide` control. Hidden quests
   leave the visible list, the queue, the time left and the selection default,
   but the full-list counts stay the same. A `hidden (N)` chip opens the
   hidden filter; the chart header shows `N hidden · show` to restore them.
   The set is saved per account.
3. **Ready alert and copy summary (shipped).** A saved `alert off/on` footer
   control creates the AudioContext on Start (or when switched on), beeps once
   for a new ready quest and prefixes the tab title with `(N ready)`. No audio
   API is silent. `copy summary` copies ready Orbs, next deadline, state
   counts and the top quest as plain text.

## What shipped

- `claim all (N)` button with inline confirm, busy state and `claimed X of N`.
- Hide button on each card, `hidden (N)` filter, `N hidden · show` reset,
  hidden empty state and per-account `dqc-hidden` storage.
- `alert off/on` footer toggle, short WebAudio beep, `(N ready)` tab title.
- `copy summary` footer control and the plain-text summary helper.
- The `.dqc-fill` bar no longer animates width for 300 ms; it uses a 160 ms
  transform/opacity transition and stops under reduce motion. Visible filter,
  doctor, queue and footer labels render lowercase.
- Tests: `tools/claim-all.test.js`, `tools/hide-quest.test.js`,
  `tools/alert-summary.test.js`, and the updated filter count in
  `tools/panel-filter.test.js`.
