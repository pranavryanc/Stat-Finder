import { impactAliases, seasonImpactCte, impactSources } from './seasonImpact.js'
import { searchPageLimit } from './graphLimits.js'
import { basketballContextJoins, advancedAliases, aggregateAdvancedColumns, groupedSeasonRate, advancedDefinition, valueColumn, advancedFor } from './advancedStats.js'
import { pool } from './db.js'
import { coverageFor } from './wnbaCoverage.js'

type Condition={statistic:string;operator:'any'|'gte'|'eq'|'lte'|'between';value?:number;secondValue?:number}
type Body={scope:'Season'|'Career';searchType:'Player'|'Team';groupByPlayer?:boolean;gameStage?:'Any'|'Regular Season'|'Playoffs';seasonOperator?:'Any'|'Exactly'|'Before'|'After'|'Between';seasonValue?:string;seasonSecondValue?:string;careerYearOperator?:'Any'|'Exactly'|'Before'|'After'|'Between';careerYearValue?:string;careerYearSecondValue?:string;team?:string;player?:string;position?:string;dayOfWeek?:string;month?:string;specificDate?:string;playoffRound?:string;conditions?:Condition[];graphPage?:boolean;limit?:number;offset?:number;sortBy?:string;sortDirection?:'asc'|'desc'}

const playerCoverageDependency:Record<string,string>={gamesPlayed:'points',seasonsPlayed:'points',fantasyPoints:'turnovers',fantasyPointsPerGame:'turnovers',points:'points',pointsPerGame:'points',rebounds:'rebounds',reboundsPerGame:'rebounds',assists:'assists',assistsPerGame:'assists',steals:'steals',stealsPerGame:'steals',blocks:'blocks',blocksPerGame:'blocks',threePointersMade:'threePointersMade',threePointersAttempted:'threePointersMade',threePointersPerGame:'threePointersMade',threePointersAttemptedPerGame:'threePointersMade',fieldGoalsMade:'fieldGoalsMade',fieldGoalsMadePerGame:'fieldGoalsMade',fieldGoalsAttempted:'fieldGoalsMade',fieldGoalsAttemptedPerGame:'fieldGoalsMade',fieldGoalPct:'fieldGoalPct',threePointPct:'threePointPct',freeThrowsMade:'freeThrowsMade',freeThrowsMadePerGame:'freeThrowsMade',freeThrowsAttempted:'freeThrowsMade',freeThrowsAttemptedPerGame:'freeThrowsMade',freeThrowPct:'freeThrowPct',offensiveRebounds:'offensiveRebounds',offensiveReboundsPerGame:'offensiveRebounds',defensiveRebounds:'defensiveRebounds',defensiveReboundsPerGame:'defensiveRebounds',turnovers:'turnovers',turnoversPerGame:'turnovers',personalFouls:'personalFouls',personalFoulsPerGame:'personalFouls',minutes:'minutes',minutesPerGame:'minutes',plusMinus:'plusMinus',plusMinusPerGame:'plusMinus'}
const teamCoverageDependency:Record<string,string>={gamesPlayed:'points',wins:'points',losses:'points',winPct:'points',points:'points',pointsPerGame:'points',opponentPoints:'opponentPoints',opponentPointsPerGame:'opponentPoints',pointDifferential:'pointDifferential',pointDifferentialPerGame:'pointDifferential',rebounds:'rebounds',reboundsPerGame:'rebounds',assists:'assists',assistsPerGame:'assists',steals:'steals',stealsPerGame:'steals',blocks:'blocks',blocksPerGame:'blocks',threePointersMade:'threePointersMade',threePointersPerGame:'threePointersMade',threePointersAttempted:'threePointersAttempted',threePointersAttemptedPerGame:'threePointersAttempted',fieldGoalsMade:'fieldGoalsMade',fieldGoalsMadePerGame:'fieldGoalsMade',fieldGoalsAttempted:'fieldGoalsAttempted',fieldGoalsAttemptedPerGame:'fieldGoalsAttempted',fieldGoalPct:'fieldGoalPct',threePointPct:'threePointPct',freeThrowsMade:'freeThrowsMade',freeThrowsMadePerGame:'freeThrowsMade',freeThrowsAttempted:'freeThrowsAttempted',freeThrowsAttemptedPerGame:'freeThrowsAttempted',freeThrowPct:'freeThrowPct',offensiveRebounds:'offensiveRebounds',offensiveReboundsPerGame:'offensiveRebounds',defensiveRebounds:'defensiveRebounds',defensiveReboundsPerGame:'defensiveRebounds',turnovers:'turnovers',turnoversPerGame:'turnovers',personalFouls:'personalFouls',personalFoulsPerGame:'personalFouls',plusMinus:'plusMinus',plusMinusPerGame:'plusMinus'}

function seasonStart(s?:string){return s?Number(s.slice(0,4)):undefined}
function careerYearNumber(v?:string){const n=Number(v);return Number.isInteger(n)&&n>0?n:undefined}

