# Accessibility

relay_tracking should work for everyone, whether you see, hear, touch or type differently. The aim is
[WCAG 2.2](https://www.w3.org/TR/WCAG22/) level AA for the tracking box it adds to Roundcube and for the
[website](https://p6g9yhk6.github.io/roundcube-relay_tracking/). Nobody has certified it;
what's below is what the project tests itself.

## What works

- No problems found by axe-core in the tracking box, in Roundcube's light and dark mode and at phone width, with every
  part of it open. That's checked on every change (`tests/browser/box_page_test.mjs`) and fails the build
- Text has a contrast of at least 4.5:1 in both modes, the state colours (green, red, amber) and dimmed text included
- Everything works with the keyboard: Tab reaches the box, Enter or Space opens it and each recipient's timeline, the
  focus ring is visible. The test does this with the keyboard alone
- The box and each timeline button say whether they are open (`aria-expanded`), and the box is a labelled region
- States are never shown by colour alone: every step and event has its name ("Hard bounce", "First opening",
  "Opened \*" with its explanation below the box)
- The website passes the same axe-core checks in light, dark and at phone width, its 404 page included
  (`tests/browser/site_test.mjs`). It has a skip link, follows the system's theme or the one picked with its button,
  follows `prefers-contrast` and forced colours, and its buttons are at least 44 px
- The box follows Roundcube's own text size, font and light or dark mode; its only animation (the arrow) stops when
  the system asks for reduced motion

## Known limits

- The stepper (Sent > Delivered > Opened > Clicked) is drawn with dots and lines: a screen reader reads the names and
  dates in order, not the line between them
- On a phone, the timeline table can be wider than the screen and scrolls sideways inside the box
- Roundcube itself is outside this project: problems in the Elastic skin go to
  [Roundcube](https://github.com/roundcube/roundcubemail/issues)
- Automated checks can't tell how it sounds. It hasn't been tested by someone who relies on a screen reader, so reports
  are very welcome

## Reporting a problem

[Open an issue](https://github.com/P6g9YHK6/roundcube-relay_tracking/issues/new/choose) and say what you were trying to
do, what got in the way, and which screen reader, keyboard or setting you use. The plugin version and the browser help
too.
