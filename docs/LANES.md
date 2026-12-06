# Lanes, pauses and limits

The engine runs two lanes and never mixes their cadence.

| Lane | Cadence | Bound |
| --- | --- | --- |
| Video | one quest posts progress at a time, every 7–9.5 s | one request stream per account |
| Game | one heartbeat per stand-in process | 1 by default, up to 3 from the footer |

A finished, blocked or unticked quest releases its slot and the next queued quest
takes it. Clicking a card's status pill pauses that quest only; the other lane
keeps its rhythm and the game lane backfills the freed slot. The pause survives
a re-paste. The console has the same controls:

```js
__dqc.lanes()        // { video, videoLimit, game, gameLimit, active, paused }
__dqc.pause(id)      // stop driving one quest
__dqc.resume(id)     // put it back in the queue
```

A video timestamp is capped at the value the run started from plus the seconds
elapsed, so a lagging store cannot report more video than the clock allows.
`STREAM`, `ACHIEVEMENT`, `PLAY_ON_XBOX` and `PLAY_ON_PLAYSTATION` quests are
labelled **NOT AUTOMATABLE** and never enrolled.

Automating the account breaks Discord's Terms of Service; flagging or
termination is a real outcome. The script sends nothing until **Start** is on,
and it never reads or stores your token.