function wnbaPlayoffStageClause(stage?: string) {
  if (!stage || stage === 'Any') return null

  const season = `substring(g.season,1,4)::int`
  const encodedRound = `substring(g.game_id,8,1)::int`

  if (stage === 'First Round') {
    return `(
      (${season} = 1999 AND g.game_id IN ('1049900001','1049900002'))
      OR (${season} = 2000 AND g.game_id IN ('1040000001','1040000002','1040000003','1040000004','1040000007','1040000008','1040000009','1040000010','1040000011'))
      OR (${season} = 2001 AND g.game_id IN ('1040100001','1040100002','1040100003','1040100004','1040100005','1040100006','1040100007','1040100008','1040100009','1040100010'))
      OR (${season} >= 2002 AND ${encodedRound} = 1)
    )`
  }

  if (stage === 'Second Round') {
    return `(
      ${season} BETWEEN 2016 AND 2021
      AND ${encodedRound} = 2
    )`
  }

  if (stage === 'Semifinals') {
    return `(
      (${season} = 1997 AND g.game_id IN ('1049700001','1049700002'))
      OR (${season} = 1998 AND g.game_id IN ('1049800001','1049800002','1049800003','1049800004','1049800006'))
      OR (${season} = 1999 AND g.game_id BETWEEN '1049900003' AND '1049900008')
      OR (${season} = 2000 AND g.game_id IN ('1040000013','1040000014','1040000016','1040000017','1040000018'))
      OR (${season} = 2001 AND g.game_id IN ('1040100013','1040100014','1040100015','1040100016','1040100017','1040100018'))
      OR (${season} BETWEEN 2002 AND 2015 AND ${encodedRound} = 2)
      OR (${season} BETWEEN 2016 AND 2021 AND ${encodedRound} = 3)
      OR (${season} >= 2022 AND ${encodedRound} = 2)
    )`
  }

  if (stage === 'Finals') {
    return `(
      (${season} = 1997 AND g.game_id = '1049700003')
      OR (${season} = 1998 AND g.game_id IN ('1049800007','1049800008','1049800009'))
      OR (${season} = 1999 AND g.game_id IN ('1049900009','1049900010','1049900011'))
      OR (${season} = 2000 AND g.game_id IN ('1040000019','1040000020'))
      OR (${season} = 2001 AND g.game_id IN ('1040100019','1040100020'))
      OR (${season} BETWEEN 2002 AND 2015 AND ${encodedRound} = 3)
      OR (${season} BETWEEN 2016 AND 2021 AND ${encodedRound} = 4)
      OR (${season} >= 2022 AND ${encodedRound} = 3)
    )`
  }

  return null
}

function wnbaPositionClause(column:string,position?:string){
 if(!position||position==='Any')return null
 if(position==='Guard')return `upper(coalesce(${column},'')) ~ '(^|[^A-Z])(PG|SG|G)([^A-Z]|$)' OR upper(coalesce(${column},'')) LIKE '%GUARD%'`
 if(position==='Forward')return `upper(coalesce(${column},'')) ~ '(^|[^A-Z])(SF|PF|F)([^A-Z]|$)' OR upper(coalesce(${column},'')) LIKE '%FORWARD%'`
 if(position==='Center')return `upper(coalesce(${column},'')) ~ '(^|[^A-Z])C([^A-Z]|$)' OR upper(coalesce(${column},'')) LIKE '%CENTER%'`
 return null
}

const careerSeasonCte=`career_seasons AS (
 SELECT player_id,season,dense_rank() OVER (PARTITION BY player_id ORDER BY substring(season,1,4)::int) AS career_year
 FROM (SELECT DISTINCT p.player_id,g.season FROM wnba_player_games p JOIN wnba_games g ON g.game_id=p.game_id WHERE p.played IS TRUE) seasons_played
)`

function wnbaFranchiseExpr(
  team = 't.team',
  season = "substring(g.season,1,4)::int",
) {
  return `
    CASE
      WHEN ${team} IN ('UTA', 'SAN', 'LVA') THEN 'LVA'
      WHEN ${team} IN ('DET', 'TUL', 'DAL') THEN 'DAL'
      WHEN ${team} IN ('ORL', 'CON') THEN 'CON'
      ELSE ${team}
    END
  `
}

function canonicalWnbaTeam(team: string) {
  const map: Record<string, string> = {
    UTA: 'LVA',
    SAN: 'LVA',
    LVA: 'LVA',

    DET: 'DAL',
    TUL: 'DAL',
    DAL: 'DAL',

    ORL: 'CON',
    CON: 'CON',
  }

  return map[team] ?? team
}

