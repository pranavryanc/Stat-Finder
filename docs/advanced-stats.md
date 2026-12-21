# Advanced statistics phase 1 (NBA)

## Repository and data audit

Baseline: main at c33027ba2cd303faaa85431c4842688dcc4b58dc.
This is a source/schema audit, not an assertion about live data. No DATABASE_URL,
production credentials, or local Postgres service were available. No imports,
migrations, updates, deletions, or deployments were run. Expansion is paused;
no MLB or other expansion data is touched. No expansion code was found on this
baseline's main branch; unpushed work and other branches are not removed.

| League | Current data paths | Ready for derivation | Additional data needed |
| --- | --- | --- | --- |
| NBA | NBA Stats league game logs and Traditional V3 box scores, via nba_api; db/schema.sql and db/002_player_appearance.sql | Shooting efficiency, attempt ratios, turnover/assist ratios, minutes-normalized production | On-court possessions/context for player ratings/usage/rebound rates; season league baselines for PER/BPM/WS; tracking and play-by-play for lineup/on-off |
| WNBA | Same NBA.com endpoints with WNBA league ID; scripts/ingest_wnba.py and per-league repository; no standalone WNBA DDL checked into this baseline | Same box-score metrics as NBA once actual field presence and schema are confirmed; existing coverage config starts 1997 | Same context requirements; use WNBA-specific season/pace rules |
| NFL | nflreadpy/nflverse schedules and weekly player/team rows from 1999 onward; historical player/game importer supports 1950–1998; 1920–1949 results-only CSV; db/003_nfl.sql and db/005_nfl_kicking_completeness.sql | Passing yards/attempt, TD/INT rates, receiving catch rate and yards/target, rush and sack rates where components present | EPA and success rate from play-by-play; CPOE, air yards and YAC by verified availability; ANY/A needs sack yards lost; target share needs aligned team totals; route/pressure/tracking and QBR need licensed data or a verified provider |

README is behind the code (NFL historical coverage, WNBA, team career). Do not use
its dates as validated live inventory. Current NFL coverage rules identify 1920 as
team results baseline, 1950 for several basic team stats, 1999 for many modern
team fields. The WNBA schema is inferred from ingest/repository columns until the
actual database can be inspected. Presence of a season does not prove complete
stat coverage, and a provider zero in historical data may be a missing-data
sentinel. Inspect season-level field presence and cross-check sample box scores.

## Initial registry
The API and UI use the same dependency-free registry in server/advancedStats.ts.
Each entry has a stable key, scale, unit, source, entity coverage and numerator/
denominator terms. No extra ingest or migration is necessary because the initial
NBA metrics are derived from stored traditional box scores.

| Metric | Formula | Player start | Team start |
| --- | --- | --- | --- |
| TS% | PTS / (2 × (FGA + 0.44 × FTA)) | 1946–47 | 1982–83 |
| eFG% | (FGM + 0.5 × 3PM) / FGA | 1979–80 | 1982–83 |
| 3PAr | 3PA / FGA | 1979–80 | 1985–86 |
| FTA rate | FTA / FGA | 1946–47 | 1982–83 |
| AST/TO | AST / TOV | 1977–78 | 1985–86 |
| TOV% (box score estimate) | TOV / (FGA + 0.44 × FTA + TOV) | 1977–78 | 1985–86 |
| PTS/36 | 36 × PTS / MIN | 1951–52 | N/A |
| REB/36 | 36 × REB / MIN | 1951–52 | N/A |

