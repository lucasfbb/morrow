# Tokens

Source: [`src/renderer/styles/tokens.css`](../../src/renderer/styles/tokens.css). Loaded before `src/renderer/styles/app.css` in `src/renderer/index.html`.

## How the theme is chosen

- `:root` has `color-scheme: light dark`; `data-theme="light"` or `"dark"` pins one of them. Without `data-theme` (the "Sunup" theme, which follows Windows), the system preference applies.
- Each Sunup semantic token is `light-dark(light-value, dark-value)`.
- Third-party palettes (`src/renderer/theme/themes.js`) set `data-theme` by type (light/dark) and override, through inline style, surfaces, text, lines, accent, states and syntax (`themeVars()`). **Status, scales, typography and motion still come from here**, so overdue red is red in any theme.
- The window opens with the theme's background (`src/main/window.js`, `backgroundColor`): `#131726` in dark, `#F8F9FC` in light.

## Primitives

### Brand (kit)

| Token | Value |
| :--- | :--- |
| `--sunup-sun` | `#FF6A3D` |
| `--sunup-night` | `#171B2E` |
| `--sunup-paper` | `#F4F6FA` |
| `--sunup-sky` | `#5B74F0` |
| `--sunup-dawn` | `#FFF6EF` |
| `--sunup-muted` | `#AAB3CB` |

### Color scales

| Family | Values |
| :--- | :--- |
| Night (Noite) | 1000 `#090B14` · 950 `#0E111D` · 900 `#131726` · 850 `#1A1F31` · 800 `#20263A` · 750 `#262D43` · 700 `#2C344C` · 600 `#3D4765` · 500 `#5B6685` · 400 `#707B9B` · 300 `#8D97B4` · 200 `#AAB3CB` |
| Paper (Papel) | 0 `#FFFFFF` · 50 `#F8F9FC` · 100 `#F4F6FA` · 150 `#ECEFF6` · 200 `#E3E8F1` · 300 `#D8DEEA` · 400 `#BEC7D8` · 500 `#8892A6` |
| Ink (Tinta) | 900 `#171B2E` · 600 `#525A73` · 500 `#636B84` |
| Sun (Sol) | 400 `#FF8A63` · 500 `#FF6A3D` · 600 `#F2552A` |
| Sky (Céu) | 400 `#9DB0FF` · 500 `#5B74F0` · 700 `#3249C4` |
| Red | 400 `#FF6E85` · 600 `#CC2446` · 700 `#C0203F` |
| Green | 400 `#4CC38A` · 500 `#30A46C` · 700 `#1A774A` |
| Amber | 400 `#F1B53D` · 500 `#E5A33A` · 700 `#925600` |
| Cyan | 400 `#58C7DE` · 500 `#1391AB` · 700 `#0B6E84` |
| Third-party | `--brand-openai` `#10A37F` (only the ChatGPT logo background) · `--logo-plate` `#FFFFFF` (behind client and service logos) |

## Semantic tokens

| Token | Light | Dark | Use |
| :--- | :--- | :--- | :--- |
| `--bg` | paper-50 | night-900 | Main area, editor, fields |
| `--side` | paper-150 | night-950 | Sidebar, areas bar, client card |
| `--panel` | white | night-850 | Rows and cards |
| `--raised` | white | night-800 | Dialogs, palette, toast |
| `--sunken` | paper-150 | night-1000 | Tracks, recessed areas |
| `--text-strong` | ink-900 | paper-100 | Headings, selected item |
| `--text` | ink-900 | paper-200 | Text |
| `--muted` | ink-600 | night-200 | Secondary text |
| `--faint` | ink-500 | night-300 | Metadata, labels |
| `--disabled` | paper-500 | night-500 | Disabled (no contrast requirement) |
| `--border` | paper-300 | night-700 | Card borders |
| `--border-strong` | paper-400 | night-600 | Buttons, chips |
| `--divider` | paper-300 | night-750 | Region separators |
| `--control-border` | `#858FA5` | night-400 | Fields (≥ 3:1) |
| `--hover` / `--pressed` | ink 5% / 9% | cool white 5.5% / 9% | Background on hover / press |
| `--active`, `--selected` | blue 9% | blue 16% | Selected item, light accent background |
| `--selection` | blue 18% | blue 32% | Text selection |
| `--accent` | sky-700 | sky-400 | Link, active icon, issue key |
| `--accent-2` | sky-500 | sky-400 | Strokes: quote, selected cell, resize |
| `--accent-solid` | sun-500 | sun-500 | Primary button, today, checked boxes |
| `--accent-solid-hover` | sun-600 | sun-400 | Primary button hover |
| `--accent-text` | ink-900 | ink-900 | Text on `--accent-solid` (never white: 2.8:1) |
| `--focus` | sky-700 | sky-400 | Focus outline |
| `--danger` / `-solid` / `-soft` | red-700 / 600 / 10% | red-400 / 600 / 16% | Error, overdue, alert |
| `--success` / `-solid` / `-soft` | green-700 / 500 / 11% | green-400 / 500 / 17% | Connected, approved |
| `--warning` / `-solid` / `-soft` | amber-700 / 500 / 14% | amber-400 / 500 / 17% | Warning, unsaved |
| `--info` / `-solid` / `-soft` | cyan-700 / 500 / 10% | cyan-400 / 500 / 17% | In progress |
| `--overdue`, `--overdue-soft` | = danger | = danger | Overdue |
| `--on-solid` / `--on-warning` | white / ink-900 | same | Text on a status background |
| `--highlight` | yellow 38% | yellow 28% | `==mark==`, search result |
| `--code`, `--code-bg`, `--syn-*` | see file | see file | Inline code, blocks and syntax |
| `--shadow-1/2/3`, `--overlay` | light shadows | darker shadows | Elevation and dialog backdrop |
| `--shadow-float` | ink 18% | black 45% | Over other programs: the floating button and its panel |
| `--scrollbar`, `--scrollbar-hover` | ink 20/34% | cool white 16/28% | Scrollbar (shows on hover) |
| `--ring` | | | `0 0 0 2px var(--bg), 0 0 0 4px var(--focus)` |