function baseWhere(
  body: Body,
  isPlayer: boolean,
  coverageStart: number,
  teamCareer = false,
) {
  const clauses: string[] = []
  const values: unknown[] = []

  const add = (sql: string, v: unknown) => {
    values.push(v)
    clauses.push(sql.replace('?', `$${values.length}`))
  }

  const addMulti = (column: string, raw?: string) => {
    const items = (raw ?? '')
      .split('||')
      .map(x => x.trim())
      .filter(x => x && x !== 'Any')

    if (!items.length) return

    const marks = items.map(item => {
      values.push(item)
      return `$${values.length}`
    })

    clauses.push(`${column} IN (${marks.join(',')})`)
  }

  if (isPlayer) clauses.push('p.played IS TRUE')

  if (!teamCareer) {
    add('substring(g.season,1,4)::int >= ?', coverageStart)
  }

  if (body.gameStage && body.gameStage !== 'Any') {
    add('g.season_type = ?', body.gameStage)
  }

  if (body.dayOfWeek && body.dayOfWeek !== 'Any') {
    add('extract(dow from g.game_date)::int = ?', Number(body.dayOfWeek))
  }

  if (body.month && body.month !== 'Any') {
    add('extract(month from g.game_date)::int = ?', Number(body.month))
  }

  if (body.specificDate && /^\d{2}-\d{2}$/.test(body.specificDate)) {
    const [m, d] = body.specificDate.split('-').map(Number)

    values.push(m, d)

    clauses.push(
      `extract(month from g.game_date)::int=$${values.length - 1} AND extract(day from g.game_date)::int=$${values.length}`,
    )
  }

  if (body.playoffRound && body.playoffRound !== 'Any') {
    const playoffStageClause = wnbaPlayoffStageClause(body.playoffRound)

    if (playoffStageClause) {
      clauses.push("g.season_type = 'Playoffs'")
      clauses.push(playoffStageClause)
    }
  }

  if (teamCareer && !isPlayer) {
    const teams = (body.team ?? '')
      .split('||')
      .map(x => x.trim())
      .filter(x => x && x !== 'Any')
      .map(canonicalWnbaTeam)

    const uniqueTeams = [...new Set(teams)]

    if (uniqueTeams.length) {
      const marks = uniqueTeams.map(team => {
        values.push(team)
        return `$${values.length}`
      })

      clauses.push(
        `(${wnbaFranchiseExpr(
          't.team',
          "substring(g.season,1,4)::int",
        )}) IN (${marks.join(',')})`,
      )
    }
  } else {
    addMulti(`${isPlayer ? 'p' : 't'}.team`, body.team)
  }

  if (isPlayer) {
    addMulti('p.player_name', body.player)
  }

  if (isPlayer && body.position && body.position !== 'Any') {
    const positions = body.position
      .split('||')
      .map(x => x.trim())
      .filter(Boolean)

    const parts = positions
      .map(position => wnbaPositionClause('px.position', position))
      .filter(Boolean) as string[]

    if (parts.length === positions.length) {
      clauses.push(
        `EXISTS (
          SELECT 1
          FROM wnba_player_games px
          JOIN wnba_games gx ON gx.game_id=px.game_id
          WHERE px.player_id=p.player_id
            AND gx.season=g.season
            AND px.played IS TRUE
            AND (${parts.map(x => `(${x})`).join(' OR ')})
        )`,
      )
    } else {
      addMulti('p.position', body.position)
    }
  }

  const c1 = careerYearNumber(body.careerYearValue)
  const c2 = careerYearNumber(body.careerYearSecondValue)

  if (
    isPlayer &&
    body.careerYearOperator &&
    body.careerYearOperator !== 'Any' &&
    c1 !== undefined
  ) {
    if (body.careerYearOperator === 'Exactly') {
      add('cy.career_year = ?', c1)
    }

    if (body.careerYearOperator === 'Before') {
      add('cy.career_year < ?', c1)
    }

    if (body.careerYearOperator === 'After') {
      add('cy.career_year > ?', c1)
    }

    if (body.careerYearOperator === 'Between' && c2 !== undefined) {
      values.push(Math.min(c1, c2), Math.max(c1, c2))

      clauses.push(
        `cy.career_year BETWEEN $${values.length - 1} AND $${values.length}`,
      )
    }
  }

  const s1 = seasonStart(body.seasonValue)
  const s2 = seasonStart(body.seasonSecondValue)

  if (
    body.seasonOperator &&
    body.seasonOperator !== 'Any' &&
    s1 !== undefined
  ) {
    if (body.seasonOperator === 'Exactly') {
      add("substring(g.season,1,4)::int = ?", s1)
    }

    if (body.seasonOperator === 'Before') {
      add("substring(g.season,1,4)::int < ?", s1)
    }

    if (body.seasonOperator === 'After') {
      add("substring(g.season,1,4)::int > ?", s1)
    }

    if (body.seasonOperator === 'Between' && s2 !== undefined) {
      values.push(Math.min(s1, s2), Math.max(s1, s2))

      clauses.push(
        `substring(g.season,1,4)::int BETWEEN $${values.length - 1} AND $${values.length}`,
      )
    }
  }

  return {
    sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
    values,
  }
}

