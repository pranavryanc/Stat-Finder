// Pure registry, shared by API and web. No DB connection or runtime side effects.
// Ratios retain additive components for weighted aggregation and future charts.
type Sport = 'NBA' | 'WNBA' | 'NFL'
type Entity = 'Player' | 'Team'
type Term = readonly [column: string, coefficient: number]
type AdvancedStat = {
  sport: Sport
  key: string
  label: string
  unit: 'fraction' | 'ratio' | 'per36' | 'per40'
  coverage: Partial<Record<Entity, number>>
  numerator: readonly Term[]
  denominator: readonly Term[]
  scale: number
  source: string
}
const glossary = 'https://www.nba.com/stats/help/glossary'
const reference = 'https://www.basketball-reference.com/about/glossary.html'
// Simple team possession estimate, averaged across the two opponents. This is
// not play-by-play possession counting or any provider's proprietary rating.
const possessionTerms: readonly Term[] = [['fg_attempted',.5],['ft_attempted',.22],['offensive_rebounds',-.5],['turnovers',.5],['opp.fg_attempted',.5],['opp.ft_attempted',.22],['opp.offensive_rebounds',-.5],['opp.turnovers',.5]]
const nbaStats: readonly AdvancedStat[] = [
  {sport:'NBA',key:'trueShootingPct',label:'True Shooting % (TS%)',unit:'fraction',coverage:{Player:1946,Team:1982},numerator:[['points',1]],denominator:[['fg_attempted',2],['ft_attempted',0.88]],scale:0.08,source:glossary},
  {sport:'NBA',key:'effectiveFieldGoalPct',label:'Effective Field Goal % (eFG%)',unit:'fraction',coverage:{Player:1979,Team:1982},numerator:[['fg_made',1],['three_made',0.5]],denominator:[['fg_attempted',1]],scale:0.08,source:glossary},
  {sport:'NBA',key:'threePointAttemptRate',label:'3-Point Attempt Rate (3PAr)',unit:'fraction',coverage:{Player:1979,Team:1985},numerator:[['three_attempted',1]],denominator:[['fg_attempted',1]],scale:0.10,source:reference},
  {sport:'NBA',key:'freeThrowAttemptRate',label:'Free Throw Attempt Rate (FTA/FGA)',unit:'ratio',coverage:{Player:1946,Team:1982},numerator:[['ft_attempted',1]],denominator:[['fg_attempted',1]],scale:0.10,source:glossary},
  {sport:'NBA',key:'assistTurnoverRatio',label:'Assist / Turnover Ratio',unit:'ratio',coverage:{Player:1977,Team:1985},numerator:[['assists',1]],denominator:[['turnovers',1]],scale:1,source:glossary},
  {sport:'NBA',key:'turnoverPct',label:'Turnover % (Box Score Estimate)',unit:'fraction',coverage:{Player:1977,Team:1985},numerator:[['turnovers',1]],denominator:[['fg_attempted',1],['ft_attempted',0.44],['turnovers',1]],scale:0.05,source:reference},
  {sport:'NBA',key:'pointsPer36',label:'Points Per 36 Minutes',unit:'per36',coverage:{Player:1951},numerator:[['points',36]],denominator:[['minutes',1]],scale:5,source:reference},
  {sport:'NBA',key:'reboundsPer36',label:'Rebounds Per 36 Minutes',unit:'per36',coverage:{Player:1951},numerator:[['rebounds',36]],denominator:[['minutes',1]],scale:3,source:reference},
  {sport:'NBA',key:'gameScore',label:'Hollinger Game Score (per game)',unit:'ratio',coverage:{Player:1977},numerator:[['points',1],['fg_made',.4],['fg_attempted',-.7],['ft_attempted',-.4],['ft_made',.4],['offensive_rebounds',.7],['defensive_rebounds',.3],['steals',1],['assists',.7],['blocks',.7],['personal_fouls',-.4],['turnovers',-1]],denominator:[],scale:5,source:reference},
  {sport:'NBA',key:'twoPointPct',label:'2-Point FG %',unit:'fraction',coverage:{Player:1979,Team:1985},numerator:[['fg_made',1],['three_made',-1]],denominator:[['fg_attempted',1],['three_attempted',-1]],scale:.08,source:reference},
  {sport:'NBA',key:'freeThrowScoringShare',label:'Points from Free Throws %',unit:'fraction',coverage:{Player:1946,Team:1982},numerator:[['ft_made',1]],denominator:[['points',1]],scale:.1,source:reference},
  {sport:'NBA',key:'threePointScoringShare',label:'Points from 3-Pointers %',unit:'fraction',coverage:{Player:1979,Team:1985},numerator:[['three_made',3]],denominator:[['points',1]],scale:.1,source:reference},
  {sport:'NBA',key:'teamAssistFgRate',label:'Team Assists per Made Field Goal',unit:'ratio',coverage:{Team:1982},numerator:[['assists',1]],denominator:[['fg_made',1]],scale:.1,source:reference},
  {sport:'NBA',key:'estimatedPossessionsPerGame',label:'Estimated Possessions per Game (Box Score)',unit:'ratio',coverage:{Team:1985},numerator:possessionTerms,denominator:[],scale:5,source:reference},
  {sport:'NBA',key:'estimatedOffensiveRating',label:'Estimated Offensive Rating (per 100 poss.)',unit:'ratio',coverage:{Team:1985},numerator:[['points',100]],denominator:possessionTerms,scale:10,source:reference},
  {sport:'NBA',key:'estimatedDefensiveRating',label:'Estimated Defensive Rating (per 100 poss.)',unit:'ratio',coverage:{Team:1985},numerator:[['opp.points',100]],denominator:possessionTerms,scale:10,source:reference},
  {sport:'NBA',key:'estimatedNetRating',label:'Estimated Net Rating (per 100 poss.)',unit:'ratio',coverage:{Team:1985},numerator:[['points',100],['opp.points',-100]],denominator:possessionTerms,scale:10,source:reference},

]
// WNBA shares the shooting/box score definitions, but normalizes minutes to 40.
const additionalNba: AdvancedStat[] = [
  ['assists','assists',2], ['steals','steals',1], ['blocks','blocks',1], ['turnovers','turnovers',1],
].map(([key,column,scale]) => ({sport:'NBA',key:key+'Per36',label:String(key)[0].toUpperCase()+String(key).slice(1)+' Per 36 Minutes',unit:'per36',coverage:{Player: key==='assists'?1951:key==='turnovers'?1977:1973},numerator:[[String(column),36]],denominator:[['minutes',1]],scale:Number(scale),source:reference}))
const wnbaStats: AdvancedStat[] = [...nbaStats,...additionalNba].map(stat => ({
  ...stat,sport:'WNBA',coverage:{...(stat.coverage.Player===undefined?{}:{Player:1997}),...(stat.coverage.Team===undefined?{}:{Team:1997})},
  ...(stat.unit==='per36'?{key:stat.key.replace('36','40'),label:stat.label.replace('36','40'),unit:'per40' as const,numerator:stat.numerator.map(([column])=>[column,40] as const)}:{})
}))
const nflSource = 'https://www.pro-football-reference.com/about/glossary.htm'
const nflStat = (key:string,label:string,unit:AdvancedStat['unit'],numerator:readonly Term[],denominator:readonly Term[],team=false,scale=1):AdvancedStat => ({
  sport:'NFL',key,label,unit,numerator,denominator,scale,coverage:team?{Team:1999}:{Player:1999},source:nflSource
})
const nflStats: AdvancedStat[] = [
  ...[false,true].flatMap(team=>[
    nflStat('passingYardsPerAttempt','Passing Yards per Attempt','ratio',[['passing_yards',1]],[['passing_attempts',1]],team,2),
    nflStat('passingTouchdownRate','Passing TD %','fraction',[['passing_touchdowns',1]],[['passing_attempts',1]],team,.03),
    nflStat('passingInterceptionRate','Passing INT %','fraction',[[team?'interceptions_thrown':'passing_interceptions',1]],[['passing_attempts',1]],team,.02),
  ]),
  nflStat('adjustedPassingYardsPerAttempt','Adjusted Yards per Attempt (AY/A)','ratio',[['passing_yards',1],['passing_touchdowns',20],['passing_interceptions',-45]],[['passing_attempts',1]],false,2),
  nflStat('catchRate','Catch %','fraction',[['receptions',1]],[['targets',1]],false,.1),
  nflStat('receivingYardsPerTarget','Receiving Yards per Target','ratio',[['receiving_yards',1]],[['targets',1]],false,2),
  nflStat('teamRushingYardsPerAttempt','Rushing Yards per Attempt','ratio',[['rushing_yards',1]],[['rushing_attempts',1]],true,1),
  nflStat('sackRate','Sack % (attempts + sacks)','fraction',[['sacks_taken',1]],[['passing_attempts',1],['sacks_taken',1]],false,.03),
  nflStat('passingYardsPerCompletion','Passing Yards per Completion','ratio',[['passing_yards',1]],[['completions',1]],false,3),
  ...[false,true].map(team=>nflStat('rushingTouchdownRate','Rushing TD % (per attempt)','fraction',[['rushing_touchdowns',1]],[['rushing_attempts',1]],team,.03)),
  nflStat('receivingTouchdownRate','Receiving TD % (per target)','fraction',[['receiving_touchdowns',1]],[['targets',1]],false,.03),
  nflStat('receivingTdPerReception','Receiving TD % (per catch)','fraction',[['receiving_touchdowns',1]],[['receptions',1]],false,.04),
  nflStat('scrimmageYardsPerTouch','Scrimmage Yards per Touch','ratio',[['rushing_yards',1],['receiving_yards',1]],[['rushing_attempts',1],['receptions',1]],false,2),
  nflStat('scrimmageTouchdownRate','Scrimmage TD % (per touch)','fraction',[['rushing_touchdowns',1],['receiving_touchdowns',1]],[['rushing_attempts',1],['receptions',1]],false,.03),
  nflStat('soloTackleShare','Solo Tackle Share (solo + assisted)','fraction',[['solo_tackles',1]],[['solo_tackles',1],['assisted_tackles',1]],false,.1),
  nflStat('teamPassAttemptShare','Pass Attempt Share (excludes sacks)','fraction',[['passing_attempts',1]],[['passing_attempts',1],['rushing_attempts',1]],true,.1),

]
export const advancedStats: readonly AdvancedStat[] = [...nbaStats,...additionalNba,...wnbaStats,...nflStats]
export const advancedFor = (sport: Sport, entity: Entity) => advancedStats.filter(stat => stat.sport === sport && stat.coverage[entity] !== undefined)
export const advancedDefinition = (key: string) => advancedStats.find(stat => stat.key === key)
export const advancedDefinitions = (sport: Sport, entity: Entity) => advancedFor(sport, entity).map(({key,label,unit}) => ({key,label:unit==='fraction' ? label+' (decimal)' : label,section:'Advanced',unit}))
const termsSql = (terms: readonly Term[], alias: string) => terms.length ? terms.map(([column,coefficient]) => `${coefficient} * ${column.startsWith('opp.')?column:alias+'.'+column}::numeric`).join(' + ') : '1::numeric'
const ratio = (num: string, den: string) => `(${num}) / NULLIF(GREATEST((${den}), 0), 0)`
const yearSql = 'substring(g.season,1,4)::int'