Old aliases (`--ui`, `--prose`, `--mono`, `--shadow`) still work and point to the new ones.

## Scales

| Group | Tokens |
| :--- | :--- |
| Space | `--sp-0` 2 · `--sp-1` 4 · `--sp-1h` 6 · `--sp-2` 8 · `--sp-3` 12 · `--sp-4` 16 · `--sp-5` 20 · `--sp-6` 24 · `--sp-8` 32 |
| Radius | `--r-xs` 4 · `--r-sm` 7 · `--r-md` 10 · `--r-lg` 12 · `--r-xl` 16 · `--r-pill` 999 |
| Typeface | `--font-display` Outfit (page, section and dialog titles) · `--font-ui` and `--font-prose` Inter · `--font-mono` JetBrains Mono |
| Font size | `--fs-2xs` 10.5 · `--fs-xs` 11.5 · `--fs-sm` 12.5 · `--fs-md` 13.5 · `--fs-lg` 15 · `--fs-xl` 18 · `--fs-2xl` 26 |
| Weight | `--fw-regular` 400 · `--fw-medium` 500 · `--fw-semibold` 600 · `--fw-bold` 700 |
| Line height | `--lh-tight` 1.25 · `--lh-ui` 1.4 · `--lh-prose` 1.7 |
| Controls | `--ctrl-xs` 22 · `--ctrl-sm` 26 · `--ctrl-md` 32 · `--ctrl-lg` 36 |
| Icons | `--icon-sm` 14 · `--icon-md` 16 · `--icon-lg` 18 |
| Dimensions | `--rail-w` 52 · `--toolbar-h` 44 · `--statusbar-h` 24 · `--side-w` 260 (user-adjustable) · `--content-w` 760 · `--tour-w` 360 (first-run tour balloon) · `--news-w` 920 and `--news-art-h` 156 ("What's new" window) · `--quick-ball` 52 (user-adjustable, 24 to 72), `--quick-grow` 60 and `--quick-panel-w` 344 (floating button, what it grows while listening, its panel) · `--editor-size` 16 |
| Time | `--dur-1` 90 ms · `--dur-2` 140 ms · `--dur-3` 220 ms · `--dur-4` 420 ms · `--dur-spring` 560 ms · `--dur-spring-out` 380 ms · `--ease-out` · `--ease-in-out` |
| Layers | `--z-rail` 3 · `--z-welcome` 20 · `--z-overlay` 30 · `--z-tour` 35 · `--z-toast` 40 |

## Client colors

Area colors (`AREA_COLORS` in `src/renderer/areas/areas.js`) belong to the user and are saved in `.sunup/areas.json`. They are not tokens and don't change with the theme. Use them only for identification: the bar on top of the card, a dot, the area button, the chip border in the calendar.

## Pixel art (Office)

The `--px-*` tokens in section 4 of `tokens.css` are the palette of the pixel-art scene in the Office view (`src/renderer/views/office.js`), read with `getComputedStyle` and drawn on a canvas. The scene is always at night, in both themes: it is a window into the office, not a surface of the interface, so these tokens are plain hex and don't use `light-dark()`. Don't use them outside the scene. Characters get skin, hair and shirt from the `--px-skin-*`, `--px-hair-*` and `--px-shirt-*` lists, picked by a hash of the session id so the same session always looks the same; each room's rug uses the area color.