function playerAgg(scope:'Season'|'Career',where:string,useCareerYear:boolean){
 const group=scope==='Season'?'p.player_id,p.player_name,g.season':'p.player_id,p.player_name'
 const seasonCols=scope==='Season'?`g.season AS season, g.season AS start_season, g.season AS end_season, 1::int AS seasons_played,${useCareerYear?'max(cy.career_year)::int':'NULL::int'} AS career_year,`:`min(g.season) AS start_season,max(g.season) AS end_season,count(DISTINCT g.season)::int AS seasons_played,NULL::int AS career_year,`
 return `SELECT p.player_id::text AS row_id,p.player_name AS entity_name,string_agg(DISTINCT p.team,'/' ORDER BY p.team) AS team,${seasonCols}
 count(*)::int AS games_played,sum(coalesce(p.points,0)+1.2*coalesce(p.rebounds,0)+1.5*coalesce(p.assists,0)+3*coalesce(p.steals,0)+3*coalesce(p.blocks,0)-coalesce(p.turnovers,0))::numeric AS fantasy_points,avg(coalesce(p.points,0)+1.2*coalesce(p.rebounds,0)+1.5*coalesce(p.assists,0)+3*coalesce(p.steals,0)+3*coalesce(p.blocks,0)-coalesce(p.turnovers,0))::numeric AS fantasy_points_per_game,sum(p.points)::numeric AS points,avg(p.points)::numeric AS points_per_game,sum(p.rebounds)::numeric AS rebounds,avg(p.rebounds)::numeric AS rebounds_per_game,sum(p.assists)::numeric AS assists,avg(p.assists)::numeric AS assists_per_game,sum(p.steals)::numeric AS steals,avg(p.steals)::numeric AS steals_per_game,sum(p.blocks)::numeric AS blocks,avg(p.blocks)::numeric AS blocks_per_game,sum(p.three_made)::numeric AS three_pointers_made,avg(p.three_made)::numeric AS three_pointers_per_game,sum(p.three_attempted)::numeric AS three_pointers_attempted,avg(p.three_attempted)::numeric AS three_pointers_attempted_per_game,sum(p.fg_made)::numeric AS field_goals_made,avg(p.fg_made)::numeric AS field_goals_made_per_game,sum(p.fg_attempted)::numeric AS field_goals_attempted,avg(p.fg_attempted)::numeric AS field_goals_attempted_per_game,sum(p.fg_made)::numeric/nullif(sum(p.fg_attempted),0) AS field_goal_pct,sum(p.three_made)::numeric/nullif(sum(p.three_attempted),0) AS three_point_pct,sum(p.ft_made)::numeric AS free_throws_made,avg(p.ft_made)::numeric AS free_throws_made_per_game,sum(p.ft_attempted)::numeric AS free_throws_attempted,avg(p.ft_attempted)::numeric AS free_throws_attempted_per_game,sum(p.ft_made)::numeric/nullif(sum(p.ft_attempted),0) AS free_throw_pct,sum(p.offensive_rebounds)::numeric AS offensive_rebounds,avg(p.offensive_rebounds)::numeric AS offensive_rebounds_per_game,sum(p.defensive_rebounds)::numeric AS defensive_rebounds,avg(p.defensive_rebounds)::numeric AS defensive_rebounds_per_game,sum(p.turnovers)::numeric AS turnovers,avg(p.turnovers)::numeric AS turnovers_per_game,sum(p.personal_fouls)::numeric AS personal_fouls,avg(p.personal_fouls)::numeric AS personal_fouls_per_game,sum(p.minutes)::numeric AS minutes,avg(p.minutes)::numeric AS minutes_per_game,sum(p.plus_minus)::numeric AS plus_minus,avg(p.plus_minus)::numeric AS plus_minus_per_game, ${aggregateAdvancedColumns('Player','p','WNBA')}, ${advancedFor('WNBA','Team').filter(s=>s.coverage.Player===undefined).map(s=>`NULL::numeric AS ${valueColumn(s.key)}`).join(', ')}
 FROM wnba_player_games p JOIN wnba_games g ON g.game_id=p.game_id${basketballContextJoins('WNBA','Player','p')}${useCareerYear?' JOIN career_seasons cy ON cy.player_id=p.player_id AND cy.season=g.season':''} ${where} GROUP BY ${group}`
}

