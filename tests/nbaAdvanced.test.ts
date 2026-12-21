import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { seedNba, seedWnba, seedNfl } from './fixtures'
import { PGlite } from '@electric-sql/pglite'
import { advancedDefinitions, advancedStats, advancedCoverageAuditSql } from '../server/advancedStats'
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
  await seedNba(db)
})
after(async () => { await pool?.end(); await db.close() })
const approx = (actual: number, expected: number, tolerance = 0.001) => assert.ok(Math.abs(actual-expected)<tolerance, `${actual} != ${expected}`)
const ts = {statistic:'trueShootingPct',operator:'gte' as const,value:0.4}
test('registry is distinct by league/entity and coverage uses required fields', () => {
  assert.equal(new Set(advancedStats.filter(s=>s.sport==='NBA').map(s=>s.key)).size,44)
  assert.equal(advancedDefinitions('NBA','Team').length,23)
  assert.equal(advancedDefinitions('WNBA','Player').length,30)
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
  approx(a.stats.gameScore,12.7)
  approx(a.stats.twoPointPct,1)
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
  approx(s.records[0].stats.twoPointPct,.5)
  approx(s.records[0].stats.gameScore,(12.7+13.2)/2)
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
  approx(g.records[0].stats.estimatedPossessionsPerGame,91.3)
  approx(g.records[0].stats.estimatedNetRating,1000/91.3)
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
  await seedWnba(db)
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
  await seedNfl(db)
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
  approx(c.records[0].stats.sackRate,5/45)
  approx(c.records[0].stats.passingYardsPerCompletion,14)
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
  approx(wr.records[0].stats.scrimmageYardsPerTouch,145/13)
  approx(wr.records[0].stats.receivingTouchdownRate,2/15)
})

test('graph rows use stable identities, preserve missing values, chronology, and safe CSV',async()=>{
  const {toGraphRows,trendSeries,csvGraph,groupGraphPoints}=await import('../src/lib/graphData')
  const r=await search({searchType:'Player',player:'A',conditions:[ts]})
  const rows=toGraphRows(r.records)
  assert.equal(rows[0].entityId,'1')
  assert.ok(rows.every(x=>Number.isFinite(x.time)))
  const series=trendSeries(rows,'1','trueShootingPct')
  assert.equal(series.length,3)
  assert.equal(series[0].row.entityName,'A')
  const overlapping=groupGraphPoints(rows.map(row=>({x:1,y:2,row})))
  assert.equal(overlapping.length,1)
  assert.equal(overlapping[0].points.length,rows.length)
  assert.ok(series.every((x,i)=>i===0||x.time>=series[i-1].time))
  const missing=trendSeries([...rows,{label:'missing',entityName:'A',entityId:'1',time:0,stats:{}}],'1','trueShootingPct')
  assert.equal(missing[0].value,null)
  const csv=csvGraph([{label:'=FORMULA',entityName:'=FORMULA',stats:{trueShootingPct:.6}}],['trueShootingPct'])
  assert.ok(csv.includes("'=FORMULA"))
  assert.ok(csv.includes('0.6'))
})

test('all-league read-only coverage audit executes against isolated schema fixtures',async()=>{
  const sql=await readFile(new URL('../docs/advanced-coverage-audit.sql',import.meta.url),'utf8')
  assert.equal(sql,advancedCoverageAuditSql())
  await db.exec(sql)
  const check=await db.query('SELECT count(*)::int AS count FROM nba_games')
  assert.equal(check.rows[0].count,4)
})

