# Design system

For the local journey editor, show ID, action and inputs independently of position. Preserve keyboard move buttons alongside drag controls. Narrow layouts stack the inspector. Keep local GET timing separate from stock probes. Screenshots are opt-in and masked. See [studio](screenshots/local-studio.png) and [mobile](screenshots/local-mobile.png).

The wordmark pairs the three ascending cuts of the [ENSAY mark](../apps/dashboard/public/logo.svg) with a lowercase name and lime period. The wireframe in Mission Control is a deterministic canvas illustration. Only the labeled charts and recorded events represent telemetry.

## Tokens

[style.css](../apps/dashboard/style.css) defines tokens at the application root. Dark is the default. Light and OLED override surfaces and semantic colors. Use the existing variables for new views.

| Family | Dark default | Use |
| --- | --- | --- |
| Surfaces | `--bg #0b0c0e`, `--panel #121316`, `--elev #1b1c20` | Work area, grouped content, interactive controls |
| Text | `--text #f3f4f6`, `--muted #9da0a9` | Headings, values, annotations |
| Structure | `--line #292b30`, `--strong #373a40` | Dividers and control boundaries |
| Action | `--accent #bdff53` | Active navigation, selected event, primary action |
| Outcomes | Green, red, blue and neutral | Pair icons and text with color for every status |
| Type | Inter Variable and IBM Plex Mono | UI and technical labels. Keep units visible. |
| Spacing | 18px section gap, 22px panel padding, 7px control radius | Compact density reduces spacing. Reuse .row, .stack, .box, .btn and .icon. |

Use one page title, a clear primary action, labeled filters and a visible keyboard focus ring. The sidebar collapses on desktop and becomes a menu below 851 CSS pixels. Keep horizontal scrolling scoped to the history table. Use a dialog for consequential changes and preserve keyboard navigation. Ctrl or Cmd + K opens commands. Scenario editing has non-drag controls.

Check keyboard focus, text zoom, reduced motion, loading, disconnection, errors, empty states and long names. Include real screenshots when changing interactions. Automated checks cannot replace a manual screen reader review.