function teamAgg(scope: 'Season' | 'Career', where: string) {
  const franchise = wnbaFranchiseExpr(
    't.team',
    "substring(g.season,1,4)::int",
  )

  const year = "substring(g.season,1,4)::int"

  const identity =
    scope === 'Season'
      ? `
        t.team AS row_id,
        t.team AS entity_name,
        t.team AS team,
        g.season AS season,
        g.season AS start_season,
        g.season AS end_season,
        1::int AS seasons_played,
      `
      : `
        (${franchise}) AS row_id,
        (${franchise}) AS entity_name,
        (${franchise}) AS team,
        min(g.season) AS start_season,
        max(g.season) AS end_season,
        count(DISTINCT g.season)::int AS seasons_played,
      `

  const group =
    scope === 'Season'
      ? 't.team,g.season'
      : `(${franchise})`

  /*
   * Season searches already use coverageFor() to limit the eligible
   * seasons when a historical stat is part of the search.
   *
   * Career searches are different: the franchise identity, games,
   * wins, losses, points, etc. should still describe the complete
   * franchise history. Stats with incomplete historical data are
   * therefore aggregated only over seasons where that stat is
   * reliable in this database.
   */
  const sumStat = (column: string, start: number) =>
    scope === 'Career'
      ? `sum(CASE WHEN ${year} >= ${start} THEN ${column} END)::numeric`
      : `sum(${column})::numeric`

  const avgStat = (column: string, start: number) =>
    scope === 'Career'
      ? `avg(CASE WHEN ${year} >= ${start} THEN ${column} END)::numeric`
      : `avg(${column})::numeric`

  const ratioStat = (
    numerator: string,
    denominator: string,
    start: number,
  ) =>
    scope === 'Career'
      ? `
        sum(CASE WHEN ${year} >= ${start} THEN ${numerator} END)::numeric /
        nullif(
          sum(CASE WHEN ${year} >= ${start} THEN ${denominator} END),
          0
        )
      `
      : `
        sum(${numerator})::numeric /
        nullif(sum(${denominator}),0)
      `

  return `
    SELECT
      ${identity}
      count(*)::int AS games_played,

      sum(
        CASE
          WHEN (
            CASE
              WHEN t.team=g.home_team THEN g.home_score
              ELSE g.away_score
            END
          ) > (
            CASE
              WHEN t.team=g.home_team THEN g.away_score
              ELSE g.home_score
            END
          )
          THEN 1
          ELSE 0
        END
      )::int AS wins,

      sum(
        CASE
          WHEN (
            CASE
              WHEN t.team=g.home_team THEN g.home_score
              ELSE g.away_score
            END
          ) < (
            CASE
              WHEN t.team=g.home_team THEN g.away_score
              ELSE g.home_score
            END
          )
          THEN 1
          ELSE 0
        END
      )::int AS losses,

      avg(
        CASE
          WHEN (
            CASE
              WHEN t.team=g.home_team THEN g.home_score
              ELSE g.away_score
            END
          ) > (
            CASE
              WHEN t.team=g.home_team THEN g.away_score
              ELSE g.home_score
            END
          )
          THEN 1.0
          ELSE 0.0
        END
      )::numeric AS win_pct,

      sum(t.points)::numeric AS points,
      avg(t.points)::numeric AS points_per_game,

      sum(opp.points)::numeric AS opponent_points,
      avg(opp.points)::numeric AS opponent_points_per_game,

      sum(
        CASE
          WHEN t.team=g.home_team
            THEN g.home_score-g.away_score
          ELSE g.away_score-g.home_score
        END
      )::numeric AS point_differential,

      avg(
        CASE
          WHEN t.team=g.home_team
            THEN g.home_score-g.away_score
          ELSE g.away_score-g.home_score
        END
      )::numeric AS point_differential_per_game,

      ${sumStat('t.rebounds', 1997)} AS rebounds,
      ${avgStat('t.rebounds', 1997)} AS rebounds_per_game,

      ${sumStat('t.assists', 1997)} AS assists,
      ${avgStat('t.assists', 1997)} AS assists_per_game,

      ${sumStat('t.steals', 1997)} AS steals,
      ${avgStat('t.steals', 1997)} AS steals_per_game,

      ${sumStat('t.blocks', 1997)} AS blocks,
      ${avgStat('t.blocks', 1997)} AS blocks_per_game,

      ${sumStat('t.three_made', 1997)} AS three_pointers_made,
      ${avgStat('t.three_made', 1997)} AS three_pointers_per_game,

      ${sumStat('t.three_attempted', 1997)} AS three_pointers_attempted,
      ${avgStat('t.three_attempted', 1997)} AS three_pointers_attempted_per_game,

      ${sumStat('t.fg_made', 1997)} AS field_goals_made,
      ${avgStat('t.fg_made', 1997)} AS field_goals_made_per_game,

      ${sumStat('t.fg_attempted', 1997)} AS field_goals_attempted,
      ${avgStat('t.fg_attempted', 1997)} AS field_goals_attempted_per_game,

      ${ratioStat('t.fg_made', 't.fg_attempted', 1997)} AS field_goal_pct,

      ${ratioStat('t.three_made', 't.three_attempted', 1997)} AS three_point_pct,

      ${sumStat('t.ft_made', 1997)} AS free_throws_made,
      ${avgStat('t.ft_made', 1997)} AS free_throws_made_per_game,

      ${sumStat('t.ft_attempted', 1997)} AS free_throws_attempted,
      ${avgStat('t.ft_attempted', 1997)} AS free_throws_attempted_per_game,

      ${ratioStat('t.ft_made', 't.ft_attempted', 1997)} AS free_throw_pct,

      ${sumStat('t.offensive_rebounds', 1997)} AS offensive_rebounds,
      ${avgStat('t.offensive_rebounds', 1997)} AS offensive_rebounds_per_game,

      ${sumStat('t.defensive_rebounds', 1997)} AS defensive_rebounds,
      ${avgStat('t.defensive_rebounds', 1997)} AS defensive_rebounds_per_game,

      ${sumStat('t.turnovers', 1997)} AS turnovers,
      ${avgStat('t.turnovers', 1997)} AS turnovers_per_game,

      ${sumStat('t.personal_fouls', 1997)} AS personal_fouls,
      ${avgStat('t.personal_fouls', 1997)} AS personal_fouls_per_game,

      sum(t.plus_minus)::numeric AS plus_minus,
      avg(t.plus_minus)::numeric AS plus_minus_per_game,
      ${aggregateAdvancedColumns('Team','t','WNBA')},
      ${advancedFor('WNBA','Player').filter(s=>s.coverage.Team===undefined).map(s=>`NULL::numeric AS ${valueColumn(s.key)}`).join(', ')}

    FROM wnba_team_games t
    JOIN wnba_games g
      ON g.game_id=t.game_id
    JOIN wnba_team_games opp
      ON opp.game_id=t.game_id
      AND opp.team_id<>t.team_id
      ${basketballContextJoins('WNBA','Team','t')}

    ${where}

    GROUP BY ${group}
  `
}

