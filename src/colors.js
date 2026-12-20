export function statusColor(theme,dark,status) {
  const text=theme.text
  const key={Running:"info",Completed:"success",Waiting:"warning",Failed:"error"}[status]
  if(status==="Pending") return text.muted
  if(status==="Reviewing") return theme.hue.purple[dark?400:700]
  if(!key) return text.base
  const fallback={Running:"blue",Completed:"green",Waiting:"yellow",Failed:"red"}[status]
  return text.feedback?.[key]?.base ?? theme.hue[fallback]?.[dark?400:700] ?? text.base
}
