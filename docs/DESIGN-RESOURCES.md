# Design resources

| Resource | Version | Installed with | Used for |
|---|---|---|---|
| Taste Skill | 2.6, commit `bada7b7` | `npx skills add` | Art direction, critique and its browser check |
| Impeccable | 4.13.20 | `npx skills add` and its launcher | Critique, audit, detector, alignment check, polish |
| Emil Kowalski's skills | commit `82d613b` | `npx skills add emilkowalski/skill` | Interaction and motion review, worst-case content |
| Anthropic Frontend Design | plugin 1.1.1 | Plugin marketplace | Its written guidance only |
| Motion | 15.0.3 | npm, bundled to `assets/vendor/` | Animation |
| hls.js | 1.7.5 light | npm, bundled | Live playback |
| Lucide | 1.95.0 | npm, inlined at build | Icons |
| axe-core | 4.14.1 | npm, tests only | Accessibility tests |
| Canva AI | December 2026 | Canva account | Seven pictures on the technology pages, labelled there as made with AI |
| Kokoro-82M, voice `af_heart` | Apache 2.0 | Run locally | `assets/audio/welcome.mp3` |

Canva picture IDs: studio `MAHefQs34cc`, website `MAHefWCIN5Q`, web application `MAHefbR7vOw`, mobile `MAHefR0Lqm0`, automation `MAHeferGNVE`, design `MAHeffLRMxA`, cloud `MAHeffAi2cY`. An eighth, for IT consultancy, could not be made because generation kept failing, so that tab shares the studio picture. Envato had no credits.

**What did not work as planned.** During the first build, Taste and Impeccable would not launch as skills, so their written instructions were followed by hand. Later in the work they launched normally and were used for the review pass, together with Emil Kowalski's skills. Frontend Design never became available as a launchable skill. The Impeccable critique ran as one reviewer rather than two separate ones.

The skill folders are not committed because they are over 120 MB. `skills-lock.json` records the exact versions.

## Changes from the review

| Before | After |
|---|---|
| Heading left, ruled list right, on almost every page | A different form for each page |
| Every heading wiped in on scroll | Headings are simply there |
| Pictures zoomed on hover | The play mark responds, the picture stays still |
| Menus and lists took 400 to 600ms | 140 to 340ms |
| Lists moved text sideways when selected | Text stays put and a cue slides in |
| Keyboard use animated | Instant |
| Heading plates cut into pictures with a square step | The plate follows the slant |
| Home hero video on phones, about 2 MB | Still picture on phones |