const alias:Record<string,string>={...impactAliases,...advancedAliases('Player','WNBA'),...advancedAliases('Team','WNBA'),seasonsPlayed:'seasons_played',gamesPlayed:'games_played',fantasyPoints:'fantasy_points',fantasyPointsPerGame:'fantasy_points_per_game',wins:'wins',losses:'losses',winPct:'win_pct',points:'points',pointsPerGame:'points_per_game',opponentPoints:'opponent_points',opponentPointsPerGame:'opponent_points_per_game',pointDifferential:'point_differential',pointDifferentialPerGame:'point_differential_per_game',rebounds:'rebounds',reboundsPerGame:'rebounds_per_game',assists:'assists',assistsPerGame:'assists_per_game',steals:'steals',stealsPerGame:'steals_per_game',blocks:'blocks',blocksPerGame:'blocks_per_game',threePointersMade:'three_pointers_made',threePointersAttempted:'three_pointers_attempted',threePointersPerGame:'three_pointers_per_game',threePointersAttemptedPerGame:'three_pointers_attempted_per_game',fieldGoalsMade:'field_goals_made',fieldGoalsMadePerGame:'field_goals_made_per_game',fieldGoalsAttempted:'field_goals_attempted',fieldGoalsAttemptedPerGame:'field_goals_attempted_per_game',fieldGoalPct:'field_goal_pct',threePointPct:'three_point_pct',freeThrowsMade:'free_throws_made',freeThrowsMadePerGame:'free_throws_made_per_game',freeThrowsAttempted:'free_throws_attempted',freeThrowsAttemptedPerGame:'free_throws_attempted_per_game',freeThrowPct:'free_throw_pct',offensiveRebounds:'offensive_rebounds',offensiveReboundsPerGame:'offensive_rebounds_per_game',defensiveRebounds:'defensive_rebounds',defensiveReboundsPerGame:'defensive_rebounds_per_game',turnovers:'turnovers',turnoversPerGame:'turnovers_per_game',personalFouls:'personal_fouls',personalFoulsPerGame:'personal_fouls_per_game',minutes:'minutes',minutesPerGame:'minutes_per_game',plusMinus:'plus_minus',plusMinusPerGame:'plus_minus_per_game'}

function conditionWhere(conditions:Condition[],offset=0){const clauses:string[]=[];const values:unknown[]=[];for(const c of conditions){if(c.operator==='any'||c.value===undefined)continue;const col=alias[c.statistic];if(!col)continue;const p=()=>`$${offset+values.length+1}`;if(c.operator==='between'&&c.secondValue!==undefined){values.push(c.value);const p1=`$${offset+values.length}`;values.push(c.secondValue);const p2=`$${offset+values.length}`;clauses.push(`${col} BETWEEN LEAST(${p1},${p2}) AND GREATEST(${p1},${p2})`)}else{values.push(c.value);clauses.push(`${col} ${c.operator==='gte'?'>=':c.operator==='lte'?'<=':'='} $${offset+values.length}`)}}return{sql:clauses.length?`WHERE ${clauses.join(' AND ')}`:'',values}}

const scales:Record<string,number>={gamesPlayed:10,seasonsPlayed:2,fantasyPoints:500,fantasyPointsPerGame:5,points:500,pointsPerGame:3,rebounds:200,reboundsPerGame:2,assists:150,assistsPerGame:2,steals:50,stealsPerGame:.5,blocks:40,blocksPerGame:.5,threePointersMade:75,threePointersPerGame:1,threePointersAttemptedPerGame:2,fieldGoalsMade:200,fieldGoalsMadePerGame:2,fieldGoalsAttempted:400,fieldGoalsAttemptedPerGame:4,freeThrowsMade:150,freeThrowsMadePerGame:2,freeThrowsAttempted:200,freeThrowsAttemptedPerGame:3,offensiveReboundsPerGame:1,defensiveReboundsPerGame:2,turnovers:75,turnoversPerGame:1,personalFouls:75,personalFoulsPerGame:1,minutes:500,minutesPerGame:5,fieldGoalPct:.05,threePointPct:.07,freeThrowPct:.07,plusMinus:200,plusMinusPerGame:5,wins:10,losses:10,winPct:.08,opponentPoints:500,opponentPointsPerGame:5,pointDifferential:200,pointDifferentialPerGame:5}

function closestOrder(conditions:Condition[]){const vals:unknown[]=[];const terms:string[]=[];const mets:string[]=[];for(const c of conditions){if(c.operator==='any'||c.value===undefined||!alias[c.statistic])continue;const col=alias[c.statistic],scale=advancedDefinition(c.statistic)?.scale??scales[c.statistic]??5;vals.push(c.value);const p1=`$${vals.length}`;if(c.operator==='gte'){terms.push(`CASE WHEN ${col}>=${p1} THEN 0 ELSE (${p1}-${col})/${scale}::numeric END`);mets.push(`CASE WHEN ${col}>=${p1} THEN 1 ELSE 0 END`)}else if(c.operator==='lte'){terms.push(`CASE WHEN ${col}<=${p1} THEN 0 ELSE (${col}-${p1})/${scale}::numeric END`);mets.push(`CASE WHEN ${col}<=${p1} THEN 1 ELSE 0 END`)}else if(c.operator==='eq'){terms.push(`abs(${col}-${p1})/${scale}::numeric`);mets.push(`CASE WHEN ${col}=${p1} THEN 1 ELSE 0 END`)}else if(c.operator==='between'&&c.secondValue!==undefined){vals.push(c.secondValue);const p2=`$${vals.length}`;terms.push(`CASE WHEN ${col} BETWEEN LEAST(${p1},${p2}) AND GREATEST(${p1},${p2}) THEN 0 ELSE LEAST(abs(${col}-${p1}),abs(${col}-${p2}))/${scale}::numeric END`);mets.push(`CASE WHEN ${col} BETWEEN LEAST(${p1},${p2}) AND GREATEST(${p1},${p2}) THEN 1 ELSE 0 END`)}}
return{distance:terms.length?terms.map(term=>`COALESCE((${term}),5)`).join('+'):'0',met:mets.length?mets.join('+'):'0',values:vals}}

