---
paths:
  - "frontend/**/*"
  - "src/components/**/*"
  - "components/**/*"
  - "app/**/*.{tsx,jsx,vue,svelte,css}"
---

<!-- /callista:bootstrap-project adjusts these globs to the real layout. -->

Follow existing design tokens and components before adding new ones. Every screen handles loading, empty, error and long-content states. An error state offers a way forward (retry, skip or go back) and keeps what the user already did; a retry needs a test where the second try succeeds. Errors mark only the field that's wrong (`aria-invalid` and `aria-describedby` on that input). Anything that opens (confirm rows, dialogs, menus) moves focus into itself, closes on Escape, and returns focus to the control that opened it, with an e2e test using `toBeFocused()`. A screen change (opening a screen, or a save or delete that leaves it) moves focus to the new screen's heading, or back to the control that started it on return, tested the same way. Keyboard accessible with visible focus and labelled inputs. Works at mobile and desktop widths. Keep business logic and data fetching out of presentational components.

Results go stale. An action that depends on a derived result (a lookup, validation or preview) refuses or derives again when its input changed since; test editing after the result appears. A load, save or file read that finishes after a newer choice, or after the screen moved on, is dropped (a generation counter or identity check); test it by letting the older one finish last.
