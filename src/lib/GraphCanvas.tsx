import { useEffect, useRef } from 'react'
import { groupGraphPoints, type GraphRow } from './graphData'

type Props = {
  groups: ReturnType<typeof groupGraphPoints>
  selected: string|null
  select: (key:string)=>void
  xmin:number; xmax:number; ymin:number; ymax:number
  xLabel:string; yLabel:string
  timeAxis:boolean; dateAxis:boolean
  series:{time:number; value:number|null; row:GraphRow}[]
}

// Canvas draws every distinct coordinate without allocating thousands of DOM nodes.
// A larger dot denotes exact overlap; every group retains all its original rows.
export function GraphCanvas({groups,selected,select,xmin,xmax,ymin,ymax,xLabel,yLabel,timeAxis,dateAxis,series}:Props){
  const ref=useRef<HTMLCanvasElement>(null)
  const sx=(v:number)=>64+(v-xmin)/(xmax-xmin)*456
  const sy=(v:number)=>232-(v-ymin)/(ymax-ymin)*192
  useEffect(()=>{
    const canvas=ref.current
    const ctx=canvas?.getContext('2d')
    if(!canvas||!ctx)return
    ctx.setTransform(2,0,0,2,0,0)
    ctx.clearRect(0,0,550,280)
    ctx.font='10px sans-serif'
    const tick=(v:number)=>Number(v.toPrecision(4)).toLocaleString()
    for(const f of [0,.25,.5,.75,1]){
      const y=232-f*192
      ctx.strokeStyle='#334155';ctx.setLineDash([3,4]);ctx.beginPath();ctx.moveTo(64,y);ctx.lineTo(520,y);ctx.stroke()
      ctx.setLineDash([]);ctx.fillStyle='#94a3b8';ctx.textAlign='right';ctx.fillText(tick(ymin+f*(ymax-ymin)),58,y+4)
      const value=xmin+f*(xmax-xmin)
      const label=timeAxis?(dateAxis?new Date(value).toISOString().slice(0,10):String(Math.round(value))):tick(value)
      ctx.textAlign='center';ctx.fillText(label,64+f*456,253)
    }
    ctx.strokeStyle='#64748b';ctx.beginPath();ctx.moveTo(64,40);ctx.lineTo(64,232);ctx.lineTo(520,232);ctx.stroke()
    if(timeAxis){
      ctx.strokeStyle='#22d3ee';ctx.lineWidth=1.5;ctx.beginPath()
      let start=true
      for(const p of series){if(p.value===null){start=true;continue}if(start)ctx.moveTo(sx(p.time),sy(p.value));else ctx.lineTo(sx(p.time),sy(p.value));start=false}
      ctx.stroke()
    }
    const draw=(p:Props['groups'][number],active:boolean)=>{
      const radius=active?7:Math.min(9,2+Math.log2(p.points.length))
      ctx.globalAlpha=active?1:.65;ctx.fillStyle=active?'#fbbf24':'#22d3ee';ctx.beginPath();ctx.arc(sx(p.x),sy(p.y),radius,0,Math.PI*2);ctx.fill()
    }
    for(const p of groups)if(p.key!==selected)draw(p,false)
    const active=groups.find(p=>p.key===selected);if(active)draw(active,true)
    ctx.globalAlpha=1;ctx.fillStyle='#cbd5e1';ctx.textAlign='left';ctx.fillText(yLabel,64,20)
    ctx.textAlign='center';ctx.fillText(xLabel,292,273)
  },[groups,selected,xmin,xmax,ymin,ymax,xLabel,yLabel,timeAxis,dateAxis,series])
  return <canvas ref={ref} width={1100} height={560}
    className="mt-1 block h-auto w-full max-w-3xl cursor-crosshair rounded focus-visible:outline focus-visible:outline-cyan-300"
    tabIndex={0} role="group" aria-label={yLabel+' versus '+xLabel+' interactive plot. Use arrow keys to select points.'}
    onClick={event=>{
      const rect=event.currentTarget.getBoundingClientRect()
      const px=event.clientX-rect.left,py=event.clientY-rect.top
      let nearest:string|null=null,best=22**2
      for(const p of groups){
        const dx=sx(p.x)*rect.width/550-px,dy=sy(p.y)*rect.height/280-py
        const distance=dx*dx+dy*dy
        if(distance<=best){nearest=p.key;best=distance}
      }
      if(nearest!==null)select(nearest)
    }}
    onKeyDown={event=>{
      const direction=['ArrowRight','ArrowDown'].includes(event.key)?1:['ArrowLeft','ArrowUp'].includes(event.key)?-1:0
      if(!direction&&event.key!=='Enter'&&event.key!==' ')return
      event.preventDefault()
      const i=groups.findIndex(p=>p.key===selected)
      const next=i<0?(direction<0?groups.length-1:0):(i+direction+groups.length)%groups.length
      if(groups[next])select(groups[next].key)
    }}
  >Interactive graph. Use arrow keys to select points.</canvas>
}
