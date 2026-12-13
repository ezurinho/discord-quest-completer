# Research for round 52

Date: 2026-12-13

## 1. Claiming is a separate step

Source: [Discord Quests FAQ](https://support.discord.com/hc/en-us/articles/22225719947543-Discord-Quests-FAQ)

The FAQ says a completed quest still needs **Claim Reward**. Completing the
task does not credit the reward. The panel already marks a failed claim, but it
does not show how many Orbs sit in that state.

Borrow: a bar that splits Orbs by state, so unclaimed rewards are visible as a
number, not only as a red pill on one card.

## 2. Reward amounts differ per quest

Source: [Discord Orbs FAQ](https://support.discord.com/hc/en-us/articles/30593690165783-Discord-Orbs-FAQ)

Orbs are the quest reward currency, and the amount depends on the quest. A
count of quests is not a count of rewards: five quests can pay 25 Orbs or 150.
The footer already sums Orbs, but it mixes claimed and unclaimed rewards.

Borrow: sum Orbs per state (claimed, ready, running, waiting) and show the
share in one flat stacked bar.

## 3. A chart needs a text alternative

Source: [W3C WAI: Complex Images](https://www.w3.org/WAI/tutorials/images/complex/)

The tutorial says a complex image needs a short label and a full text
alternative with the data. The bar is a `role="img"`, so its label must name
all four values, and the visible key must repeat them.

Borrow: `aria-label="Orbs: 25 claimed, 10 ready, 15 running, 50 waiting"` plus
a visible `Claimed 25` / `Ready 10` key.
