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
const nbaStats: readonly AdvancedStat[] = [
  {sport:'NBA',key:'trueShootingPct',label:'True Shooting % (TS%)',unit:'fraction',coverage:{Player:1946,Team:1982},numerator:[['points',1]],denominator:[['fg_attempted',2],['ft_attempted',0.88]],scale:0.08,source:glossary},
  {sport:'NBA',key:'effectiveFieldGoalPct',label:'Effective Field Goal % (eFG%)',unit:'fraction',coverage:{Player:1979,Team:1982},numerator:[['fg_made',1],['three_made',0.5]],denominator:[['fg_attempted',1]],scale:0.08,source:glossary},
  {sport:'NBA',key:'threePointAttemptRate',label:'3-Point Attempt Rate (3PAr)',unit:'fraction',coverage:{Player:1979,Team:1985},numerator:[['three_attempted',1]],denominator:[['fg_attempted',1]],scale:0.10,source:reference},
  {sport:'NBA',key:'freeThrowAttemptRate',label:'Free Throw Attempt Rate (FTA/FGA)',unit:'ratio',coverage:{Player:1946,Team:1982},numerator:[['ft_attempted',1]],denominator:[['fg_attempted',1]],scale:0.10,source:glossary},
  {sport:'NBA',key:'assistTurnoverRatio',label:'Assist / Turnover Ratio',unit:'ratio',coverage:{Player:1977,Team:1985},numerator:[['assists',1]],denominator:[['turnovers',1]],scale:1,source:glossary},
  {sport:'NBA',key:'turnoverPct',label:'Turnover % (Box Score Estimate)',unit:'fraction',coverage:{Player:1977,Team:1985},numerator:[['turnovers',1]],denominator:[['fg_attempted',1],['ft_attempted',0.44],['turnovers',1]],scale:0.05,source:reference},
  {sport:'NBA',key:'pointsPer36',label:'Points Per 36 Minutes',unit:'per36',coverage:{Player:1951},numerator:[['points',36]],denominator:[['minutes',1]],scale:5,source:reference},
  {sport:'NBA',key:'reboundsPer36',label:'Rebounds Per 36 Minutes',unit:'per36',coverage:{Player:1951},numerator:[['rebounds',36]],denominator:[['minutes',1]],scale:3,source:reference},
]
// WNBA shares the shooting/box score definitions, but normalizes minutes to 40.
const additionalNba: AdvancedStat[] = [
  ['assists','assists',2], ['steals','steals',1], ['blocks','blocks',1], ['turnovers','turnovers',1],
].map(([key,column,scale]) => ({sport:'NBA',key:key+'Per36',label:String(key)[0].toUpperCase()+String(key).slice(1)+' Per 36 Minutes',unit:'per36',coverage:{Player: key==='assists'?1951:key==='turnovers'?1977:1973},numerator:[[String(column),36]],denominator:[['minutes',1]],scale:Number(scale),source:reference}))
const wnbaStats: AdvancedStat[] = [...nbaStats,...additionalNba].map(stat => ({
  ...stat,sport:'WNBA',coverage:stat.coverage.Team===undefined?{Player:1997}:{Player:1997,Team:1997},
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
]
export const advancedStats: readonly AdvancedStat[] = [...nbaStats,...additionalNba,...wnbaStats,...nflStats]
export const advancedFor = (sport: Sport, entity: Entity) => advancedStats.filter(stat => stat.sport === sport && stat.coverage[entity] !== undefined)
export const advancedDefinition = (key: string) => advancedStats.find(stat => stat.key === key)
export const advancedDefinitions = (sport: Sport, entity: Entity) => advancedFor(sport, entity).map(({key,label,unit}) => ({key,label:unit==='fraction' ? label+' (decimal)' : label,section:'Advanced',unit}))
const termsSql = (terms: readonly Term[], alias: string) => terms.map(([column,coefficient]) => `${coefficient} * ${alias}.${column}::numeric`).join(' + ')
const ratio = (num: string, den: string) => `(${num}) / NULLIF((${den}), 0)`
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
