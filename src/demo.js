export function makeReader(clock=Date.now) {
  const sessions=new Map()
  return ({sid,action})=>{
    const now=clock()
    if(action==="reset") sessions.delete(sid)
    if(action==="demo" && !sessions.has(sid)) {
      if(sessions.size>=128) throw Error("Reset another demo first")
      sessions.set(sid,{start:now,resume:null})
    }
    const run=sessions.get(sid)
    if(run && action==="continue" && now-run.start>=10000 && run.resume===null) run.resume=now
    return {now,start:run?.start??null,resume:run?.resume??null}
  }
}
