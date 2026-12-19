export function srtTime(seconds){
 const ms=Math.max(0,Math.round(seconds*1000));
 const hours=Math.floor(ms/3600000),minutes=Math.floor(ms%3600000/60000),secs=Math.floor(ms%60000/1000),millis=ms%1000;
 return String(hours).padStart(2,"0")+":"+String(minutes).padStart(2,"0")+":"+String(secs).padStart(2,"0")+","+String(millis).padStart(3,"0");
}
export function buildSrt(segments,clipStart,clipEnd){
 const entries=(segments||[]).filter(x=>Number(x.end)>clipStart&&Number(x.start)<clipEnd)
  .map(x=>({start:Math.max(0,Number(x.start)-clipStart),end:Math.min(clipEnd,Number(x.end))-clipStart,text:String(x.text||"").replace(/-->/g,"→").replace(/[\\r\\n]+/g," ").trim()}))
  .filter(x=>x.text&&Number.isFinite(x.start)&&Number.isFinite(x.end)&&x.end>x.start)
  .sort((a,b)=>a.start-b.start);
 return entries.map((x,i)=>(i+1)+"\n"+srtTime(x.start)+" --> "+srtTime(x.end)+"\n"+x.text).join("\n\n")+(entries.length?"\n":"");
}
