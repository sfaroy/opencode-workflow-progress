const {model} = require("./model.js")
// Clock and timer adapters keep native and terminal refresh behavior identical.
function connect(options,host) {
  let active=true,busy=false,stopDraw,stopSync
  let expectLive=false
  function notify(live) {
    if(live) expectLive=true
    request()
  }
  const queue=[]
  function request(action) {
    if(!active) return
    if(action || !queue.length) queue.push(action)
    if(!busy) host.run(drain)
  }
  async function drain() {
    if(!active || busy || !queue.length) return
    busy=true
    if(stopSync) stopSync()
    try {
      const state=await host.read(queue.shift())
      if(!active) return
      const offset=state.now-host.now()
      if(stopDraw) stopDraw()
      function paint() {
        if(!active) return
        const board=model(state,host.now()+offset)
        if(board.live) expectLive=true
        if(expectLive && !board.rows.length) throw Error("Missing live snapshot")
        host.paint(board)
        if(state.start!==null && board.total!==0) {
          const tick=options.demoTick || options.tick
          stopDraw=host.after(Math.min(tick,board.next||tick),paint)
        }
      }
      paint()
      stopSync=host.after(options.sync,()=>{stopSync=null;request()})
    } catch {
      if(!active) return
      if(stopDraw) stopDraw()
      host.paint({title:"Workflow Progress unavailable — retrying",rows:[],diagnostic:expectLive})
      stopSync=host.after(5,()=>{stopSync=null;request()})
    } finally {
      busy=false
      if(active && queue.length) host.run(drain)
    }
  }
  request()
  return {request,notify,close(){
    active=false
    queue.length=0
    if(stopDraw) stopDraw()
    if(stopSync) stopSync()
  }}
}
module.exports={connect}
