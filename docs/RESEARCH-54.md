# Round 54 research

## Sources

1. MDN, "Using shadow DOM". The panel keeps one host and one style root, so page CSS cannot restyle it.
   https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_shadow_DOM
2. MV3 Extension Dev Hub, "Injecting UI with Shadow DOM Without Breaking the Page". A fixed host, a reset on the host, and one teardown path keep an in-page panel stable.
   https://mv3-extension.com/manifest-v3-architecture-extension-lifecycle/content-scripts-dom-injection/injecting-ui-with-shadow-dom-without-breaking-the-page
3. NHS Turas Design System, "Accessible dashboards". Put the headline measure first, use clear headings, do not use colour alone, and keep controls keyboard reachable.
   https://www.turasdesignsystem.nhs.scot/design/data-visualisation/data-dashboards/accessible-dashboards
4. W3C WAI, "Understanding SC 1.4.3: Contrast (Minimum)". Small text needs a 4.5:1 ratio and controls need 3:1.
   https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
5. Esri, "Dashboard mobile views". On a narrow screen, stack content, cut text, and make touch targets easy to hit.
   https://doc.arcgis.com/en/dashboards/latest/reference/dashboards-on-your-smartphone.htm

## What this means for the panel

- The most important number belongs at the top. The current chart asks the reader to scan five blocks before the quest list.
- A compact panel still needs one clear action. The reader should not have to choose between ten cards to know what to do next.
- Status colour needs a text label. The panel already does this with pills; the new chart keeps the label and adds a large number.
- At 360 px the panel must not use a fixed 344 px width with a 20 px right margin. The width needs a viewport limit.
- The panel lives in the page, not in a shadow root. The style names keep the `dqc-` prefix so they cannot collide with Discord.

## Three ideas for this repo

1. **Next up card.** Pick one selected, supported quest: nearest deadline first, then highest progress. Show its name, progress, ETA and Orbs, with a Focus button that jumps to its card. This removes the "which one now" scan.
2. **Setup rail.** Show account, quest data and storage as three small states in the header. A failed state opens the existing setup screen. This is not in this release; the current setup button still opens the full screen.
3. **Ledger layout.** Replace the rounded card stack with flat rows and a left status rule. Use a serif title, tabular numbers, four large status counts, and one accent colour. This is the UI change in 4.3.81.

The shipped feature is idea 1. The shipped interface is idea 3. Idea 2 stays as the next UI step.