test('graph paging loads every record, rejects partial/duplicate data and preserves normal limits',async()=>{
  const {loadGraphRows,graphDomain,GRAPH_PAGE_SIZE}=await import('../src/lib/graphData')
  const {searchPageLimit,GRAPH_MAX_ROWS}=await import('../server/graphLimits')
  const r=await search({searchType:'Player',player:'A',conditions:[ts]})
  const base=r.records[0]
  const total=GRAPH_PAGE_SIZE+405
  const offsets:number[]=[]
  const progress:number[]=[]
  const signal=new AbortController().signal
  const rows=await loadGraphRows(total,false,async(limit,offset)=>{
    offsets.push(offset)
    return {total,records:Array.from({length:limit},(_,i)=>({...base,gameId:String(offset+i)}))}
  },signal,n=>progress.push(n))
  assert.equal(rows.length,total)
  assert.equal(new Set(rows.map(r=>r.identity)).size,total)
  assert.deepEqual(offsets,[0,GRAPH_PAGE_SIZE])
  assert.deepEqual(progress,[GRAPH_PAGE_SIZE,total])
  await assert.rejects(loadGraphRows(2,false,async()=>({total:2,records:[base,base]}),signal,()=>{}),/changed/)
  await assert.rejects(loadGraphRows(2,false,async()=>({total:3,records:[base]}),signal,()=>{}),/changed/)
  await assert.rejects(loadGraphRows(GRAPH_MAX_ROWS+1,false,async()=>{throw new Error('should not request')},signal,()=>{}),/Narrow/)
  const controller=new AbortController();controller.abort()
  await assert.rejects(loadGraphRows(2,false,async()=>{throw new Error('should not request')},controller.signal,()=>{}),{name:'AbortError'})
  assert.equal(searchPageLimit(100000,50,200,false),200)
  assert.equal(searchPageLimit(100000,50,200,true),GRAPH_PAGE_SIZE)
  assert.equal(searchPageLimit(-10,50,200,true),1)
  assert.deepEqual(graphDomain(Array.from({length:150000},(_,i)=>i)),[-8999.94,158998.94])
})

test('rounded graph ticks contain every point and point details retain sort values',async()=>{
  const {niceGraphAxis,graphDetailValue}=await import('../src/lib/graphData')
  const axis=niceGraphAxis([42,77])
  assert.ok(axis.min<=42&&axis.max>=77)
  assert.deepEqual(axis.ticks.map(t=>t.value),[30,40,50,60,70,80])
  const fraction=niceGraphAxis([.41,.73])
  assert.ok(fraction.ticks.every(t=>t.label.length<8))
  const year=niceGraphAxis([1997,2026],'year')
  assert.ok(year.ticks.every(t=>Number.isInteger(t.value)))
  const date=niceGraphAxis([Date.UTC(1997,0,1),Date.UTC(2026,11,1)],'date')
  assert.ok(date.min<=Date.UTC(1997,0,1)&&date.max>=Date.UTC(2026,11,1))
  const row={label:'A',entityName:'A',stats:{points:10,assists:4},counts:{matchingGames:3,percentGames:75}}
  assert.equal(graphDetailValue(row,'assists'),4)
  assert.equal(graphDetailValue(row,'matchingGames'),3)
  assert.equal(graphDetailValue(row,'percentGames'),75)
  assert.equal(graphDetailValue(row,'blocks'),undefined)
})

