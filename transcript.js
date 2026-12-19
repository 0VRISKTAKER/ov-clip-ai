export function normalizeTranscriptChunks(rawChunks, fullText, duration) {
 const timestamp=value=>value===null||value===undefined||value===""?null:(Number.isFinite(Number(value))?Number(value):null);
 const source=Array.isArray(rawChunks)?rawChunks:[];
 const chunks=source.map((chunk,index)=>{
  const text=String(chunk?.text||"").trim();
  if(!text)return null;
  const rawStart=timestamp(chunk.timestamp?.[0]),rawEnd=timestamp(chunk.timestamp?.[1]);
  if(rawStart===null&&rawEnd===null)return null;
  const previousEnd=index>0?timestamp(source[index-1]?.timestamp?.[1]):0;
  const start=Math.max(0,rawStart??previousEnd??0);
  const nextStart=timestamp(source[index+1]?.timestamp?.[0]);
  const estimatedEnd=start+Math.max(1,text.split(/\s+/).length/2.5);
  const proposedEnd=rawEnd!==null?rawEnd:estimatedEnd;
  const end=Math.min(duration,Math.max(start+0.25,nextStart!==null&&nextStart>start?Math.min(proposedEnd,nextStart):proposedEnd));
  return {start,end,text};
 }).filter(chunk=>chunk&&chunk.end>chunk.start);
 if(!chunks.length&&String(fullText||"").trim()&&duration>0){
  const words=String(fullText).trim().split(/\s+/);
  const groups=[];
  for(let offset=0;offset<words.length;offset+=20)groups.push(words.slice(offset,offset+20).join(" "));
  const total=groups.reduce((sum,group)=>sum+group.split(/\s+/).length,0);
  let elapsed=0;
  for(const group of groups){
   const share=group.split(/\s+/).length/total;
   const start=duration*(elapsed/total);
   elapsed+=group.split(/\s+/).length;
   const end=duration*(elapsed/total);
   chunks.push({start,end,text:group});
  }
 }
 return chunks;
}
