// Shared by the native GUI and the TUI. Durations are seconds internally.
const defaults = [
  ["name","Task name",18],["elapsed","Elapsed (min)",13],["status","Status",10],
  ["step","Current step",22],["eta","ETA (min)",9]
]
function config(input, profile) {
  const base = input || {}
  const o = Object.assign({},base,base.profiles && base.profiles[profile])
  const valid = n => Number.isInteger(n) && n >= 1 && n <= 3600
  const columns = []
  const ids = Array.isArray(o.columns) ? o.columns : defaults.map(d=>d[0])
  for (const id of ids) {
    const d = defaults.find(item=>item[0]===id)
    if (!d || columns.some(c=>c.id===id)) continue
    const label = o.labels && o.labels[id]
    const width = o.widths && o.widths[id]
    columns.push({id, label:typeof label==="string" && label.trim()?label.trim():d[1],
      width:Number.isInteger(width) && width>= (id==="status"?10:5) && width<=60?width:d[2]})
  }
  if (!columns.length) return config(Object.assign({},o,{columns:null,profiles:null}),profile)
  const statusMin=o.widths && o.widths.status
  const idle=o.idle==="title"?"title":"hidden"
  return {columns,statusMin:Number.isInteger(statusMin) && statusMin>=10 && statusMin<=60?statusMin:0,idle,idleConfigured:o.idle==="title"||o.idle==="hidden",tick:valid(o.refreshSeconds)?o.refreshSeconds:60,
    sync:valid(o.syncSeconds)?o.syncSeconds:120,
    demoTick:valid(o.demoRefreshSeconds)?o.demoRefreshSeconds:valid(o.refreshSeconds)?o.refreshSeconds:1,
    panel:["strip","window","both"].includes(o.panel)?o.panel:"strip"}
}
function remaining(rows) {
  const byId = new Map(rows.map(row=>[row.id,row]))
  const memo = new Map()
  function finish(id) {
    if (memo.has(id)) return memo.get(id)
    const r=byId.get(id)
    if (!r || ["Failed","Waiting"].includes(r.status)) return null
    if (r.status==="Completed") return 0
    if (!Number.isFinite(r.eta) || r.eta<=0) return null
    memo.set(id,null)
    const deps=(r.deps||[]).map(finish)
    const value=deps.includes(null)?null:Math.max(0,...deps)+r.eta
    memo.set(id,value)
    return value
  }
  const times=rows.map(r=>finish(r.id))
  return times.includes(null)?null:Math.max(0,...times)
}
function minutes(sec) {
  if (!Number.isFinite(sec)) return "—"
  if (sec===0) return "0"
  return sec<0.6?"<0.01":(sec/60).toFixed(2)
}
const tones={
  PENDING:"Pending",RUNNING:"Running",DONE:"Completed",DONE_WITH_CONCERNS:"Reviewing",
  NEEDS_CONTEXT:"Reviewing",BLOCKED:"Failed",WAITING_USER:"Waiting"
}
function clean(s) {
  return String(s).replace(/[\x00-\x1f\x7f-\x9f]/g," ")
}
function liveBoard(workflow) {
  const finish=workflow.finish || {}
  return {
    live:true,
    title:clean(workflow.title)+(finish.expectedFinish?" | "+clean(finish.expectedFinish):""),
    total:finish.activeRemainingMin,
    rows:workflow.stages.map(s=>({
      id:s.id,name:clean(s.name),status:s.status,tone:tones[s.status],
      elapsed:s.elapsedMin,eta:s.remainsMin,step:clean(s.notes || s.workers || "—")
    }))
  }
}
function model(state,now) {
  if(state && state.workflow) return liveBoard(state.workflow)
  if (!state || state.start==null) return {title:"Workflow Progress | /progress-demo",rows:[],idle:true,hint:state && state.idle==="title"}
  const wall=Math.max(0,(now-state.start)/1000)
  const released=state.resume!=null
  const t=released?Math.min(25,10+Math.max(0,(now-state.resume)/1000)):Math.min(10,wall)
  const waiting=!released && wall>=10
  const jobs=[
    ["scope","Scope",0,5,[],"Read requirements"],
    ["analysis","Analysis",5,10,["scope"],"Check constraints"],
    ["risks","Risk assessment",5,9,["scope"],"Inspect edge cases"],
    ["verify","Verification",10,20,["analysis","risks"],"Run checks"],
    ["merge","Integration",20,25,["verify"],"Combine findings"]
  ]
  const rows=jobs.map(([id,name,a,b,deps,step])=>{
    let status=t>=b?"Completed":t<a?"Pending":"Running"
    if(waiting && id==="verify") status="Waiting"
    if(status==="Running" && id==="merge") status="Reviewing"
    return {id,name,deps,status,elapsed:status==="Pending"?null:Math.max(0,Math.min(t,b)-a),
      step:status==="Waiting"?"Awaiting approval":status==="Running"||status==="Reviewing"?step:"—",
      eta:status==="Waiting"?null:Math.max(0,b-Math.max(a,t))}
  })
  const title=waiting?"Waiting "+Math.floor(wall-10)+"s | /progress-continue":t>=25?"Completed | /progress-reset":"Running"
  const boundary=[5,9,10,20,25].find(n=>n>t)
  return {title:"Demo | "+title,rows,total:remaining(rows),next:waiting||!boundary?null:boundary-t}
}
function visible(board,options) {
  return Boolean(board.diagnostic) || board.rows.length>0 || (Boolean(board.idle) && (options.idle==="title" || (!options.idleConfigured && Boolean(board.hint))))
}
function layout(board,options,width) {
  const cols=options.columns.map(c=>Object.assign({},c))
  const status=cols.find(c=>c.id==="status")
  if(board.diagnostic) {
    const label=width>=board.title.length?board.title:"Unavailable — retrying"
    return [[{text:label.slice(0,Math.max(1,width)),status:"Waiting"}]]
  }
  if(board.live && status) {
    const longest=board.rows.reduce((n,row)=>Math.max(n,row.status.length),status.label.length)
    status.width=Math.max(options.statusMin || 0,Math.min(18,longest))
  }
  let extra=cols.reduce((n,c)=>n+c.width+1,0)-width
  for (const id of ["step","name","elapsed","eta"]) {
    const c=cols.find(x=>x.id===id)
    if(!c || extra<=0) continue
    const drop=Math.max(0,Math.min(extra,c.width-(id==="name"?9:6)))
    c.width-=drop
    extra-=drop
  }
  for(const id of ["step","elapsed","eta","name"]) {
    const i=cols.findIndex(c=>c.id===id)
    if(extra>0 && i>=0 && cols.length>1) extra-=cols.splice(i,1)[0].width+1
  }
  function cell(value,w) {
    const s=String(value)
    return (s.length>w?s.slice(0,w-1)+"…":s.padEnd(w))+" "
  }
  const lines=[[{text:board.title}]]
  if(!board.rows.length) return lines
  lines.push(cols.map(c=>({text:cell(c.width<c.label.length && ["elapsed","eta"].includes(c.id)?(c.id==="eta"?"ETA m":"Time m"):c.label,c.width)})))
  for (const r of board.rows) lines.push(cols.map(c=>({
    text:cell(["elapsed","eta"].includes(c.id)?(board.live?(r[c.id] ?? "—"):minutes(r[c.id])):r[c.id],c.width),
    status:c.id==="status"?(r.tone||r.status):null
  })))
  lines.push([{text:"Total est. remaining: "+(board.total==null?"Unknown":(board.live?board.total:minutes(board.total))+" min")}])
  return lines
}
module.exports={config,remaining,minutes,model,layout,visible}