function n(v:any){if(v===null||v===undefined)return null;const x=Number(v);return Number.isFinite(x)?Math.round(x*1000)/1000:null}

function record(row:any,body:Body){const stats:Record<string,number>={};for(const [key,col] of Object.entries(alias)){const value=n(row[col]);if(value!==null)stats[key]=value}const season=body.scope==='Season'?row.season:`${row.start_season} – ${row.end_season}`;return{id:`${body.scope}-${row.row_id}-${season}`,statSources:impactSources(row),gameId:'',sport:'WNBA',searchType:body.searchType,scope:body.scope,entityName:row.entity_name,entityId:String(row.row_id),team:row.team??'—',opponent:'—',date:'',season,gameStage:body.gameStage==='Playoffs'?'Playoffs':'Regular Season',homeAway:'Home',result:'D',finalScore:`${row.games_played} GP`,gamesPlayed:Number(row.games_played),seasonsPlayed:Number(row.seasons_played),careerYear:row.career_year===null||row.career_year===undefined?undefined:Number(row.career_year),stageLabel:body.gameStage??'Any',stats}}

function explain(stats:Record<string,number>,c:Condition){const actual=stats[c.statistic],v=c.value??0;const target=c.operator==='gte'?`≥ ${v}`:c.operator==='lte'?`≤ ${v}`:c.operator==='eq'?`= ${v}`:`between ${v} and ${c.secondValue}`;const met=actual!==undefined&&(c.operator==='gte'?actual>=v:c.operator==='lte'?actual<=v:c.operator==='eq'?actual===v:c.secondValue!==undefined&&actual>=Math.min(v,c.secondValue)&&actual<=Math.max(v,c.secondValue));return{statistic:c.statistic,actual:actual??null,met,targetText:target,missText:met?undefined:`needed ${target}`,normalizedMiss:met?0:1}}

