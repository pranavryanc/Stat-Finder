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
  assert.equal(new Set(advancedStats.map(s=>s.key)).size,8)
  assert.equal(advancedDefinitions('NBA','Team').length,6)
  assert.equal(advancedDefinitions('WNBA','Player').length,0)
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
