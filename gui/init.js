const plugin = require("@opencode/plugin")
const ui = require("@opencode/ui")
module.exports = plugin.defineWindow((ctx) => {
  const server = ctx.GetService("Server")
  const sessions = ctx.GetService("Sessions")
  const windows = ctx.GetService("Windows")
  const changed = ctx.CreateSignal()
  let lines = ["LAB open a session"]
  let strip = true, busy=false, generation=0
  const queue=[]
  const key=s=>s ? s.serverId+"\n"+s.id : ""
  function update(next) {
    lines=next
    changed.Fire()
  }
  function draw() {
    return ui.col({gap:2},lines.map(line => ui.text(line,{mono:true,noWrap:true})))
  }
  ctx.AddSlot({id:"strip", at:"window.bottom",
    render: (view,p) => {
      const version=changed.Version()
      return strip && p.sessionId ? view.Memo("strip",p.sessionId+"-"+version,draw) : null
    }})
  ctx.AddWindow({id:"board",title:"Workflow Lab",width:650,height:260,
    resizable:true,alwaysOnTop:false,render:(view)=>view.Memo("board",String(changed.Version()),draw)})
  ctx.AddCommand({id:"toggle",title:"Workflow Lab: Toggle window",run:()=>{
    if (windows.IsOpen("board")) windows.Close("board")
    else windows.Open("board")
  }})
  ctx.AddCommand({id:"strip-toggle",title:"Workflow Lab: Toggle strip",
    run:()=>{strip=!strip;changed.Fire()}})
  sessions.RoutedChanged.Connect(()=>{
    generation++
    queue.length=0
    update(["LAB loading"])
  })
  async function tick() {
    if(busy) return
    const s=sessions.Routed()
    if(!s) {update(["LAB open a session"]);return}
    const action=queue.shift()
    if(!action && !strip && !windows.IsOpen("board")) return
    const token=generation
    busy=true
    let next
    try {
      const r=await server.RpcAsync("workflowlab","snapshot",
        action?{sid:s.id,action}:{sid:s.id},
        {server:s.serverId,directory:s.directory,timeout:3})
      const payload=r.json && (r.json.output || r.json)
      next=r.ok && payload && Array.isArray(payload.lines) ?
        payload.lines : ["LAB RPC unavailable (HTTP "+r.status+")"]
    } catch {next=["LAB RPC error"]}
    finally {busy=false}
    if(token===generation && key(sessions.Routed())===key(s)) update(next)
    if(queue.length) await tick()
  }
  for (const label of ["Start","Continue","Refresh","Reset"]) {
    const action=label.toLowerCase()
    ctx.AddCommand({id:action,title:"Workflow Lab: "+label,
      slash:{name:"lab-"+action},run:()=>{
        if (!sessions.Routed()) return
        queue.push(action)
        task.spawn(async()=>{await tick()})
      }})
  }
  task.spawn(async ()=>{
    while(true) {
      await tick()
      await task.wait(1)
    }
  })
})
