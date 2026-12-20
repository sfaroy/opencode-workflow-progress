const tasks = [["Scope",0,5],["Analyze",5,10],["Verify",10,20],["Merge",20,25]]
export function makeReader(clock = Date.now) {
  const sessions = new Map()
  return ({sid,action}) => {
    if (!sid || typeof sid !== "string") throw Error("Missing session ID")
    const now = clock()
    if (action === "reset") sessions.delete(sid)
    if (action === "start" && !sessions.has(sid)) {
      if (sessions.size >= 128) return {lines:["LAB full | reset another session"]}
      sessions.set(sid,{start:now,reads:0})
    }
    const s = sessions.get(sid)
    if (!s) return {lines:["LAB idle | /lab-start"]}
    const elapsed = Math.max(0,Math.floor((now-s.start)/1000))
    if (action === "continue" && elapsed >= 10) s.resume ??= now
    const after = s.resume == null ? null : Math.max(0,Math.floor((now-s.resume)/1000))
    const t = after == null ? Math.min(10,elapsed) : Math.min(25,10+after)
    const status = t<10 ? "Running" : after==null ? "Waiting "+(elapsed-10)+"s | Continue" :
      t<25 ? "Running" : "Done | Reset to repeat"
    const lines = ["LAB "+status+" | refresh #"+(++s.reads)+" | "+t+"/25s active",
      "Task         Status     Actual / Estimate"]
    for (const [name,a,b] of tasks) {
      const state = t>=b ? "done" : t<a || (a===10 && after==null) ? "pending" : "running"
      lines.push(name.padEnd(13)+state.padEnd(11)+Math.max(0,Math.min(t,b)-a)+"s / "+(b-a)+"s")
    }
    return {lines}
  }
}
