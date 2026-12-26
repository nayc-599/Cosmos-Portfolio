# Style rules

The rules every part of this site should follow. When something new is added, check it against these first.

## Visual language

- **Objects in space are realistic.** The moon is a photo; the astronaut is a 3D model.
- **Structure is thin line art.** The hero constellation, the timelines and the skills orbit are drawn with 1px lines and small dots.
- **Data and labels are monospace, small text only.** Monospace is never used for body text or headings.
- **Glitches are brief moments that settle back, never resting states.** The only exception is the opt-in dimension shift (press G, or click the moon three times).

## Fonts

| Font | Use |
| --- | --- |
| Syncopate | The name only |
| Figtree | Everything else |
| Monospace (JetBrains Mono, falling back to `ui-monospace`) | Small labels only |

## Colours

| Colour | Use |
| --- | --- |
| Amber `#F2B866` | Links and headings |
| Moonlight `#F1E9D8` | Emphasis |
| Cyan `#2EE6F5` and magenta `#FF2E88` | Only during glitches |

The page itself stays dark space and starlight: background `#0B0D12`, text `#ECEAE4`, body `#C9C7C1`, muted `#80848E`.

In `styles.css` these are the custom properties `--amber`, `--moon`, `--cyan`, `--magenta`, `--bg`, `--ink`, `--body` and `--muted`, and the fonts are `--mark` (Syncopate), `--sans` (Figtree) and `--mono`.
