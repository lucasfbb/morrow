# Accessibility and motion

Target: **WCAG 2.2 AA**.

## Measured contrast (text on surface)

Ratios computed with the WCAG formula. Minimum: 4.5 for regular text, 3 for field borders and icons.

### Sunup dark

| Text | `--bg` | `--side` | `--panel` | `--raised` |
| :--- | ---: | ---: | ---: | ---: |
| `--text` | 14.5 | 15.3 | 13.3 | 12.2 |
| `--muted` | 8.5 | 9.0 | 7.8 | 7.2 |
| `--faint` | 6.1 | 6.5 | 5.6 | 5.2 |
| `--accent` | 8.6 | 9.0 | 7.9 | 7.2 |
| `--danger` | 6.6 | 7.0 | 6.1 | 5.6 |
| `--success` | 8.0 | 8.5 | 7.4 | 6.8 |
| `--warning` | 9.7 | 10.2 | 8.9 | 8.2 |
| `--info` | 9.0 | 9.5 | 8.3 | 7.6 |

### Sunup light

| Text | `--bg` | `--side` | `--panel` | `--raised` |
| :--- | ---: | ---: | ---: | ---: |
| `--text` | 16.2 | 14.8 | 17.0 | 17.0 |
| `--muted` | 6.5 | 5.9 | 6.8 | 6.8 |
| `--faint` | 5.0 | 4.6 | 5.3 | 5.3 |
| `--accent` | 6.9 | 6.3 | 7.3 | 7.3 |
| `--danger` | 5.7 | 5.2 | 6.0 | 6.0 |
| `--success` | 5.3 | 4.8 | 5.6 | 5.6 |
| `--warning` | 5.6 | 5.1 | 5.9 | 5.9 |
| `--info` | 5.6 | 5.1 | 5.9 | 5.9 |

### Other pairs

| Pair | Dark | Light |
| :--- | ---: | ---: |
| Primary button text (`--accent-text` on `--accent-solid`) | 6.0 | 6.0 |
| Primary button on hover (`--accent-text` on `--accent-solid-hover`) | 7.4 | 5.0 |
| Red counter (white on `--danger-solid`) | 5.4 | 5.4 |
| Warning counter (`--on-warning` on `--warning-solid`) | 7.8 | 7.8 |
| Field border (`--control-border` on `--panel`) | 3.9 | 3.2 |
| Focus outline (`--focus` on `--bg`) | 8.6 | 6.9 |

Don't put white text on orange (2.8:1) or orange text on a light background (2.7:1). Don't put text on `--success-solid` (3.2:1) or `--info-solid` (3.7:1): use the `-soft` versions with `--success`/`--info` text.

Third-party palettes follow each project's official colors; their contrast is whatever the authors defined.

## Focus and keyboard

- `:focus-visible` with a 2 px `--focus` outline on buttons, links, theme cards and checkboxes. Fields use a `--focus` border + halo.
- Actions that appear on hover (edit, delete on a `.rem`) also appear with `:focus-within`.
- Dialogs return focus when they close (`overlay()`); Esc closes them.
- Every existing shortcut stays (table in the README). A visual change never removes a shortcut.
- Icon-only buttons: always a `title`; an `aria-label` when the `title` isn't enough (for example, a task checkbox: "Complete: task name").

## Don't rely on color alone

- Overdue: color + left border + highlighted date + "OVERDUE" section.
- Issue/PR/alert status: always with text in the badge.
- Connected: green dot + the text "connected".
- Today in the calendar: filled circle on the number, not just the text color.

## Small text and scaling

- Smallest text: 10.5 px, only for uppercase labels (weight 700) and counters.
- The app respects zoom (Ctrl+= / Ctrl+-) and Windows scaling; sizes are in CSS px, which Electron multiplies by the scale factor.
- The minimum window width is 560 px; below 960 px the calendar stacks the day list under the month.

## Motion

| Token | Duration | Use |
| :--- | :--- | :--- |
| `--dur-1` | 90 ms | Color and background on hover |
| `--dur-2` | 140 ms | Press (`scale(.94–.985)`), selection, tree chevron |
| `--dur-3` | 220 ms | Dialog (`pop-in`), toast, welcome (`rise-in`), task check (`check-pop`) |
| `--dur-4` | 420 ms | Plan usage ring |
| `--dur-spring` / `--dur-spring-out` | 560 / 380 ms | A window that grows from a card into the middle of the screen and back ("What's new"), on the springs of `src/core/spring.js` |

Curve: `--ease-out` (`cubic-bezier(.2, .8, .2, 1)`).

Rules:

- Only `opacity` and `transform` in animations; never animate `width`/`height`/`top`. (The growing window also adjusts `border-radius`, so its corners don't stretch.)
- The spring is for something the person opens on purpose and rarely; everyday dialogs keep `pop-in`.
- Nothing loops, except loading indicators while loading.
- With `prefers-reduced-motion: reduce`, the duration tokens go to 0 and a global rule zeroes any remaining animations and transitions (loading indicators stay still).
