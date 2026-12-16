# Round 59 research

## Sources

1. Discord account switching. One Discord client can hold several accounts,
   and the quest store changes with the active account, so every saved choice
   about the list has an owner.
   https://support.discord.com/hc/en-us/articles/360004957991-Switching-Accounts
2. Discord API rate limits. A shared bucket answers 429 when requests arrive
   too fast, and a slower cadence is the way back; the gap must remain a user
   choice rather than a hidden constant.
   https://discord.com/developers/docs/topics/rate-limits
3. MDN Web Docs, "Window.localStorage". Storage can throw in private mode, so
   every read and write keeps a try/catch and falls back to the default.
   https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage

## Competitors

- Questify and QuestUI keep settings per install. Questy runs several
  accounts and keeps each account's state apart.
- Shared gap in this repo after 4.3.93: hidden quests, pauses, the journal and
  the cooldown were per account, while the filter, sort mode, Orb goal, game
  lane limit and video cadence were still one value for the whole device.

## Three ideas

1. **Per-account panel preferences (shipped).** Filter, sort, Orb goal, game
   lane limit and pace save under the account key; an old bare key is adopted
   once and the bare key stays the fallback when no account can be resolved.
2. **Video pace control (shipped).** A footer `pace` toggle cycles `normal`
   (7 to 9.5 s), `slow` (11 to 15 s) and `quick` (5 to 7 s). Both the tick gap
   and the loop timeout read the chosen range, and the tooltip names it.
3. **Pause set reloads on an account switch (shipped).** `syncAccount()` now
   reloads the pause set next to the hidden list and journal, so a switch no
   longer leaves another account's PAUSED pill on a card.

## Notes

- The defaults do not change: normal is the same 7 to 9.5 s range as 4.3.93,
  and the new pref helpers keep the plain localStorage behaviour when no
  account is present, so old tests and old installs read the same values.
