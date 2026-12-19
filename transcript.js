export function normalizeTranscriptChunks(rawChunks, fullText, duration) {
 const timestamp=value=>value===null||value===undefined||value===""?null:(Number.isFinite(Number(value))?Number(value):null);
 const source=Array.isArray(rawChunks)?rawChunks:[];
 const chunks=source.map((chunk,index)=>{
  const text=String(chunk?.text||"").trim();
  if(!text)return null;
  const rawStart=timestamp(chunk.timestamp?.[0]),rawEnd=timestamp(chunk.timestamp?.[1]);
  const previousEnd=index>0?timestamp(source[index-1]?.timestamp?.[1]):0;
  const start=Math.max(0,rawStart??previousEnd??0);
  const nextStart=timestamp(source[index+1]?.timestamp?.[0]);
  const estimatedEnd=start+Math.max(1,text.split(/\s+/).length/2.5);
  const proposedEnd=rawEnd!==null?rawEnd:estimatedEnd;
  const end=Math.min(duration,Math.max(start+0.25,nextStart!==null&&nextStart>start?Math.min(proposedEnd,nextStart):proposedEnd));
  return {start,end,text};
 }).filter(chunk=>chunk&&chunk.end>chunk.start);
 if(!chunks.length&&String(fullText||"").trim()&&duration>0){
  chunks.push({start:0,end:Math.min(30,duration),text:String(fullText).trim()});
 }
 return chunks;
}