function parts(stat: AdvancedStat, entity: Entity, alias: string) {
  const numerator = termsSql(stat.numerator, alias)
  const denominator = termsSql(stat.denominator, alias)
  const eligible = `${stat.sport==='NFL'?'g.season':yearSql} >= ${stat.coverage[entity]}`
  const complete = `(${numerator}) IS NOT NULL AND (${denominator}) IS NOT NULL`
  return {numerator,denominator,eligible,complete}
}
export function gameAdvancedSql(entity: Entity, alias: string, sport: Sport='NBA') {
  return Object.fromEntries(advancedFor(sport, entity).map(stat => {
    const p = parts(stat, entity, alias)
    return [stat.key, `(CASE WHEN ${p.eligible} THEN ${ratio(p.numerator,p.denominator)} END)`]
  }))
}
// Null when any eligible row lacks a required input. Pre-coverage games are
// excluded from the metric, not treated as zero. Zero-attempt games contribute
// their real components, even when their standalone ratio is undefined.
function aggregateParts(stat: AdvancedStat, entity: Entity, alias: string) {
  const p = parts(stat,entity,alias)
  const strictSum = (value: string) => `CASE WHEN count(*) FILTER (WHERE ${p.eligible} AND NOT (${p.complete})) = 0 THEN sum(${value}) FILTER (WHERE ${p.eligible}) END`
  return {num:strictSum(p.numerator),den:strictSum(p.denominator)}
}
export function groupedGameRate(key: string, entity: Entity, alias: string, sport: Sport='NBA') {
  const stat = advancedFor(sport,entity).find(s=>s.key===key)
  if (!stat) return undefined
  const p = aggregateParts(stat,entity,alias)
  return ratio(p.num,p.den)
}
export const componentColumn = (key: string, part: 'num'|'den') => `adv_${key.toLowerCase()}_${part}`
export const valueColumn = (key: string) => `adv_${key.toLowerCase()}`
export function aggregateAdvancedColumns(entity: Entity, alias: string, sport: Sport='NBA') {
  return advancedFor(sport,entity).flatMap(stat => {
    const p = aggregateParts(stat,entity,alias)
    return [`${p.num} AS ${componentColumn(stat.key,'num')}`, `${p.den} AS ${componentColumn(stat.key,'den')}`, `${ratio(p.num,p.den)} AS ${valueColumn(stat.key)}`]
  }).join(', ')
}
export function groupedSeasonRate(key: string, alias: string, sport: Sport='NBA') {
  if (!advancedFor(sport,'Player').some(s=>s.key===key)) return undefined
  const num = `${alias}.${componentColumn(key,'num')}`
  const den = `${alias}.${componentColumn(key,'den')}`
  return `CASE WHEN count(${num})=count(*) AND count(${den})=count(*) THEN ${ratio(`sum(${num})`,`sum(${den})`)} END`
}
export function advancedAliases(entity: Entity, sport: Sport='NBA') {
  return Object.fromEntries(advancedFor(sport,entity).map(s=>[s.key,valueColumn(s.key)]))
}

