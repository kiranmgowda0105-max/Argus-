# ARGUS UI brief (v2): "Wayfinding"

The prompt the v2 redesign was built from.

## Prompt

Redesign the ARGUS web app (React + Tailwind 4, mobile-first PWA).

**Subject and audience.** A safety tool for women in Bengaluru, used on a phone, often at night, in an auto or cab, with one hand and in bad light. Its jobs:
- In a glance, answer "which way is safer?" and "is someone watching out for me?"
- In an emergency, get to 112 in one tap.

**Direction: wayfinding signage.** Borrow from public transit and road signage: Namma Metro line strips, platform boards, road signs.
- Flat surfaces, hard edges and big confident numbers.
- Colour is information, never decoration: route line colours, score bands, red for emergency.
- It should feel like civic infrastructure, not a startup dashboard.

**The one memorable thing: signage numerals.** Every number that matters is set in Archivo at ~72% width, weight 700–800, tabular: route scores, travel times, the ride countdown, helpline numbers and admin stats. Headings use Archivo at ~88% width. Everything else stays quiet, in Atkinson Hyperlegible Next (body and UI).

**Remove the SaaS-card kit:**
- no rounded white card around every item, and no soft ring on everything;
- no icons in tinted squares on list rows;
- no pill chips;
- no coloured notice box around every sentence;
- no coloured header bar.

**Structure with type, rules and space:**
- The page is one paper surface.
- Groups are full-bleed white bands with a 1 px rule top and bottom (rounded only on wide screens).
- Rows inside a band are separated by hairlines.
- Notices are text with a 3 px coloured rule on the left, not boxes.
- Filled blocks are reserved for three things: the selected route, emergencies and alerts.

**Radius by hierarchy:**
- 6 px for controls (buttons, inputs, tags);
- 0 for bands and rows;
- 20 px only for the top edge of the bottom sheet over the map.

**Colour** (each one has exactly one job):
| Token | Hex | Job |
|---|---|---|
| Paper | `#F5F6F4` | page |
| White | `#FFFFFF` | bands |
| Ink | `#10202A` | text, **primary buttons**, selected route |
| Rule | `#D8DEDB` | hairlines |
| Peacock | `#0E6B73` | active tab, selection, links |
| Signal | `#C4122F` | **only** SOS / Call 112 |
| Safe / Caution / Risk | `#1F7A4D` / `#A15F00` / `#B42318` | **only** safety scores, ratings and statuses |

**Components:**
- **Header:** a paper-coloured bar with a 1 px rule below, the ink shield mark and the wordmark. No colour fill.
- **Tab bar:** icon plus label. The active tab gets a 3 px ink bar on top and a bold label. No blob behind the icon.
- **Route options as strip-map rows:**
  - the route's line colour as a 6 px vertical stripe;
  - the travel time in large signage numerals, with the distance small;
  - the score as a signage numeral in its band colour, with the band word under it;
  - the selected row turns ink, with white text.
- **Helplines as a departures board:** the number itself, huge, is the tap target, with the name and purpose beside it. 112 sits on signal red.
- **Ride screen:** the countdown in huge numerals, with SOS and Call 112 fixed at the bottom.
- **Chips and tags:** 6 px rectangles. The selected one is filled ink.

**Copy:** sentence case. No arrows on links, no "A · B · C" meta strings, no all-caps eyebrow labels.

**Keep:**
- 48 px tap targets, a visible keyboard focus ring, reduced-motion support and AA contrast;
- every disclaimer and "Sample data" badge;
- SOS and Call 112 always visible during a ride;
- no logic, data or security changes.

## Review against generic defaults
- Paper `#F5F6F4` is a cool grey-green, not the warm cream (#F4F1EA) that generated designs default to.
- Hairlines could drift into the "broadsheet" look. Avoided with a single mobile column, 6 px control radius and white bands instead of newspaper columns.
- Ink primary buttons replace brand-coloured buttons, so teal now means "selected / you are here" and nothing else.
- There's one signature (condensed numerals); headers, lists and forms stay plain.
