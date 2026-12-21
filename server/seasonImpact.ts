// Source-backed full-season values must not be presented as partial splits,
// game statistics, or aggregated across seasons/models.
const definitions = [
  ['per','PER','Player Efficiency Rating (PER)'], ['ows','OWS','Offensive Win Shares'],
  ['dws','DWS','Defensive Win Shares'], ['ws','WS','Win Shares'], ['ws48','WS/48','Win Shares per 48 (NBA)'],
  ['ws40','WS/40','Win Shares per 40 (WNBA)'], ['bpm','BPM','Box Plus/Minus (BPM)'],
  ['obpm','OBPM','Offensive Box Plus/Minus'], ['dbpm','DBPM','Defensive Box Plus/Minus'],
  ['vorp','VORP','Value Over Replacement Player'], ['rapm','RAPM','RAPM (source model)'], ['orapm','O-RAPM','Offensive RAPM'], ['drapm','D-RAPM','Defensive RAPM'],
  ['lebron','LEBRON','LEBRON (BBall Index)'], ['olebron','O-LEBRON','Offensive LEBRON'], ['dlebron','D-LEBRON','Defensive LEBRON'],
  ['epm','EPM','Estimated Plus-Minus (EPM)'], ['dpm','DPM','DARKO DPM'],
  ['openrapm','OpenRAPM','OpenRAPM (prior-informed, combined stage)'],
  ['openrapmOffense','OpenRAPM-O','Offensive OpenRAPM (combined stage)'],
  ['openrapmDefense','OpenRAPM-D','Defensive OpenRAPM (combined stage)'],
] as const
const entries=definitions.map(([key,metric,label])=>({key:'impact_'+key,metric,label,section:'Season impact',column:'impact_'+key.toLowerCase(),combined:metric.startsWith('OpenRAPM')}))
export const impactAliases=Object.fromEntries(entries.map(e=>[e.key,e.column]))
type ImpactRequest={scope:string;searchType:string;groupByPlayer?:boolean;gameStage?:string;team?:string;opponent?:string;position?:string;dayOfWeek?:string;month?:string;specificDate?:string;playoffRound?:string;resultFilter?:string}
const unrestricted=(v?:string)=>!v||v==='Any'
export function seasonImpactDefinitions(sport:string,body:ImpactRequest) {
  if((sport!=='NBA'&&sport!=='WNBA')||body.scope!=='Season'||body.searchType!=='Player'||body.groupByPlayer||
      ![body.team,body.opponent,body.position,body.dayOfWeek,body.month,body.specificDate,body.playoffRound,body.resultFilter].every(unrestricted))return []
  const combined=unrestricted(body.gameStage)
  if(!combined&&body.gameStage!=='Regular Season'&&body.gameStage!=='Playoffs')return []
  return entries.filter(e=>e.combined===combined&&!(sport==='NBA'&&e.metric==='WS/40')&&!(sport==='WNBA'&&(e.metric==='WS/48'||e.combined)))
}
export function seasonImpactCte(sport:'NBA'|'WNBA',body:ImpactRequest,cte:string,conditions:readonly {statistic:string;operator:string}[]) {
  const available=seasonImpactDefinitions(sport,body)
  const active=conditions.filter(c=>c.operator!=='any'&&c.statistic in impactAliases)
  if(active.some(c=>!available.some(e=>e.key===c.statistic)))throw Error('Season impact metrics require an ungrouped full-season player search with the appropriate season stage.')
  const selected=entries.map(e=>available.includes(e)?`src.${e.column}`:`NULL::numeric AS ${e.column}`)
  // Stage is derived from an allowlisted enum, never interpolated user input.
  const stage=body.gameStage==='Regular Season'?'Regular Season':body.gameStage==='Playoffs'?'Playoffs':'Combined'
  const provenance=available.length?'src.impact_sources':"NULL::jsonb AS impact_sources"
  const joined=available.length?` LEFT JOIN LATERAL (
    SELECT ${available.map(e=>`max(value) FILTER (WHERE metric='${e.metric}') AS ${e.column}`).join(',')}, jsonb_object_agg(metric,jsonb_build_object('sourceUrl',source_url,'modelVersion',model_version)) AS impact_sources
    FROM season_player_impact m WHERE m.league='${sport}' AND m.player_id=a.row_id::bigint AND m.season=substring(a.season,1,4)::int AND m.stage='${stage}'
      AND m.games_played=a.games_played AND m.metric IN (${available.map(e=>"'"+e.metric+"'").join(',')})
  ) src ON TRUE`:''
  return `SELECT a.*, ${selected.join(',')}, ${provenance} FROM (${cte}) a${joined}`
}

export function impactSources(row:Record<string,unknown>) {
  const raw=row.impact_sources as Record<string,{sourceUrl:string;modelVersion:string}>|null
  return raw?Object.fromEntries(entries.filter(e=>raw[e.metric]).map(e=>[e.key,raw[e.metric]])):undefined
}
