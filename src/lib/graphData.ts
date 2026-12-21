// Shared graph model. Chart values are never averaged and null is never zero.
import type { GameRecord, PlayerAggregate } from '../types/search'
import { GRAPH_PAGE_SIZE, GRAPH_MAX_ROWS } from '../../server/graphLimits'
export { GRAPH_PAGE_SIZE, GRAPH_MAX_ROWS }
export type GraphLoad = (signal:AbortSignal,progress:(loaded:number)=>void)=>Promise<GraphRow[]>
type GraphResponse = {total:number; records:GameRecord[]; playerTotals?:PlayerAggregate[]}
export type GraphRow = {
  label:string; identity?:string; entityId?:string; entityName:string; time?:number; timeLabel?:string
  team?:string; opponent?:string; date?:string; season?:string; result?:string; counts?:Record<string,number|undefined>; statSources?:GameRecord['statSources']; stats:Record<string,number>
}
export type GraphPoint = {x:number; y:number; row:GraphRow}
// Several players/games can have the same coordinates. Keep every underlying
// result selectable instead of letting the last drawn dot conceal the rest.
export function groupGraphPoints(points:GraphPoint[]){
  const groups=new Map<string,{key:string;x:number;y:number;points:GraphPoint[]}>()
  for(const point of points){
    const key=JSON.stringify([point.x,point.y])
    const existing=groups.get(key)
    if(existing)existing.points.push(point)
    else groups.set(key,{key,x:point.x,y:point.y,points:[point]})
  }
  return Array.from(groups.values())
}
export function toGraphRows(records:GameRecord[], groups?:PlayerAggregate[]):GraphRow[]{
  if (groups) return groups.map(r=>({label:r.playerName,identity:r.playerId,entityId:r.playerId,entityName:r.playerName,counts:{matchingGames:r.games,totalGames:r.totalGames,percentGames:r.totalGames?100*r.games/r.totalGames:undefined,matchingSeasons:r.seasons,totalSeasons:r.totalSeasons,percentSeasons:r.totalSeasons&&r.seasons!==undefined?100*r.seasons/r.totalSeasons:undefined},stats:r.stats}))
  return records.map(r=>{
    const isSeason=r.scope==='Season'
    const date = /^\d{4}-\d{2}-\d{2}$/.test(r.date)?Date.parse(r.date+'T00:00:00Z'):NaN
    const year = /^\d{4}(?:-\d{2})?$/.test(r.season)?Number(r.season.slice(0,4)):NaN
    const time = isSeason?year:(!r.scope||r.scope==='Game')?date:NaN
    return {identity:r.gameId ? JSON.stringify([r.gameId,r.entityId??r.entityName]) : r.id,label:r.entityName+' · '+(r.date||r.season),entityId:r.entityId,entityName:r.entityName,time:Number.isFinite(time)?time:undefined,timeLabel:r.date||r.season,team:r.team,opponent:r.opponent,date:r.date,season:r.season,result:r.result,statSources:r.statSources,stats:r.stats}
  })
}
export const finiteStat=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)
export function trendSeries(rows:GraphRow[],entityId:string,key:string){
  return rows.filter(r=>r.entityId===entityId&&finiteStat(r.time)).sort((a,b)=>a.time!-b.time!).map(r=>({time:r.time!,label:r.timeLabel??'',value:finiteStat(r.stats[key])?r.stats[key]:null,row:r}))
}
export function csvGraph(rows:GraphRow[],keys:string[]){
  // Excel formula injection protection applies to externally sourced labels, not numeric stats.
  const quote=(text:string)=>'"'+(/^[=+@\-\t\r]/.test(text)?"'"+text:text).replaceAll('"','""')+'"'
  return [['Entity','Period',...keys].map(quote).join(','),...rows.map(r=>[quote(r.entityName),quote(r.timeLabel??''),...keys.map(k=>finiteStat(r.stats[k])?String(r.stats[k]):'')].join(','))].join('\r\n')
}

