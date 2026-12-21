import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { advancedDefinitions, advancedStats } from '../server/advancedStats'
import { coverageFor } from '../server/nbaCoverage'

const db = new PGlite()
let search: typeof import('../server/nbaRepository').searchNba
let aggregate: typeof import('../server/nbaAggregateRepository').searchNbaAggregate
let pool: typeof import('../server/db').pool
before(async () => {
  // The real repositories execute SQL against isolated, in-memory PostgreSQL.
  // The dummy URL is never contacted; override the query method before import.
  process.env.DATABASE_URL = 'postgresql://localhost/unused_test_only'
  pool = (await import('../server/db')).pool
  pool.query = (async (sql: string, values?: unknown[]) => db.query(sql, values)) as typeof pool.query
  search = (await import('../server/nbaRepository')).searchNba
  aggregate = (await import('../server/nbaAggregateRepository')).searchNbaAggregate
  await db.exec(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'))
  await db.exec(`
    INSERT INTO nba_games (game_id,season,game_date,season_type,home_team_id,home_team,away_team_id,away_team,home_score,away_score)
    VALUES ('g1','2023-24','2023-11-01','Regular Season',1,'AAA',2,'BBB',100,90),
      ('g2','2023-24','2023-11-02','Regular Season',1,'AAA',2,'BBB',100,90),
      ('g3','2024-25','2024-11-01','Regular Season',1,'AAA',2,'BBB',100,90),
      ('old','1970-71','1970-11-01','Regular Season',1,'AAA',2,'BBB',100,90);
    INSERT INTO nba_player_games (game_id,player_id,player_name,team_id,team,opponent_id,opponent,played,minutes,points,rebounds,assists,fg_made,fg_attempted,three_made,three_attempted,ft_attempted,turnovers)
    VALUES ('g1',1,'A',1,'AAA',2,'BBB',true,20,10,5,4,4,5,2,3,0,1),
      ('g2',1,'A',1,'AAA',2,'BBB',true,30,20,5,6,8,20,4,10,0,3),
      ('g3',1,'A',1,'AAA',2,'BBB',true,10,8,2,2,4,4,0,0,0,0),
      ('g1',2,'B',1,'AAA',2,'BBB',true,10,0,1,2,0,0,0,0,0,0),
      ('g2',2,'B',1,'AAA',2,'BBB',true,10,2,1,2,1,2,0,1,NULL,1),
      ('g1',3,'DNP',1,'AAA',2,'BBB',false,0,0,0,0,0,0,0,0,0,0),
      ('old',4,'Historical',1,'AAA',2,'BBB',true,20,12,3,3,6,10,0,0,0,0);
    INSERT INTO nba_team_games (game_id,team_id,team,opponent_id,opponent,points,fg_made,fg_attempted,three_made,three_attempted,ft_attempted,assists,turnovers)
    SELECT game_id,1,'AAA',2,'BBB',100,40,80,10,30,20,20,10 FROM nba_games;
    INSERT INTO nba_team_games (game_id,team_id,team,opponent_id,opponent,points,fg_made,fg_attempted,three_made,three_attempted,ft_attempted,assists,turnovers)
    SELECT game_id,2,'BBB',1,'AAA',90,35,80,5,25,20,15,15 FROM nba_games;
  `)
})
after(async () => { await pool?.end(); await db.close() })
const approx = (actual: number, expected: number, tolerance = 0.001) => assert.ok(Math.abs(actual-expected)<tolerance, `${actual} != ${expected}`)
const ts = {statistic:'trueShootingPct',operator:'gte' as const,value:0.4}
test('registry is distinct by league/entity and coverage uses required fields', () => {
  assert.equal(new Set(advancedStats.filter(s=>s.sport==='NBA').map(s=>s.key)).size,12)
  assert.equal(advancedDefinitions('NBA','Team').length,6)
  assert.equal(advancedDefinitions('WNBA','Player').length,12)
  assert.equal(coverageFor('Player',['effectiveFieldGoalPct'],1946,2026).startYear,1979)
  assert.equal(coverageFor('Team',['turnoverPct'],1946,2026).startYear,1985)
})
test('game filters, descending sort, formulas and zero/missing input', async () => {
  const r = await search({searchType:'Player',conditions:[ts],sortBy:'trueShootingPct',sortDirection:'desc'})
  assert.equal(r.total,4)
  assert.equal(r.records[0].stats.trueShootingPct,1)
  const a=r.records.find(x=>x.gameId==='g1' && x.entityName==='A')!
  approx(a.stats.effectiveFieldGoalPct,1)
  approx(a.stats.threePointAttemptRate,0.6)
  approx(a.stats.freeThrowAttemptRate,0)
  approx(a.stats.assistTurnoverRatio,4)
  approx(a.stats.turnoverPct,1/6)
  approx(a.stats.pointsPer36,18)
  approx(a.stats.reboundsPer36,9)
  const missing = await search({searchType:'Player',player:'B'})
  assert.ok(missing.records.every(x=>x.stats.trueShootingPct===undefined))
  const historic=await search({searchType:'Player',player:'Historical'})
  assert.equal(historic.records[0].stats.effectiveFieldGoalPct,undefined)
  assert.equal(historic.records[0].stats.trueShootingPct,0.6)
})
test('season, career, and grouped searches use weighted components', async () => {
  const s=await aggregate({scope:'Season',searchType:'Player',player:'A',seasonOperator:'Exactly',seasonValue:'2023-24',conditions:[ts]})
  approx(s.records[0].stats.trueShootingPct,30/50)
  approx(s.records[0].stats.assistTurnoverRatio,10/4)
  const c=await aggregate({scope:'Career',searchType:'Player',player:'A',conditions:[ts]})
  approx(c.records[0].stats.trueShootingPct,38/58)
  approx(c.records[0].stats.assistTurnoverRatio,12/4)
  const gg=await search({searchType:'Player',player:'A',conditions:[ts],groupByPlayer:true,sortBy:ts.statistic})
  approx(gg.playerTotals![0].stats.trueShootingPct,38/58)
  const gs=await aggregate({scope:'Season',searchType:'Player',player:'A',conditions:[ts],groupByPlayer:true,sortBy:ts.statistic})
  approx(gs.playerTotals![0].stats.trueShootingPct,38/58)
  const m=await aggregate({scope:'Career',searchType:'Player',player:'B'})
  assert.equal(m.records[0].stats.trueShootingPct,undefined)
})
test('team search works across scopes and pre-coverage games do not enter rates', async () => {
  const g=await search({searchType:'Team',team:'AAA',conditions:[ts]})
  assert.equal(g.total,3)
  approx(g.records[0].stats.trueShootingPct,100/177.6)
  const s=await aggregate({scope:'Season',searchType:'Team',team:'AAA',conditions:[ts]})
  assert.equal(s.total,2)
  const c=await aggregate({scope:'Career',searchType:'Team',team:'AAA',conditions:[ts]})
  assert.equal(c.records[0].gamesPlayed,4)
  approx(c.records[0].stats.trueShootingPct,300/(3*177.6))
  assert.equal(c.records[0].stats.pointsPer36,undefined)
})
test('traditional searches, closest matches and participation filtering still work', async () => {
  const g=await search({searchType:'Player',conditions:[{statistic:'points',operator:'gte',value:10}]})
  assert.equal(g.total,3)
  const c=await aggregate({scope:'Season',searchType:'Player',conditions:[{...ts,value:5}]})
  assert.equal(c.total,0)
  assert.ok(c.closest.length>0)
})

test('WNBA game, season, career, team and grouped metrics', async()=>{
  await db.exec((await readFile(new URL('../db/schema.sql',import.meta.url),'utf8')).replaceAll('nba_','wnba_'))
  await db.exec(`
    INSERT INTO wnba_games SELECT game_id,substring(season,1,4),game_date,season_type,home_team_id,home_team,away_team_id,away_team,home_score,away_score,source FROM nba_games WHERE game_id<>'old';
    INSERT INTO wnba_player_games SELECT * FROM nba_player_games WHERE game_id<>'old';
    INSERT INTO wnba_team_games SELECT * FROM nba_team_games WHERE game_id<>'old';
  `)
  const {searchWnba}=await import('../server/wnbaRepository')
  const {searchWnbaAggregate}=await import('../server/wnbaAggregateRepository')
  const g=await searchWnba({searchType:'Player',player:'A',conditions:[ts]})
  assert.equal(g.total,3)
  approx(g.records.find(x=>x.gameId==='g1')!.stats.pointsPer40,20)
  const s=await searchWnbaAggregate({searchType:'Player',scope:'Season',player:'A',seasonOperator:'Exactly',seasonValue:'2023',conditions:[ts]})
  approx(s.records[0].stats.trueShootingPct,.6)
  const c=await searchWnbaAggregate({searchType:'Player',scope:'Career',player:'A',conditions:[ts]})
  approx(c.records[0].stats.trueShootingPct,38/58)
  const gg=await searchWnba({searchType:'Player',player:'A',conditions:[ts],groupByPlayer:true})
  approx(gg.playerTotals![0].stats.trueShootingPct,38/58)
  const gs=await searchWnbaAggregate({searchType:'Player',scope:'Season',player:'A',conditions:[ts],groupByPlayer:true})
  approx(gs.playerTotals![0].stats.trueShootingPct,38/58)
  const t=await searchWnbaAggregate({searchType:'Team',scope:'Career',team:'AAA',conditions:[ts]})
  approx(t.records[0].stats.trueShootingPct,100/177.6)
  const tg=await searchWnba({searchType:'Team',team:'AAA',conditions:[ts]})
  assert.equal(tg.total,3)
  assert.equal(t.records[0].stats.pointsPer40,undefined)
})

test('NFL player and team advanced metrics across scopes and grouped searches',async()=>{
  await db.exec(await readFile(new URL('../db/003_nfl.sql',import.meta.url),'utf8'))
  await db.exec(await readFile(new URL('../db/005_nfl_kicking_completeness.sql',import.meta.url),'utf8'))
  await db.exec(`
    INSERT INTO nfl_games(game_id,season,game_date,season_type,home_team,away_team,home_score,away_score)
    VALUES ('n1',2023,'2023-09-01','Regular Season','KC','BUF',30,20),
      ('n2',2024,'2024-09-01','Regular Season','KC','BUF',30,20),
      ('old',1998,'1998-09-01','Regular Season','KC','BUF',30,20);
    INSERT INTO nfl_player_games(game_id,player_id,player_name,team,opponent,passing_attempts,passing_yards,passing_touchdowns,passing_interceptions,targets,receptions,receiving_yards)
    VALUES ('n1','q','QB','KC','BUF',10,100,2,0,0,0,0),
      ('n2','q','QB','KC','BUF',30,180,1,2,0,0,0),
      ('old','q','QB','KC','BUF',20,200,1,0,0,0,0),
      ('n1','r','WR','KC','BUF',0,0,0,0,10,6,90),
      ('n2','r','WR','KC','BUF',0,0,0,0,5,4,40),
      ('n1','m','Missing','KC','BUF',10,100,1,NULL,NULL,NULL,NULL);
    INSERT INTO nfl_team_games(game_id,team,opponent,points,points_allowed,passing_attempts,passing_yards,passing_touchdowns,interceptions_thrown,rushing_attempts,rushing_yards)
    SELECT game_id,'KC','BUF',30,20,20,160,2,1,25,100 FROM nfl_games;
  `)
  const {searchNfl}=await import('../server/nflRepository')
  const {searchNflAggregate}=await import('../server/nflAggregateRepository')
  const ypa={statistic:'passingYardsPerAttempt',operator:'gte' as const,value:5}
  const g=await searchNfl({searchType:'Player',player:'QB',conditions:[ypa],sortBy:ypa.statistic,sortDirection:'desc'})
  assert.equal(g.total,2)
  approx(g.records[0].stats.passingYardsPerAttempt,10)
  approx(g.records[0].stats.adjustedPassingYardsPerAttempt,14)
  const c=await searchNflAggregate({searchType:'Player',scope:'Career',player:'QB',conditions:[ypa]})
  approx(c.records[0].stats.passingYardsPerAttempt,7)
  approx(c.records[0].stats.adjustedPassingYardsPerAttempt,250/40)
  const gg=await searchNfl({searchType:'Player',player:'QB',conditions:[ypa],groupByPlayer:true})
  approx(gg.playerTotals![0].stats.passingYardsPerAttempt,7)
  const gs=await searchNflAggregate({searchType:'Player',scope:'Season',player:'QB',conditions:[ypa],groupByPlayer:true})
  approx(gs.playerTotals![0].stats.passingYardsPerAttempt,7)
  const closest=await searchNfl({searchType:'Player',player:'QB',conditions:[{...ypa,value:99}]})
  assert.ok(closest.closest.some(x=>x.record.stats.passingYardsPerAttempt===10))
  const m=await searchNfl({searchType:'Player',player:'Missing'})
  assert.equal(m.records[0].stats.passingInterceptionRate,undefined)
  const t=await searchNfl({searchType:'Team',team:'KC',conditions:[ypa]})
  assert.equal(t.total,2)
  approx(t.records[0].stats.passingInterceptionRate,.05)
  const tc=await searchNflAggregate({searchType:'Team',scope:'Career',team:'KC',conditions:[ypa]})
  approx(tc.records[0].stats.teamRushingYardsPerAttempt,4)
  const wr=await searchNflAggregate({searchType:'Player',scope:'Career',player:'WR',conditions:[{statistic:'catchRate',operator:'gte',value:.5}]})
  approx(wr.records[0].stats.catchRate,10/15)
  approx(wr.records[0].stats.receivingYardsPerTarget,130/15)
})

test('graph rows use stable identities, preserve missing values, chronology, and safe CSV',async()=>{
  const {toGraphRows,trendSeries,csvGraph}=await import('../src/lib/graphData')
  const r=await search({searchType:'Player',player:'A',conditions:[ts]})
  const rows=toGraphRows(r.records)
  assert.equal(rows[0].entityId,'1')
  assert.ok(rows.every(x=>Number.isFinite(x.time)))
  const series=trendSeries(rows,'1','trueShootingPct')
  assert.equal(series.length,3)
  assert.ok(series.every((x,i)=>i===0||x.time>=series[i-1].time))
  const missing=trendSeries([...rows,{label:'missing',entityName:'A',entityId:'1',time:0,stats:{}}],'1','trueShootingPct')
  assert.equal(missing[0].value,null)
  const csv=csvGraph([{label:'=FORMULA',entityName:'=FORMULA',stats:{trueShootingPct:.6}}],['trueShootingPct'])
  assert.ok(csv.includes("'=FORMULA"))
  assert.ok(csv.includes('0.6'))
})

test('all-league read-only coverage audit executes against isolated schema fixtures',async()=>{
  const sql=await readFile(new URL('../docs/advanced-coverage-audit.sql',import.meta.url),'utf8')
  await db.exec(sql)
  const check=await db.query('SELECT count(*)::int AS count FROM nba_games')
  assert.equal(check.rows[0].count,4)
})
