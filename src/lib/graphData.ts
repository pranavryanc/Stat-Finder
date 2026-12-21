// Shared graph model. Chart values are never averaged and null is never zero.
import type { GameRecord, PlayerAggregate } from '../types/search'
export const GRAPH_LIMIT = 200
export type GraphRow = { label:string; entityId?:string; entityName:string; time?:number; timeLabel?:string; stats:Record<string,number> }
export function toGraphRows(records:GameRecord[], groups?:PlayerAggregate[]):GraphRow[]{
  if (groups) return groups.map(r=>({label:r.playerName,entityId:r.playerId,entityName:r.playerName,stats:r.stats}))
  return records.map(r=>{
    const isSeason=r.scope==='Season'
    const date = /^\d{4}-\d{2}-\d{2}$/.test(r.date)?Date.parse(r.date+'T00:00:00Z'):NaN
    const year = /^\d{4}(?:-\d{2})?$/.test(r.season)?Number(r.season.slice(0,4)):NaN
    const time = isSeason?year:(!r.scope||r.scope==='Game')?date:NaN
    return {label:r.entityName+' · '+(r.date||r.season),entityId:r.entityId,entityName:r.entityName,time:Number.isFinite(time)?time:undefined,timeLabel:isSeason?r.season:r.date,stats:r.stats}
  })
}
export const finiteStat=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)
export function trendSeries(rows:GraphRow[],entityId:string,key:string){
  return rows.filter(r=>r.entityId===entityId&&finiteStat(r.time)).sort((a,b)=>a.time!-b.time!).map(r=>({time:r.time!,label:r.timeLabel??'',value:finiteStat(r.stats[key])?r.stats[key]:null}))
}
export function csvGraph(rows:GraphRow[],keys:string[]){
  // Excel formula injection protection applies to externally sourced labels, not numeric stats.
  const quote=(text:string)=>'"'+(/^[=+@\-\t\r]/.test(text)?"'"+text:text).replaceAll('"','""')+'"'
  return [['Entity','Period',...keys].map(quote).join(','),...rows.map(r=>[quote(r.entityName),quote(r.timeLabel??''),...keys.map(k=>finiteStat(r.stats[k])?String(r.stats[k]):'')].join(','))].join('\r\n')
}
