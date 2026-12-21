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

## Phase 4 — chart refinement and more box-score metrics

Both scatter and trend charts now use rounded numeric/calendar ticks without
rounding the plotted values. Details identify the graphed, sorted and filtered
statistics (with grouped counts and percentages where applicable).
All result paging, overlapping points and missing-value handling remain intact.

The shared registry adds the following derived metrics for NBA and WNBA:
- Player: Hollinger Game Score (per-game average in season/career searches).
- Player and team: 2-point FG percentage, points from FT percentage, points
  from three-pointers percentage.
- Team: assists per made FG, estimated possessions per game, estimated
  offensive, defensive and net rating per 100 possessions.

Game Score is PTS + 0.4 FGM − 0.7 FGA − 0.4(FTA − FTM) + 0.7 ORB +
0.3 DRB + STL + 0.7 AST + 0.7 BLK − 0.4 PF − TOV. This is not PER.
Possessions are the average of each opponent's FGA + 0.44 FTA − ORB + TOV;
ratings divide team/opponent scoring or scoring difference by that same
denominator. These are box-score estimates, not official NBA on-court ratings.
The NBA start years are 1977 for Game Score, 1979 for player two-point/three-point
shares, 1946 for player FT share, 1982 for team FT/assist share and 1985 for
other team metrics. WNBA starts at 1997. Field completeness remains unverified
against production.

NFL adds sack rate (sacks divided by attempts plus sacks; not full QB dropbacks
including scrambles), passing yards/completion, rushing TD rate (both players
and teams), receiving TD per target and per catch, scrimmage yards and TD per
touch, solo tackle share, and team pass attempt share (excludes sacks).
All NFL additions conservatively start in 1999. No production changes required
for these derived statistics. Regenerate the read-only audit with:
`node --import tsx --input-type=module -e "import {advancedCoverageAuditSql} from './server/advancedStats.ts'; process.stdout.write(advancedCoverageAuditSql())" > docs/advanced-coverage-audit.sql`.

### Source-dependent metrics (not available in search yet)

