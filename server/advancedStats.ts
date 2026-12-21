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
  // Static expressions built exclusively from registry terms; never user input.
  expression?: (alias:string)=>{numerator:string;denominator:string}
}
const glossary = 'https://www.nba.com/stats/help/glossary'
const reference = 'https://www.basketball-reference.com/about/glossary.html'
// Simple team possession estimate, averaged across the two opponents. This is
// not play-by-play possession counting or any provider's proprietary rating.
const possessionTerms: readonly Term[] = [['fg_attempted',.5],['ft_attempted',.22],['offensive_rebounds',-.5],['turnovers',.5],['opp.fg_attempted',.5],['opp.ft_attempted',.22],['opp.offensive_rebounds',-.5],['opp.turnovers',.5]]
const pieTerms: readonly Term[] = [['points',1],['fg_made',1],['ft_made',1],['fg_attempted',-1],['ft_attempted',-1],['defensive_rebounds',1],['offensive_rebounds',.5],['assists',1],['steals',1],['blocks',.5],['personal_fouls',-1],['turnovers',-1]]
const qualified = (terms:readonly Term[], alias:string):Term[] => terms.map(([k,c])=>[alias+'.'+k,c])
const usageTerms:readonly Term[]=[['fg_attempted',1],['ft_attempted',.44],['turnovers',1]]
const contextualPlayer = (key:string,label:string,numerator:readonly Term[],denominator:readonly Term[],scale=.08, adjustMinutes=false):AdvancedStat=>({
  sport:'NBA',key,label,unit:'fraction',coverage:{Player:1985},numerator,denominator,scale,source:reference,
  ...(adjustMinutes?{expression:(a:string)=>({numerator:termsSql(numerator,a),denominator:`(${termsSql(denominator,a)}) * ${a}.minutes::numeric / NULLIF(ctx.game_minutes,0)`})}:{})
})
const basketballContext:AdvancedStat[] = [
  // Four Factors: eFG and TOV already present; FT makes/attempted FG is distinct from FTA/FGA.
  ...([
    ['offensiveReboundPct','Offensive Rebound %',[['offensive_rebounds',1]],[['offensive_rebounds',1],['opp.defensive_rebounds',1]]],
    ['defensiveReboundPct','Defensive Rebound %',[['defensive_rebounds',1]],[['defensive_rebounds',1],['opp.offensive_rebounds',1]]],
    ['totalReboundPct','Total Rebound %',[['rebounds',1]],[['rebounds',1],['opp.rebounds',1]]],
    ['freeThrowsPerFgAttempt','Free Throws Made / FG Attempts (Four Factors)',[['ft_made',1]],[['fg_attempted',1]]],
    ['opponentEffectiveFieldGoalPct','Opponent Effective FG %',[['opp.fg_made',1],['opp.three_made',.5]],[['opp.fg_attempted',1]]],
    ['opponentTurnoverPct','Opponent Turnover % (Box Score)',[['opp.turnovers',1]],[['opp.fg_attempted',1],['opp.ft_attempted',.44],['opp.turnovers',1]]],
    ['opponentFreeThrowsPerFgAttempt','Opponent FTM / FGA (Four Factors)',[['opp.ft_made',1]],[['opp.fg_attempted',1]]],
    ['opponentOffensiveReboundPct','Opponent Offensive Rebound %',[['opp.offensive_rebounds',1]],[['opp.offensive_rebounds',1],['defensive_rebounds',1]]],
  ] as [string,string,Term[],Term[]][]).map(([key,label,numerator,denominator]):AdvancedStat=>({sport:'NBA',key,label,unit:'fraction',coverage:{Team:1985},numerator,denominator,scale:.08,source:'https://www.basketball-reference.com/about/factors.html'})),
  {...contextualPlayer('playerImpactEstimate','Player Impact Estimate (PIE)',pieTerms,[...qualified(pieTerms,'ctx_team'),...qualified(pieTerms,'opp')]),source:glossary},
  contextualPlayer('usagePct','Usage % (Box Score Estimate)',usageTerms,qualified(usageTerms,'ctx_team'),.05,true),
  contextualPlayer('playerOffensiveReboundPct','Offensive Rebound % (Estimated)',[['offensive_rebounds',1]],[['ctx_team.offensive_rebounds',1],['opp.defensive_rebounds',1]],.05,true),
  contextualPlayer('playerDefensiveReboundPct','Defensive Rebound % (Estimated)',[['defensive_rebounds',1]],[['ctx_team.defensive_rebounds',1],['opp.offensive_rebounds',1]],.05,true),
  contextualPlayer('playerTotalReboundPct','Total Rebound % (Estimated)',[['rebounds',1]],[['ctx_team.rebounds',1],['opp.rebounds',1]],.05,true),
  contextualPlayer('stealPct','Steal % (Estimated)',[['steals',1]],qualified([['fg_attempted',1],['ft_attempted',.44],['offensive_rebounds',-1],['turnovers',1]],'opp'),.02,true),
  contextualPlayer('blockPct','Block % (Estimated)',[['blocks',1]],[['opp.fg_attempted',1],['opp.three_attempted',-1]],.03,true),
  {...contextualPlayer('assistPct','Assist % (Estimated)',[['assists',1]],[['ctx_team.fg_made',1]]),expression:(a)=>({numerator:`${a}.assists::numeric`,denominator:`ctx_team.fg_made::numeric * ${a}.minutes::numeric / NULLIF(ctx.game_minutes,0) - ${a}.fg_made::numeric`})},
  ...(['points','rebounds','assists','steals','blocks','turnovers'] as const).map(key=>({
    ...contextualPlayer(key+'Per100Poss',key[0].toUpperCase()+key.slice(1)+' per 100 Possessions (Estimated)',[[key,100]],qualified(usageTerms,'ctx_team'),5,true),
    unit:'ratio' as const,
    expression:(a:string)=>({numerator:`100 * ${a}.${key}::numeric`,denominator:`(${termsSql([['ctx_team.fg_attempted',.5],['ctx_team.ft_attempted',.22],['ctx_team.offensive_rebounds',-.5],['ctx_team.turnovers',.5],['opp.fg_attempted',.5],['opp.ft_attempted',.22],['opp.offensive_rebounds',-.5],['opp.turnovers',.5]],a)}) * ${a}.minutes::numeric / NULLIF(ctx.game_minutes,0)`})
  })),
  {sport:'NBA',key:'estimatedPace',label:'Pace (Estimated possessions per regulation game)',unit:'ratio',coverage:{Team:1985},numerator:possessionTerms,denominator:[],scale:5,source:reference,
    expression:(a)=>({numerator:termsSql(possessionTerms,a),denominator:'ctx.game_minutes / '+48})},
]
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
const wnbaStats: AdvancedStat[] = [...nbaStats,...additionalNba,...basketballContext].map(stat => ({
  ...stat,...(stat.key==='estimatedPace'?{expression:(a:string)=>({numerator:termsSql(possessionTerms,a),denominator:'ctx.game_minutes / 40'})}:{}),sport:'WNBA',coverage:{...(stat.coverage.Player===undefined?{}:{Player:1997}),...(stat.coverage.Team===undefined?{}:{Team:1997})},
  ...(stat.unit==='per36'?{key:stat.key.replace('36','40'),label:stat.label.replace('36','40'),unit:'per40' as const,numerator:stat.numerator.map(([column])=>[column,40] as const)}:{})
}))
const nflSource = 'https://www.pro-football-reference.com/about/glossary.htm'
const nflStat = (key:string,label:string,unit:AdvancedStat['unit'],numerator:readonly Term[],denominator:readonly Term[],team=false,scale=1,start=1999,source=nflSource):AdvancedStat => ({
  sport:'NFL',key,label,unit,numerator,denominator,scale,coverage:team?{Team:start}:{Player:start},source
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
  ...[false,true].map(team=>nflStat('passingCompletionRate','Completion % (decimal rate)','fraction',[['completions',1]],[['passing_attempts',1]],team,.05)),
  nflStat('netPassingYardsPerAttempt','Net Yards per Attempt (NY/A)','ratio',[['passing_yards',1],['sack_yards_lost',-1]],[['passing_attempts',1],['sacks_taken',1]],false,2,2001),
  nflStat('adjustedNetYardsPerAttempt','Adjusted Net Yards per Attempt (ANY/A)','ratio',[['passing_yards',1],['passing_touchdowns',20],['passing_interceptions',-45],['sack_yards_lost',-1]],[['passing_attempts',1],['sacks_taken',1]],false,2,2001),
  nflStat('passingEpaPerDropback','Passing EPA per Attempt + Sack (nflverse)','ratio',[['passing_epa',1]],[['passing_attempts',1],['sacks_taken',1]],false,.2,2001,'https://nflreadr.nflverse.com/articles/dictionary_player_stats.html'),
  nflStat('rushingEpaPerAttempt','Rushing EPA per Carry (nflverse)','ratio',[['rushing_epa',1]],[['rushing_attempts',1]],false,.2,2001,'https://nflreadr.nflverse.com/articles/dictionary_player_stats.html'),
  nflStat('receivingEpaPerTarget','Receiving EPA per Target (nflverse)','ratio',[['receiving_epa',1]],[['targets',1]],false,.2,2001,'https://nflreadr.nflverse.com/articles/dictionary_player_stats.html'),
  nflStat('passingAirYardsPerAttempt','Passing Air Yards per Attempt (aDOT)','ratio',[['passing_air_yards',1]],[['passing_attempts',1]],false,2,2001,'https://nflreadr.nflverse.com/articles/dictionary_player_stats.html'),
  nflStat('receivingAirYardsPerTarget','Receiving Air Yards per Target (aDOT)','ratio',[['receiving_air_yards',1]],[['targets',1]],false,2,2001,'https://nflreadr.nflverse.com/articles/dictionary_player_stats.html'),
  nflStat('yardsAfterCatchPerReception','Yards After Catch per Reception (YAC/R)','ratio',[['receiving_yards_after_catch',1]],[['receptions',1]],false,2,2001,'https://nflreadr.nflverse.com/articles/dictionary_player_stats.html'),
  nflStat('passingFirstDownPct','Passing First Down % (per attempt)','fraction',[['passing_first_downs',1]],[['passing_attempts',1]],false,.1,2001,'https://nflreadr.nflverse.com/articles/dictionary_player_stats.html'),
  nflStat('rushingFirstDownPct','Rushing First Down % (per carry)','fraction',[['rushing_first_downs',1]],[['rushing_attempts',1]],false,.1,2001,'https://nflreadr.nflverse.com/articles/dictionary_player_stats.html'),
  nflStat('receivingFirstDownPct','Receiving First Down % (per target)','fraction',[['receiving_first_downs',1]],[['targets',1]],false,.1,2001,'https://nflreadr.nflverse.com/articles/dictionary_player_stats.html'),
  nflStat('rushingAttemptShare','Share of Team Rush Attempts','fraction',[['rushing_attempts',1]],[['ctx_team.rushing_attempts',1]],false,.1),
  nflStat('receivingYardsShare','Share of Team Gross Passing Yards','fraction',[['receiving_yards',1]],[['ctx_team.passing_yards',1]],false,.1),
  nflStat('teamTurnoversPer100Attempts','Turnovers per 100 Pass/Rush Attempts','ratio',[['turnovers',100]],[['passing_attempts',1],['rushing_attempts',1]],true,2),
  nflStat('teamFirstDownsPer100Attempts','First Downs per 100 Pass/Rush Attempts','ratio',[['first_downs',100]],[['passing_attempts',1],['rushing_attempts',1]],true,5),
  nflStat('teamPassAttemptShare','Pass Attempt Share (excludes sacks)','fraction',[['passing_attempts',1]],[['passing_attempts',1],['rushing_attempts',1]],true,.1),

]
export const advancedStats: readonly AdvancedStat[] = [...nbaStats,...additionalNba,...basketballContext,...wnbaStats,...nflStats]
export const advancedFor = (sport: Sport, entity: Entity) => advancedStats.filter(stat => stat.sport === sport && stat.coverage[entity] !== undefined)
export const advancedDefinition = (key: string) => advancedStats.find(stat => stat.key === key)
export const advancedDefinitions = (sport: Sport, entity: Entity) => advancedFor(sport, entity).map(({key,label,unit}) => ({key,label:unit==='fraction' ? label+' (decimal)' : label,section:'Advanced',unit}))
const termsSql = (terms: readonly Term[], alias: string) => terms.length ? terms.map(([column,coefficient]) => `${coefficient} * ${column.includes('.')?column:alias+'.'+column}::numeric`).join(' + ') : '1::numeric'
const ratio = (num: string, den: string) => `(${num}) / NULLIF(GREATEST((${den}), 0), 0)`
const yearSql = 'substring(g.season,1,4)::int'

function parts(stat: AdvancedStat, entity: Entity, alias: string) {
  const {numerator,denominator}=stat.expression?.(alias)??{numerator:termsSql(stat.numerator,alias),denominator:termsSql(stat.denominator,alias)}
  const eligible = `${stat.sport==='NFL'?'g.season':yearSql} >= ${stat.coverage[entity]}`
  const complete = `(${numerator}) IS NOT NULL AND (${denominator}) IS NOT NULL AND (${denominator}) >= 0`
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

// Search and audit use the same context aliases. LEFT joins preserve imported rows.
export function basketballContextJoins(sport:'NBA'|'WNBA',entity:Entity,alias:string) {
  const table=sport.toLowerCase(),reg=sport==='NBA'?48:40
  const own=entity==='Player'?` LEFT JOIN ${table}_team_games ctx_team ON ctx_team.game_id=${alias}.game_id AND ctx_team.team_id=${alias}.team_id LEFT JOIN ${table}_team_games opp ON opp.game_id=${alias}.game_id AND opp.team_id=${alias}.opponent_id`:''
  // Require complete minutes and a regulation/overtime-consistent total on BOTH teams.
  // Rounding tolerance accommodates legacy minute precision; never assume 48/40 on missing games.
  return own+` LEFT JOIN LATERAL (
    SELECT CASE WHEN count(*)=2 AND count(duration)=2 AND min(duration)=max(duration)
      THEN min(duration) END AS game_minutes
    FROM (
      SELECT CASE WHEN count(minutes)=count(*) AND count(*)>=5 AND
       abs(sum(minutes)-5*(${reg}+5*round((sum(minutes)/5-${reg})/5)))<=1
       AND sum(minutes)>=5*${reg}-1
       THEN ${reg}+5*round((sum(minutes)/5-${reg})/5) END AS duration
      FROM ${table}_player_games m WHERE m.game_id=${alias}.game_id AND m.played IS TRUE
       AND m.team_id IN (${alias}.team_id,${alias}.opponent_id)
      GROUP BY m.team_id
    ) durations
  ) ctx ON TRUE`
}
export function nflContextJoins(entity:Entity,alias:string) {
  return entity==='Player'?` LEFT JOIN nfl_team_games ctx_team ON ctx_team.game_id=${alias}.game_id AND ctx_team.team=${alias}.team`:''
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
    const context=sport!=='NFL'?basketballContextJoins(sport,entity,'s'):nflContextJoins(entity,'s')
    const played=entity==='Player'&&sport!=='NFL'?' WHERE s.played IS TRUE':''
    lines.push(`SELECT '${sport}' AS league, '${entity}' AS entity, g.season,g.season_type,count(*) AS rows,\n  ${columns.join(',\n  ')}\nFROM ${league}_${kind}_games s JOIN ${league}_games g ON g.game_id=s.game_id${opponent}${context}${played}\nGROUP BY g.season,g.season_type ORDER BY g.season,g.season_type;`)
  }
  return lines.join('\n\n')+'\n\nROLLBACK;\n'
}