Start dates are conservative policy bounds from the existing NBA field coverage
registry, not empirical results. TS% uses the conventional 0.44 free-throw
estimate. TOV% is the Basketball-Reference-style estimate, not NBA.com's assist-
inclusive turnover ratio. See [NBA glossary](https://www.nba.com/stats/help/glossary)
and [Basketball Reference glossary](https://www.basketball-reference.com/about/glossary.html).

Search fractions are decimals (0.60 means 60%), consistent with current shooting
percentage filters. Rates may exceed 1 where mathematically valid. Missing input
or zero denominator produces no value, never an invented zero. A true zero
numerator with a positive denominator is zero. A zero-denominator game can still
contribute legitimate numerator and denominator totals to a broader aggregate.

Game and aggregate filtering, sorting, result payloads, closest searches, Data
QA coverage and grouped Game/Season search support the new metrics. Aggregation
uses ratio of sums, never arithmetic averaging of rates. Missing components in
any covered game make that aggregate unavailable; pre-coverage rows do not
contribute. As in existing career logic, active player-stat conditions constrain
the overall eligible seasons, while franchise career volume retains full history
and uses covered rows for a particular metric. Grouped matching statistics use
matching games or seasons, not all eligible games. Traditional grouped rates
retain their pre-existing aggregation behavior for this phase.

An existing stray SQL parenthesis in NBA game multi-select filtering was fixed
during integration testing; this affected player, team and opponent filters.

## Graph architecture and next steps
- Use registry keys and units for selectable axes, with chronological season/date
  and stable entity IDs. Keep unrounded numerators/denominators inside the API
  for aggregation and rolling windows; do not average plotted ratios.
- Introduce a bounded chart endpoint built on the same filter/coverage logic,
  rather than graphing paginated search results as though they were complete.
- Keep missing points null (gaps in line graphs); show visible coverage and sample
  size. Add line/bar/scatter charts, comparisons, and export after WNBA/NFL rates.
- Validate live coverage via read-only SQL and representative provider box scores.
  The accompanying SQL reports field completeness for each NBA season and
  lists actual inventories for all three leagues. Run only with a read-only role.
- Confirm WNBA field coverage and extend the registry and SQL adapters; add
  NFL box-score rate entries next, then a separately staged play-by-play pipeline.
- Higher-level pace/ratings/USG%/PER/BPM/VORP/WS require more research and
  validated inputs; do not label approximations as their official equivalents.

## Tests
`npm test` exercises the real NBA repository SQL against PGlite, an isolated
in-memory PostgreSQL fixture using the committed NBA schema. It does not query
Railway. `npm run build:all` checks web and API compilation. CI runs both.
Production-scale query timing, live coverage, existing WNBA/NFL search results,
and browser interaction still need staging verification before deployment.

## Phase 2 — cross-league registry and graph preview

- NBA now includes assists, steals, blocks and turnovers per 36 minutes using
  the existing conservative field-coverage boundaries.
- WNBA uses the six basketball box-score ratios and six per-40-minute player
  rates (1997+ policy). The WNBA schema is inferred, not live-verified.
- NFL uses a conservative 1999+ policy for passing yards/attempt, passing TD
  and interception rates, player adjusted yards/attempt (passing yards +
  20 × TD − 45 × INT, divided by attempts), catch rate, yards/target, and
  team rush yards/attempt. Fraction filters use decimal values. Missing
  components invalidate an aggregate; pre-1999 rows are not used in rates.
  Earlier historical rows are retained for existing stats.
- Chart preview is an opt-in scatter plot of the currently displayed search
  page (including grouped results), with selectable axes and a visible
  omitted-value count. It does not average rates or claim full-league
  coverage. Complete chronological series/rolling windows need a dedicated,
  bounded backend endpoint before implementation.
- NBA on-court ratings/PER/BPM/VORP and NFL EPA/success rate remain deferred
  pending source, definition, and completeness validation. No ingestion or
  schema changes were made.

## Final graph and verification pass

Graph Results now supports scatter and chronological trend charts using the
existing search result payload. Trend lines are grouped by stable IDs rather
than player names. A null input breaks the line; filtered-out games or seasons
are not represented. Opening Graph Results automatically loads all matches,
independently of table pagination, via sequential read-only pages of up to
2,000 rows using the exact previously successful search payload. Stable SQL
tie-breakers, total/row-count checks and duplicate-ID detection protect against
incomplete plots; this is not a transactional snapshot across pages. The browser
cancels the load on close or a new search. The existing API rate limits remain
in force. A transparent 50,000-result safety ceiling prevents very broad
historical queries from exhausting browser memory or backend capacity; no
partial graph is shown for those searches. Production-scale timing must be
checked before increasing that ceiling.

Smaller charts use SVG; charts with more than 400 unique coordinates use
canvas. Every valid coordinate is rendered, with exact overlaps grouped by
coordinate and marker size indicating multiplicity. Point details remain
accessible by click/tap and keyboard, with paginated details for large overlap
groups. Counts distinguish plotted records, distinct dots, overlapping records,
and omissions for missing statistics. Trend mode explicitly counts rows outside
the selected entity/date coverage. CSV export contains numeric values and
safely escaped labels. Career or grouped rows support scatter (not a time series).

The read-only audit covers each registry entry across NBA, WNBA and NFL,
separating eligible rows with complete components from rows with a defined
nonzero denominator. A successful audit does not prove source accuracy;
cross-check sample historical box scores before any production rollout.

Tests run actual repository queries, validate graph transformation, and execute
the coverage audit inside isolated PostgreSQL fixtures. No live database
credentials are required. Browser/production validation remains a release gate.

## Browser release checks

Run `npx playwright install chromium` once, then `npm run test:browser`.
The browser starts a local API against in-memory fixtures and never uses
production credentials. The tests exercise actual search requests, advanced
filters, chart axes, scatter/trend, CSV export, grouping, and loading all
matching rows across pagination. The CI workflow runs these checks. Live
historical field completeness and production-scale timing still require
a read-only production audit.