// Generate the read-only audit from the exact same components as search.
export function advancedCoverageAuditSql() {
  const lines = ['-- Read-only inventory and registry input completeness by season and stage.',
    '-- Component presence is not proof of accuracy (historical zero sentinels may exist).',
    'BEGIN READ ONLY;']
  const sports = ['NBA','WNBA','NFL'] as const
  lines.push(sports.map(sport=>`SELECT '${sport}' AS league, min(season)::text AS first_season, max(season)::text AS latest_season, count(*) AS games FROM ${sport.toLowerCase()}_games`).join('\nUNION ALL ')+';')
  for (const sport of sports) for (const entity of ['Player','Team'] as const) {
    const league=sport.toLowerCase(),kind=entity.toLowerCase()
    const columns = advancedFor(sport,entity).flatMap(stat=>{
      const p=parts(stat,entity,'s')
      return [`count(*) FILTER (WHERE ${p.eligible} AND ${p.complete}) AS ${stat.key.toLowerCase()}_complete`,
        `count(*) FILTER (WHERE ${p.eligible} AND ${p.complete} AND (${p.denominator}) > 0) AS ${stat.key.toLowerCase()}_defined`]
    })
    const opponent=entity==='Team'&&sport!=='NFL'?` LEFT JOIN ${league}_team_games opp ON opp.game_id=s.game_id AND opp.team_id=s.opponent_id`:''
    const played=entity==='Player'&&sport!=='NFL'?' WHERE s.played IS TRUE':''
    lines.push(`SELECT '${sport}' AS league, '${entity}' AS entity, g.season,g.season_type,count(*) AS rows,\n  ${columns.join(',\n  ')}\nFROM ${league}_${kind}_games s JOIN ${league}_games g ON g.game_id=s.game_id${opponent}${played}\nGROUP BY g.season,g.season_type ORDER BY g.season,g.season_type;`)
  }
  return lines.join('\n\n')+'\n\nROLLBACK;\n'
}