test('contextual Four Factors, PIE, estimated usage and overtime pace preserve real coverage',async()=>{
  const teams=await search({searchType:'Team',team:'AAA',conditions:[{statistic:'offensiveReboundPct',operator:'gte',value:.2}]})
  approx(teams.records[0].stats.offensiveReboundPct,.25)
  approx(teams.records[0].stats.defensiveReboundPct,.75)
  approx(teams.records[0].stats.opponentEffectiveFieldGoalPct,37.5/80)
  const existing=await search({searchType:'Player',player:'A'})
  assert.ok(existing.records.every(r=>r.stats.usagePct===undefined)) // incomplete fixture minutes
  assert.ok(existing.records.every(r=>Number.isFinite(r.stats.playerImpactEstimate)))
  await db.exec(`
    INSERT INTO nba_games(game_id,season,game_date,season_type,home_team_id,home_team,away_team_id,away_team,home_score,away_score)
      VALUES('context','2025-26','2025-11-01','Regular Season',1,'AAA',2,'BBB',100,90);
    INSERT INTO nba_team_games SELECT 'context',team_id,team,opponent_id,opponent,points,rebounds,assists,steals,blocks,fg_made,fg_attempted,fg_pct,three_made,three_attempted,three_pct,ft_made,ft_attempted,ft_pct,offensive_rebounds,defensive_rebounds,turnovers,personal_fouls,plus_minus FROM nba_team_games WHERE game_id='g1';
    INSERT INTO nba_player_games(game_id,player_id,player_name,team_id,team,opponent_id,opponent,played,minutes,points,fg_made,fg_attempted,three_made,three_attempted,ft_made,ft_attempted,rebounds,offensive_rebounds,defensive_rebounds,assists,steals,blocks,personal_fouls,turnovers)
    SELECT 'context',100+i,'Context '||i,CASE WHEN i<=5 THEN 1 ELSE 2 END,CASE WHEN i<=5 THEN 'AAA' ELSE 'BBB' END,
      CASE WHEN i<=5 THEN 2 ELSE 1 END,CASE WHEN i<=5 THEN 'BBB' ELSE 'AAA' END,true,53,20,8,16,2,6,2,4,8,2,6,4,1,1,4,2 FROM generate_series(1,10) i;
  `)
  const r=(await search({searchType:'Player',player:'Context 1',conditions:[{statistic:'usagePct',operator:'gte',value:.1}]})).records.find(r=>r.entityName==='Context 1')!
  approx(r.stats.usagePct,(16+1.76+2)/(80+8.8+10))
  approx(r.stats.playerOffensiveReboundPct,2/40)
  approx(r.stats.playerTotalReboundPct,8/80)
  approx(r.stats.assistPct,4/(40-8))
  approx(r.stats.pointsPer100Poss,2000/91.3)
  const t=(await search({searchType:'Team',team:'AAA',conditions:[{statistic:'estimatedPace',operator:'gte',value:80}]})).records[0]
  assert.equal(t.gameId,'context')
  approx(t.stats.estimatedPace,91.3*48/53)
  const season=await aggregate({scope:'Season',searchType:'Player',player:'Context 1',seasonOperator:'Exactly',seasonValue:'2025-26',conditions:[{statistic:'usagePct',operator:'gte',value:.1}]})
  approx(season.records.find(r=>r.entityName==='Context 1')!.stats.usagePct,r.stats.usagePct)
})
test('source-backed season metrics enforce stage, exact game counts and full-season scope',async()=>{
  const s=await aggregate({scope:'Season',searchType:'Player',player:'A',gameStage:'Regular Season',conditions:[{statistic:'impact_per',operator:'gte',value:20}],sortBy:'impact_per'})
  assert.equal(s.total,1)
  assert.equal(s.records[0].stats.impact_per,21)
  assert.equal(s.records[0].stats.impact_openrapm,undefined)
  const combined=await aggregate({scope:'Season',searchType:'Player',player:'A',conditions:[{statistic:'impact_openrapm',operator:'gte',value:3}]})
  assert.equal(combined.total,1)
  assert.equal(combined.records[0].stats.impact_openrapm,4.5)
  await assert.rejects(aggregate({scope:'Career',searchType:'Player',conditions:[{statistic:'impact_per',operator:'gte',value:10}]}),/full-season/)
  await assert.rejects(aggregate({scope:'Season',searchType:'Player',gameStage:'Regular Season',team:'AAA',conditions:[{statistic:'impact_per',operator:'gte',value:10}]}),/full-season/)
  await assert.rejects(aggregate({scope:'Season',searchType:'Player',gameStage:'Regular Season',groupByPlayer:true,conditions:[{statistic:'impact_per',operator:'gte',value:10}]}),/full-season/)
})
test('NFL new source components preserve signed values and ratio-of-sums',async()=>{
  const {searchNfl}=await import('../server/nflRepository')
  const {searchNflAggregate}=await import('../server/nflAggregateRepository')
  const g=await searchNfl({searchType:'Player',player:'QB',conditions:[{statistic:'passingEpaPerDropback',operator:'lte',value:0}]})
  assert.equal(g.total,1);approx(g.records[0].stats.passingEpaPerDropback,-3/33)
  const c=await searchNflAggregate({scope:'Career',searchType:'Player',player:'QB',conditions:[{statistic:'adjustedNetYardsPerAttempt',operator:'gte',value:0}]})
  approx(c.records[0].stats.adjustedNetYardsPerAttempt,218/45)
  approx(c.records[0].stats.passingEpaPerDropback,1/45)
  approx(c.records[0].stats.passingAirYardsPerAttempt,270/40)
  assert.ok((await searchNfl({searchType:'Player',player:'Missing'})).records.every(r=>r.stats.passingEpaPerDropback===undefined))
})
