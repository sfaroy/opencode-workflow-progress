const plugin=require("@opencode/plugin")
const ui=require("@opencode/ui")
const {config,layout,visible}=require("./model")
const {connect}=require("./controller")

module.exports=plugin.defineWindow(ctx=>{
  const server=ctx.GetService("Server")
  const sessions=ctx.GetService("Sessions")
  const windows=ctx.GetService("Windows")
  const system=ctx.GetService("System")
  const theme=ctx.GetService("Theme")
  const changed=ctx.CreateSignal()
  const settings=config(ctx.options,ctx.options.profile||"demo")
  let strip=settings.panel!=="window"
  let board={title:"Workflow Progress",rows:[]}
  let client
  function paint(value){board=value;changed.Fire()}
  function render(view,p) {
    const width=Math.floor((p.width||840)/8)
    const dark=theme.IsDark()
    return view.Memo("progress",[width,dark,changed.Version()].join("-"),()=>{
      const colors={Pending:"text-weak",Running:"status-info",Completed:"status-success",
        Waiting:"status-warning",Failed:"status-danger",Reviewing:ui.hex(dark?"#c4a7ff":"#6931ac")}
      return ui.col({gap:2},layout(board,settings,width).map(line=>
        ui.row({gap:0},line.map(c=>ui.text(c.text,{mono:true,noWrap:true,color:colors[c.status]||"text-base"})))))
    })
  }
  ctx.AddSlot({id:"strip",at:"window.bottom",render:(view,p)=>{
    changed.Version()
    return strip && visible(board,settings) && p.sessionId?render(view,p):null
  }})
  ctx.AddWindow({id:"board",title:"Workflow Progress",width:740,height:260,resizable:true,render})
  ctx.AddCommand({id:"window",title:"Workflow Progress: Toggle window",run:()=>{
    if(windows.IsOpen("board")) windows.Close("board")
    else windows.Open("board")
  }})
  ctx.AddCommand({id:"strip",title:"Workflow Progress: Toggle strip",run:()=>{
    strip=!strip
    changed.Fire()
  }})
  function route() {
    if(client) client.close()
    client=null
    const s=sessions.Routed()
    paint({title:s?"Workflow Progress":"Open a session",rows:[]})
    if(!s) return
    client=connect(settings,{
      now:()=>system.Now(),paint,run:f=>task.spawn(f),
      after:(seconds,f)=>{
        const handle=task.delay(Math.max(.02,seconds),f)
        return ()=>task.cancel(handle)
      },
      read:async action=>{
        const r=await server.RpcAsync("workflow-progress","snapshot",
          action?{sid:s.id,action}:{sid:s.id},{server:s.serverId,directory:s.directory,timeout:3})
        const data=r.json && (r.json.output||r.json)
        if(!r.ok || !data || typeof data.now!=="number") throw Error("Snapshot unavailable")
        return data
      }
    })
  }
  sessions.RoutedChanged.Connect(route)
  server.OnEvent("rpc.workflow-progress.changed").Connect(event=>{
    const s=sessions.Routed()
    if(client && s && event.data && event.data.sid===s.id) client.notify(event.data.live)
  })
  server.Connected.Connect(connected=>{if(connected && client)client.request()})
  for(const label of ["Demo","Continue","Refresh","Reset"]) {
    const action=label.toLowerCase()
    ctx.AddCommand({id:action,title:"Workflow Progress: "+label,slash:{name:"progress-"+action},
      run:()=>{if(client)client.request(action)}})
  }
  route()
  if(settings.panel!=="strip") windows.Open("board")
})
