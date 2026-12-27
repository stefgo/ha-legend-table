<!--
The hand-written part of the next release: what is new, why it matters, and
what an upgrade needs. It is placed above the list of commits in the GitHub
release and in CHANGELOG.md.

Write below this comment. Use "###" for headings -- "##" is the level of the
version itself. A release with nothing written here is refused. A beta from
dev keeps the text; the stable release from main empties this file again.

Nothing inside an HTML comment is published.
-->

### Totals match the selected range

Some ranges included values from outside, others missed some:

- Last week, last month and a month selected in an embedded graph counted the following day as well.
  So did a selected day with `aggregation.period: day`.
- `hour` and `last_60_minutes` always showed 0, `last_24_hours` only 23 hours.
- `last_7_days`, `last_30_days` and `last_12_months` started at the beginning of their first day or
  month, and so did other ranges of more than 35 days that are not made of whole months.
- Days on which the clocks change had an hour too many or too few.

### The unit matches the value

After the unit of a sensor had been changed in Home Assistant, the legend showed converted values
with the old unit, e.g. 10,000 kWh instead of 10,000 Wh. It now shows the unit the recorder answers
in, and picks up a change while the dashboard is open.

### New: `count`

`count` includes several calendar units, e.g. `period: month` with `count: 2`, as in the Statistics
Extended Graph.

### Missing data is no longer a zero

A row without any data shows `—` instead of `0.00`, and so does a total or a ratio that has nothing
to compute from. A misspelled ID or a sensor that stopped reporting is now visible.

### More fixes

- `hidden_by_default` hides the linked series in the chart, not only the row, and is announced in
  `mode: event`.
- A ratio converts W and kW, or Wh and kWh, to one unit. Calculated rows still need a `multiply` for
  that; the browser console names the ones without it.
- A value converted with `multiply` or `add` keeps its decimals: 1,499 W read as `1 kW`.
- Cards hidden by a visibility condition no longer query the recorder every minute.

### Please check if you use these

- `stat_type: sum` shows the last running total instead of adding all of them up. For the amount
  within the timespan use `change`, the default.

- `offset` with a sliding window now moves it by one hour, day or month, as in the graph. So far
  `last_7_days` with `offset: -1` moved by seven days; use `offset: -7` for that.
- With `aggregation.period: auto`, `last_7_days` and `last_30_days` use hourly values. `Min`, `Max`
  and `Ø` therefore refer to hours instead of days.

### The legend follows the right date picker

If its own date picker was not there yet, the legend took any other one it found and kept following
it. It now waits for the one named by `collection_key`, or for the default one of its dashboard, and
shows today until then.

### Dependency updates

- `custom-card-helpers` 2.0.0 → 2.2.1
