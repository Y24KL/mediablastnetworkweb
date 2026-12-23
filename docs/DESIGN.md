# Design system

## Idea

The logo contains a play triangle. Its slanted edge is the one recurring gesture: pictures are cut on it, buttons end on it, and the plates behind headings follow it. A small solid triangle marks what is selected, like a cue.

## Tokens (`assets/css/site.css`)

| Role | Value |
|---|---|
| Midnight, main dark | `#10172B` |
| Indigo, brand and actions on light | `#384090` |
| Cyan, actions on dark and cues | `#00A8E8` |
| Paper / Mist, light grounds | `#F4F5F7` / `#E3E7EE` |
| Charcoal / Slate, text | `#111318` / `#4A5468` |
| Tally red, live only | `#E5383B` |

Display type is Archivo, condensed. Text is Manrope. Both are self-hosted variable fonts. Spacing runs `--s1` to `--s6`; corners are square.

## Layout

Each page answers its question in its own form. Broadcasting is a billing list in large type. Production leads with one wide picture and services that open. Technology is a chooser. Advertising shows positions on a page diagram and a labelled example. Hairline lists are for comparing rows, not for filling space.

## Motion (`assets/js/motion.js`)

| Moment | Rule |
|---|---|
| Opening | The triangle opens into the live picture. Home page only |
| Cut | Pictures open along the slant, once |
| Arrive | Picture sets rise 14px with 0, 50, 90, 120ms gaps |
| Cue | The triangle slides in, 200ms |
| Menus | 220ms in, 140ms out |
| Player | Grows from the button that opened it, 360ms in, 150ms out |
| Press | Scales to 0.97, 160ms |

Entering uses `cubic-bezier(.23,1,.32,1)`. Keyboard use never animates. Text and tables never move in. Reduced motion keeps colour and opacity changes and removes movement. Hover movement applies only where there is a real pointer. Scrolling is never taken over.

## Guided forms, comments and voice

Enquiry forms start with one question in the page. Answering it opens a full-screen room: one question at a time, a picture that changes with the answers, seats that fill for crowd sizes, a calendar to tap, and the visitor's brief writing itself. Single answers move on by themselves, and the browser's Back button goes back one question. Every question can be skipped except how to reply. Answers are kept on the visitor's device for a week, and a short form is always one press away. The spoken welcome plays once per visit, never over other sound, and can be turned off in the footer. Browsers hold sound back until the first tap, so it often plays then.

## Avoid

Labels above headings, gradient text, glass, glow, matching icon cards, hover zoom on pictures, counters, invented numbers, and more than one main button in a group.

## Admin

Same colours and type, tighter spacing, no entrance motion. `assets/css/admin.css`.