export async function searchWnbaAggregate(body:Body){
 const meta=await pool.query(`SELECT min(substring(season,1,4)::int) min,max(substring(season,1,4)::int) max FROM wnba_games`);const min=Number(meta.rows[0].min),max=Number(meta.rows[0].max)
 const dep=body.searchType==='Player'?playerCoverageDependency:teamCoverageDependency;const active=(body.conditions??[]).filter(c=>c.operator!=='any').map(c=>dep[c.statistic]??c.statistic);const coverage=coverageFor(body.searchType,active,min,max)
 const useCareerYear =
  body.searchType === 'Player' &&
  body.careerYearOperator !== undefined &&
  body.careerYearOperator !== 'Any' &&
  careerYearNumber(body.careerYearValue) !== undefined

 const teamCareer =
  body.searchType === 'Team' &&
  body.scope === 'Career'

 const base = baseWhere(
  body,
  body.searchType === 'Player',
  coverage.startYear,
  teamCareer,
 )

 const baseCte =
  body.searchType === 'Player'
    ? playerAgg(body.scope, base.sql, useCareerYear)
    : teamAgg(body.scope, base.sql)
 const cte=seasonImpactCte('WNBA',body,baseCte,body.conditions??[])

 const cond = conditionWhere(
  body.conditions ?? [],
  base.values.length,
 )

 const withPrefix = useCareerYear
  ? `WITH ${careerSeasonCte}, agg AS (${cte})`
  : `WITH agg AS (${cte})`
 if(body.groupByPlayer && body.searchType==='Player' && body.scope==='Season'){
  const groupedStats=[...new Set((body.conditions??[]).filter(c=>c.operator!=='any'&&alias[c.statistic]).map(c=>c.statistic))]
  if(!groupedStats.length)return{total:0,records:[],closest:[],coverage,playerTotals:[],matchingPerformances:0}
  const rateKeys=new Set(['fieldGoalPct','threePointPct','freeThrowPct',...groupedStats.filter(key=>key.endsWith('PerGame'))])
  const groupedRate=(key:string)=>groupedSeasonRate(key,'p','WNBA')??`COALESCE(${rateKeys.has(key)?`AVG(p.${alias[key]})`:`SUM(p.${alias[key]})`},0)`
  const totalsJson=groupedStats.map(key=>`'${key}',ROUND((${groupedRate(key)})::numeric,3)`).join(',')
  const direction=body.sortDirection==='asc'?'ASC':'DESC';const limit=searchPageLimit(body.limit, 50, 200, body.graphPage);const offset=Math.max(body.offset??0,0)
  const eligiblePrefix=useCareerYear?`WITH ${careerSeasonCte}, agg AS (${cte}), eligible AS (SELECT row_id,entity_name,count(*)::int total_seasons,COALESCE(sum(games_played),0)::int total_games FROM agg GROUP BY row_id,entity_name)`:`WITH agg AS (${cte}), eligible AS (SELECT row_id,entity_name,count(*)::int total_seasons,COALESCE(sum(games_played),0)::int total_games FROM agg GROUP BY row_id,entity_name)`
  const havingCond=conditionWhere(body.conditions??[],base.values.length)
  const sortKey=body.sortBy??groupedStats[0]
  const sortExpr=sortKey==='entity'?'p.entity_name':sortKey==='totalGames'?'max(e.total_games)':sortKey==='percentGames'?'SUM(p.games_played)::numeric/NULLIF(max(e.total_games),0)':sortKey==='matchingGames'?'SUM(p.games_played)':sortKey==='totalSeasons'?'max(e.total_seasons)':sortKey==='percentSeasons'?'count(*)::numeric/NULLIF(max(e.total_seasons),0)':sortKey==='matchingSeasons'?'count(*)':groupedRate(groupedStats.includes(sortKey)?sortKey:groupedStats[0])
  const totalResult=await pool.query(`${eligiblePrefix} SELECT count(DISTINCT p.row_id)::int total FROM agg p ${havingCond.sql}`,[...base.values,...havingCond.values])
  const performanceResult=await pool.query(`${eligiblePrefix} SELECT count(*)::int total FROM agg p ${havingCond.sql}`,[...base.values,...havingCond.values])
  const rows=await pool.query(`${eligiblePrefix} SELECT p.row_id::text player_id,p.entity_name player_name,count(*)::int seasons,COALESCE(sum(p.games_played),0)::int games,max(e.total_seasons)::int total_seasons,max(e.total_games)::int total_games,jsonb_strip_nulls(jsonb_build_object(${totalsJson})) stats FROM agg p JOIN eligible e ON e.row_id=p.row_id ${havingCond.sql} GROUP BY p.row_id,p.entity_name ORDER BY ${sortExpr} ${direction} NULLS LAST,p.entity_name ASC,p.row_id ASC LIMIT $${base.values.length+havingCond.values.length+1} OFFSET $${base.values.length+havingCond.values.length+2}`,[...base.values,...havingCond.values,limit,offset])
  return{total:Number(totalResult.rows[0]?.total??0),records:[],closest:[],coverage,playerTotals:rows.rows.map(r=>({playerId:String(r.player_id),playerName:r.player_name,games:Number(r.games),totalGames:Number(r.total_games),seasons:Number(r.seasons),totalSeasons:Number(r.total_seasons),stats:r.stats})),matchingPerformances:Number(performanceResult.rows[0]?.total??0)}
 }

 const count=await pool.query(`${withPrefix} SELECT count(*)::int count FROM agg ${cond.sql}`,[...base.values,...cond.values]);const total=count.rows[0]?.count??0

 const allowedSort = new Set(['season', 'entity', 'team', ...Object.keys(alias)])

 const sort = allowedSort.has(body.sortBy ?? '')
   ? body.sortBy === 'season'
     ? 'start_season'
     : body.sortBy === 'entity'
       ? 'entity_name'
       : body.sortBy === 'team'
         ? 'team'
         : alias[body.sortBy!]
   : body.scope === 'Season'
     ? 'start_season'
     : body.searchType === 'Team'
       ? 'wins'
       : 'points'

 const dir = body.sortDirection === 'asc' ? 'ASC' : 'DESC'
 const limit = searchPageLimit(body.limit, 50, 200, body.graphPage)
 const offset = Math.max(body.offset ?? 0, 0)

 const rows=await pool.query(
  `${withPrefix} SELECT * FROM agg ${cond.sql} ORDER BY ${sort} ${dir} NULLS LAST, entity_name ASC,row_id ASC,start_season ASC LIMIT $${base.values.length+cond.values.length+1} OFFSET $${base.values.length+cond.values.length+2}`,
  [...base.values,...cond.values,limit,offset],
 )

 let closest:any[]=[]
 const activeConditions=(body.conditions??[]).filter(c=>c.operator!=='any'&&c.value!==undefined)

 if(total===0&&activeConditions.length){
  const co=closestOrder(activeConditions)
  const shifted=co.values
  const sql=co.distance.replace(/\$(\d+)/g,(_,d)=>`$${base.values.length+Number(d)}`)
  const met=co.met.replace(/\$(\d+)/g,(_,d)=>`$${base.values.length+Number(d)}`)
  const cr=await pool.query(
    `${withPrefix} SELECT *,${sql} normalized_distance,${met} conditions_met FROM agg ORDER BY normalized_distance ASC,conditions_met DESC,${body.scope==='Season'?'start_season DESC,':''}entity_name ASC LIMIT 5`,
    [...base.values,...shifted],
  )

  closest=cr.rows.map(r=>{
    const rec=record(r,body)
    const explanations=activeConditions.map(c=>explain(rec.stats,c))
    const distance=Number(r.normalized_distance??0)
    return{
      record:rec,
      distance,
      similarity:Math.round(100/(1+distance)),
      conditionsMet:Number(r.conditions_met??0),
      conditionCount:activeConditions.length,
      explanations,
    }
  })
 }

 return{
  total,
  records:rows.rows.map(r=>record(r,body)),
  closest,
  coverage,
 }
}
