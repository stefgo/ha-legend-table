<!--
The hand-written part of the next release: what is new, why it matters, and
what an upgrade needs. It is placed above the list of commits in the GitHub
release and in CHANGELOG.md.

Write below this comment. Use "###" for headings -- "##" is the level of the
version itself. A release with nothing written here is refused. A beta from
dev keeps the text; the stable release from main empties this file again.

Nothing inside an HTML comment is published.
-->

### Dates without a time are whole days

In `mode: fixed`, `start: "2026-11-01"` with `end: "2026-11-30"` now covers all of November in your
time zone. Such a date was read as midnight UTC, so in Central Europe the range began at 1 or 2
o'clock and its last day was almost missing.

**Check your configuration** if you wrote the day *after* the range as `end` without a time: that day
is now included. `"2026-12-01T00:00:00"` still excludes it. Put dates in quotes, the YAML editor of
Home Assistant otherwise converts them to UTC.

### Clock changes

In the hour that comes twice in autumn, `hour`, `last_60_minutes` and `last_24_hours` showed the first of the two.
Where the clock changes at midnight, as in Chile or Egypt, the day of the change ran until 0:59 of
the next one.

### Exact totals for uneven ranges

- `last_60_minutes` with an `offset` showed one full hour instead of the 60 minutes asked for.
- A range of 2 to 35 days that ended during a day counted all of that day. It is now added up from
  hours, so `Min`, `Max` and `Ø` are values per hour there. Whole months given as dates are added up
  by month beyond 35 days.

### Calculated rows from meter readings

With `stat_type: sum` or `state`, a term without a value for the last interval counted as 0 and the
row dropped. The last reading now stays valid, as in Statistics Extended Graph.