| Requested metric | Required source and aggregation policy |
| --- | --- |
| PER | Full player, team and league totals/pace and minutes, regular season separate from playoffs; reproduce [Hollinger PER](https://www.basketball-reference.com/about/per.html) with league normalization of 15 and validate against reference seasons. Career requires documented minutes weighting. |
| OWS, DWS, WS, WS/48 | Full league/team efficiency, possessions, scoring and defensive context; [Win Shares method](https://www.basketball-reference.com/about/ws.html). Sum OWS/DWS/WS across complete seasons; WS/48 from total WS and eligible minutes. Never treat partial seasons as full coverage. |
| RAPM | Provider- and version-specific ridge regression over possession/lineup stints, with documented sample and regularization. Do not average season RAPM or interpret box-score estimates as RAPM. |
| LEBRON | [BBall Index](https://www.bball-index.com/lebron-introduction/) provider model (box prior, adjusted on/off, roles); require authorized source export, model version and coverage. No scraping or claiming a reproduction from existing box scores. |
| NFL ANY/A | Requires passing yards, TDs, INTs, sacks and sack yards lost. Sack yards lost is not stored in the current player schema. |
| NFL EPA/play, success rate, CPOE | [nflverse play-by-play](https://nflreadr.nflverse.com/reference/load_pbp.html); use eligible play denominators, explicit play/position exclusions and source coverage. Do not average weekly rates. |

Before importing season-level source metrics, establish permission/source
provenance, map stable source IDs to internal player IDs, distinguish season
stage and model version, validate sample values and actual coverage, and design
season-aware search integration. Do not expose these metrics in unsupported game
filters or publish an incomplete leaderboard. The offline validation command
below is deliberately not a production loader; it validates a normalized,
authorized export before any future migration or import:

`python scripts/validate_impact_metrics.py authorized-export.csv`

## Phase 5: contextual metrics and full-season impact values

This branch adds contextual basketball box-score metrics and NFL source
components. It requires **additive migrations 006 and 007 before deployment**.
Neither migration, backfill, nor production deployment has been executed.

### Basketball

Team Four Factors include offensive/defensive rebound percentage, total rebound
percentage, FTM/FGA, opponent eFG%, opponent turnover percentage, opponent
FTM/FGA and opponent offensive rebound percentage. Player Impact Estimate uses
the NBA box-score contributions divided by the game contributions from both
teams. Player usage, assist, rebound, steal/block percentages and six per-100
possession rates are explicitly **box-score estimates**, not tracked on-court
values. A game duration is inferred only when both teams' played-player minutes
agree with a regulation-plus-overtime total. Pace is possessions normalized to
48 minutes (NBA) or 40 (WNBA). Historical eligibility begins at 1985 NBA / 1997
WNBA; actual availability depends on complete stored inputs. Career and
multi-game estimates use additive event and exposure components rather than
average percentages. Context joins should be benchmarked against production-size
read-only staging data before shipping.

### Football

Includes completion rate, share of team rushing attempts and gross passing
yards, team first downs and turnovers per 100 pass/rush attempts, and
nflverse-source player NY/A, ANY/A, EPA per attempt+sack/carry/target, air yards
per attempt/target, YAC per reception and first-down rates. Source-dependent
components are nullable and conservatively start in 2001. EPA is the provider's
weekly total divided by the corresponding recorded opportunity denominator;
it is not CPOE or full dropback EPA including scrambles. Sack yardage is
normalized to loss magnitude. Sources:
https://nflreadr.nflverse.com/articles/dictionary_player_stats.html and
https://github.com/nflverse/nflfastR/blob/master/data-raw/nfl_stats_variables.json.

### Season impact

The curated season table supports PER, OWS, DWS, WS, WS/48 or WS/40, BPM,
OBPM, DBPM, VORP, RAPM/O-RAPM/D-RAPM, EPM, DPM, LEBRON and its components,
and combined-stage OpenRAPM variants. These are searchable only for appropriate
full-season player searches; partial splits, grouped career extrapolation and
mixing regular/playoff model scopes are prohibited. Values are absent until a
curated source/calculation is imported. Graph details link the stored source
and model version. OpenRAPM's code is MIT but published ratings have separate
terms (https://github.com/bbstats/openrapm/blob/main/LICENSE-RATINGS.md);
do not bulk copy or mirror them without permission. No provider ratings are
bundled. PER and RAPM calculation scripts are independent implementations;
validate complete inputs, reference seasons and model methodology before using
their output. PER follows
https://www.basketball-reference.com/about/per.html with minutes-weighted league
normalization; RAPM is a possession-weighted two-sided ridge fit, not a
proprietary prior-informed model. Win Shares, BPM, EPM, DPM and LEBRON require
authorized source exports (or independently implemented and validated models
where appropriate). CPOE, success rate, tracking metrics and official
on/off require further verified play-by-play/lineup data.

### Migration and backfill checklist (staging first)

1. Back up the database; verify the migration target and use a disposable clone.
2. Apply db/006_nfl_advanced_components.sql and db/007_season_player_impact.sql
   transactionally to staging. Existing game data is not replaced.
3. Run `python scripts/backfill_nfl_advanced.py --start 2001 --end 2026`
   using a read-only staging role; investigate every mismatched row and only
   then use the separately approved `--apply` flag. Review field presence.
4. Calculate PER using `scripts/calculate_per.py --help`; obtain independent
   verified game counts and cross-check values. Calculate RAPM using
   `scripts/calculate_rapm.py --help` and authorized complete stints. Validate
   curated CSV files with `scripts/import_season_impact.py FILE.csv`; explicit
   `--apply --authorized-source` is required for imports.
5. Run the generated coverage audit read-only, compare historical samples and
   benchmark large game/season/career and graph searches; do not advertise
   dates as complete merely because fields exist.
6. Only after approval, migrate production first, validate backfill and deploy
   API/web and the new ingestion code. Feature previews are disabled.

Checks: `npm run build:all`, `npm test`, and
`python tests/test_impact_calculations.py`. The Python RAPM calculation needs
NumPy (also a pandas dependency).