// Request pages serially, with stable SQL ordering. Never claim completeness on
// duplicate identities, count changes, incomplete pages or cancelled searches.
export async function loadGraphRows(
  total:number, grouped:boolean,
  request:(limit:number,offset:number,signal:AbortSignal)=>Promise<GraphResponse>,
  signal:AbortSignal, progress:(loaded:number)=>void,
):Promise<GraphRow[]> {
  if(total>GRAPH_MAX_ROWS)throw new Error('Narrow the search to '+GRAPH_MAX_ROWS.toLocaleString()+' results or fewer.')
  const rows:GraphRow[]=[]
  const seen=new Set<string>()
  while(rows.length<total){
    signal.throwIfAborted()
    const size=Math.min(GRAPH_PAGE_SIZE,total-rows.length)
    const result=await request(size,rows.length,signal)
    signal.throwIfAborted()
    const page=toGraphRows(result.records,grouped?result.playerTotals??[]:undefined)
    if(result.total!==total||page.length!==size)throw new Error('Search results changed while loading. Run the search again.')
    for(const row of page){
      if(!row.identity||seen.has(row.identity))throw new Error('Search results changed while loading. Run the search again.')
      seen.add(row.identity)
      rows.push(row)
    }
    progress(rows.length)
  }
  return rows
}

export function graphDomain(values:Iterable<number>,constantPad=0){
  let lo=Infinity,hi=-Infinity
  for(const v of values){if(v<lo)lo=v;if(v>hi)hi=v}
  if(!Number.isFinite(lo)||!Number.isFinite(hi))return [0,1]
  const pad=lo===hi?Math.max(constantPad,Math.abs(lo)*.002,.01):(hi-lo)*.06
  return [lo-pad,hi+pad]
}

export const graphSortLabels:Record<string,string> = {
  date:'Date',entity:'Player / Team',team:'Team',opponent:'Opponent',season:'Season',result:'Result',
  matchingGames:'Matching Games',totalGames:'Total Games',percentGames:'% Games',
  matchingSeasons:'Matching Seasons',totalSeasons:'Total Seasons',percentSeasons:'% Seasons',
}
export function graphDetailValue(row:GraphRow,key:string):string|number|undefined {
  switch(key){
    case 'entity':return row.entityName
    case 'date':return row.date||row.timeLabel
    case 'season':return row.season
    case 'team':return row.team
    case 'opponent':return row.opponent
    case 'result':return row.result
    default:return row.counts?.[key]??row.stats[key]
  }
}
export type GraphAxis = {min:number;max:number;ticks:{value:number;label:string}[]}
const rounded=(value:number)=>Number(value.toPrecision(12))
const numericLabel=(value:number)=>value.toLocaleString(undefined,{maximumFractionDigits:10})
// Round to human-friendly steps (1, 2, 2.5, 5, 10 × powers of ten).
// Keep the padded data extent inside the domain; never snap or round the points.
export function niceGraphAxis(values:Iterable<number>,kind:'numeric'|'year'|'date'='numeric'):GraphAxis {
  const day=86400000
  const [lo,hi]=graphDomain(values,kind==='date'?day:kind==='year'?1:0)
  if(kind==='date'){
    const span=(hi-lo)/day
    let months=span>365*8?Math.ceil(span/(365*4))*12:span>365*1.5?12:span>180?3:span>60?1:0
    if(months){
      const start=new Date(lo),m=start.getUTCFullYear()*12+start.getUTCMonth()
      const index=Math.floor(m/months)*months
      const ticks:GraphAxis['ticks']=[]
      for(let i=index;ticks.length<16;i+=months){
        const value=Date.UTC(Math.floor(i/12),i%12,1)
        ticks.push({value,label:months>=12?String(new Date(value).getUTCFullYear()):new Date(value).toISOString().slice(0,7)})
        if(value>=hi)break
      }
      return {min:ticks[0].value,max:ticks[ticks.length-1].value,ticks}
    }
    const step=(span>30?14:span>12?7:span>5?2:1)*day
    const min=Math.floor(lo/step)*step,max=Math.ceil(hi/step)*step
    const ticks=Array.from({length:Math.round((max-min)/step)+1},(_,i)=>({value:min+i*step,label:new Date(min+i*step).toISOString().slice(0,10)}))
    return {min,max,ticks}
  }
  const rawStep=(hi-lo)/4
  const power=10**Math.floor(Math.log10(rawStep))
  const candidates=kind==='year'?[1,2,5,10]:[1,2,2.5,5,10]
  const step=Math.max(kind==='year'?1:0,(candidates.find(n=>n*power>=rawStep)??10)*power)
  const min=rounded(Math.floor(lo/step)*step),max=rounded(Math.ceil(hi/step)*step)
  const ticks=Array.from({length:Math.round((max-min)/step)+1},(_,i)=>{
    const value=rounded(min+i*step)
    return {value,label:kind==='year'?String(Math.round(value)):numericLabel(value)}
  })
  return {min,max,ticks}
}
