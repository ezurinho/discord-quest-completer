# Research for round 51

Date: 2026-12-13

## 1. Make the setup check a real modal dialog

Source: [WAI-ARIA Authoring Practices, Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)

The pattern says focus moves into the dialog when it opens, Tab stays inside
it, Escape closes it, and focus returns to the button that opened it. The
current "Check my setup" screen is only a hidden div. A keyboard user can tab
into the page behind it and cannot close it with Escape.

Borrow: `role="dialog"`, `aria-modal="true"`, a labelled heading, focus on the
close button, a Tab guard and Escape close with focus return.

## 2. Show whether the work fits before each deadline

Sources:
- [MDN: Intl.RelativeTimeFormat](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/RelativeTimeFormat)
- [W3C WAI: Complex Images](https://www.w3.org/WAI/tutorials/images/complex/)

The runway lists hours left but not the work left. A quest with 2 hours left
and 3 hours of video is already late. `Intl.RelativeTimeFormat` gives a clear
locale-aware "in 6 hours" label for the screen reader. The WAI guidance says a
chart needs a short name and a full text alternative, so the row also needs
the work value and the fit state in words.

Borrow: a cumulative serial work estimate for the next four dated quests. The
row shows hours left, work left and `fits`, `late` or `manual`. The bar shows
work as a share of the time window. The aria label gives every value.

## 3. Coalesce drag writes into one frame

Source: [MDN: Window.requestAnimationFrame()](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame)

The panel currently writes `left` and `top` on every pointermove event. A
high-rate mouse can send several events in one frame, so the browser reads and
writes layout more than it paints.

Borrow: store the latest pointer position and write the panel position once
per animation frame. Cancel the pending frame on pointerup. The panel still
follows the pointer, with less layout work.
