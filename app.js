import { normalizeTranscriptChunks } from "./transcript.js";
import { buildSrt } from "./captions.js";
import { getExportFormat } from "./formats.js";
const $ = id => document.getElementById(id);
const ui = {file:$("videoInput"),name:$("fileName"),preview:$("videoPreview"),previewWrap:$("videoPreviewWrap"),create:$("createClips"),progress:$("progressArea"),bar:$("progressBar"),pct:$("progressPercent"),title:$("progressText"),detail:$("progressDetail"),error:$("errorBox"),status:$("engineStatusText"),results:$("clipResults"),empty:$("emptyState"),count:$("clipCount")};
const state={file:null,url:null,duration:0,ffmpeg:null,asr:null,clips:[],transcript:[],busy:false,inputName:"source.mp4",apiToken:null,cloudJobId:null,remoteObjectKey:null,remoteName:null};
const API_BASE="https://ov-clip-ai-api.oovarious.workers.dev";
async function getApiToken(force=false){
 if(!force&&state.apiToken)return state.apiToken;
 if(force){state.apiToken=null;localStorage.removeItem("ov-clip-ai-guest-session")}
 let token=localStorage.getItem("ov-clip-ai-guest-session")||"";
 if(token&&!force){state.apiToken=token;return token}
 const response=await fetch(API_BASE+"/api/session",{method:"POST",headers:{"Content-Type":"application/json"}});
 let data;try{data=await response.json()}catch{throw Error("Could not start a secure guest session.")}
 if(!response.ok||!data.sessionToken)throw Error(data.error||"Guest access is temporarily unavailable.");
 state.apiToken=data.sessionToken;localStorage.setItem("ov-clip-ai-guest-session",data.sessionToken);return data.sessionToken;
}
async function apiFetch(path,options={},retried=false){
 const token=await getApiToken();
 const response=await fetch(API_BASE+path,{...options,headers:{...(options.headers||{}),Authorization:"Bearer "+token}});
 if(response.status===401&&!retried){await getApiToken(true);return apiFetch(path,options,true)}
 return response;
}
async function api(path,options={}){
 const response=await apiFetch(path,options);let data;
 try{data=await response.json()}catch{throw Error("The cloud API returned an unreadable response (HTTP "+response.status+").")}
 if(!response.ok)throw Error(data.error||("Cloud API error "+response.status));return data;
}
$("videoUrl").addEventListener("input",()=>{state.remoteObjectKey=null;state.remoteName=null;});
const fmt=n=>{n=Math.max(0,Math.floor(n||0));return Math.floor(n/60)+":"+String(n%60).padStart(2,"0")};
function progress(p,t,d){ui.progress.classList.remove("hidden");ui.bar.style.width=p+"%";ui.pct.textContent=Math.round(p)+"%";ui.title.textContent=t;ui.detail.textContent=d}
function error(s){ui.error.textContent=s;ui.error.classList.remove("hidden")}
function clearError(){ui.error.classList.add("hidden");ui.error.textContent=""}
function busy(v){state.busy=v;ui.create.disabled=v;ui.create.textContent=v?"Working…":"✦ Find my best clips"}
function clearSourceSelection(){
 if(state.url)URL.revokeObjectURL(state.url);
 state.url=null;state.file=null;state.duration=0;state.clips=[];state.transcript=[];state.remoteObjectKey=null;state.remoteName=null;
 ui.preview.onerror=null;ui.preview.onloadedmetadata=null;ui.preview.removeAttribute("src");ui.preview.load();ui.previewWrap.classList.add("hidden");
 ui.results.replaceChildren();ui.empty.classList.remove("hidden");ui.count.textContent="0 clips";
 ui.name.textContent="No video selected";ui.file.value="";
}
$("uploadTab").onclick=()=>{ clearSourceSelection();$("videoUrl").value="";$("uploadArea").classList.remove("hidden");$("linkArea").classList.add("hidden");$("uploadTab").classList.add("active");$("linkTab").classList.remove("active")};
$("linkTab").onclick=()=>{ clearSourceSelection();$("uploadArea").classList.add("hidden");$("linkArea").classList.remove("hidden");$("linkTab").classList.add("active");$("uploadTab").classList.remove("active")};
for(const id of ["focalX","focalY"]){$(id).addEventListener("input",()=>{$(id+"Value").textContent=$(id).value+"%"})}
$("aspectRatio").addEventListener("change",()=>{$("focalControls").classList.toggle("hidden",$("aspectRatio").value==="16:9");document.querySelectorAll("#clipResults .clip-actions .primary-button").forEach(button=>{button.textContent="Export "+getExportFormat($("aspectRatio").value).label+" MP4"})});
function waitForPreviewMetadata(timeout=30000){
 if(ui.preview.readyState>=1&&Number.isFinite(ui.preview.duration)&&ui.preview.duration>0){state.duration=ui.preview.duration;return Promise.resolve(true)}
 return new Promise((resolve,reject)=>{
  let timer;
  const cleanup=()=>{clearTimeout(timer);ui.preview.removeEventListener("loadedmetadata",loaded);ui.preview.removeEventListener("error",failed)};
  const loaded=()=>{state.duration=ui.preview.duration;cleanup();resolve(Number.isFinite(state.duration)&&state.duration>0)};
  const failed=()=>{cleanup();reject(Error("Safari could not read the video's duration."))};
  ui.preview.addEventListener("loadedmetadata",loaded,{once:true});
  ui.preview.addEventListener("error",failed,{once:true});
  timer=setTimeout(()=>{cleanup();reject(Error("Timed out waiting for Safari to read the video. Try a smaller MP4 or MOV."))},timeout);
  if(ui.preview.readyState>=1)loaded();
 });
}
function setSourceFile(f){
 if(!f)return false;clearError();
 if(!f.type.startsWith("video/")){error("That link did not return a video file. Use a direct MP4 or MOV file URL.");return false}
 if(f.size>150*1024*1024*1024){error("This video exceeds the 150 GiB upload limit.");return false}
 if(state.url)URL.revokeObjectURL(state.url);
 state.file=f;state.url=URL.createObjectURL(f);state.clips=[];state.duration=0;ui.results.replaceChildren();ui.empty.classList.remove("hidden");ui.count.textContent="0 clips";
 ui.preview.src=state.url;ui.previewWrap.classList.remove("hidden");
 ui.name.textContent=f.name+" · "+(f.size/1048576).toFixed(1)+" MB · reading duration…";
 ui.preview.onloadedmetadata=()=>{state.duration=ui.preview.duration;ui.name.textContent=f.name+" · "+fmt(state.duration)+" · "+(f.size/1048576).toFixed(1)+" MB"};
 ui.preview.onerror=()=>error("Safari cannot decode this video. Try an H.264/AAC MP4 or MOV.");
 return true;
}
ui.file.addEventListener("change",()=>setSourceFile(ui.file.files?.[0]));
async function loadVideoLink(){
 const raw=$("videoUrl").value.trim();if(!raw){error("Paste a video URL first.");return false}
 try{new URL(raw)}catch{error("Enter a valid video URL.");return false}
 clearError();progress(3,"Importing video link…","OV CLIP AI is retrieving the media on the server, not through Safari.");
 try{
  const imported=await api("/api/imports/direct",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:raw})});
  state.remoteObjectKey=imported.objectKey;state.remoteName=raw;
  state.file=null;state.duration=0;state.clips=[];state.transcript=[];
  ui.name.textContent="Server import ready · "+(imported.sourceHost||"video source");
  ui.previewWrap.classList.add("hidden");ui.results.replaceChildren();ui.empty.classList.remove("hidden");ui.count.textContent="0 clips";
  progress(8,"Link imported","The source is stored securely. Cloud processing will inspect its duration and generate clips.");
  return true;
 }catch(e){
  const host=new URL(raw).hostname.toLowerCase();
  const platform=/(^|\.)((youtube\.com)|(youtu\.be)|(twitch\.tv)|(kick\.com)|(tiktok\.com)|(instagram\.com))$/i.test(host);
  error(platform
   ?"This platform link needs an official creator-authorized connection. OV CLIP AI does not yet have that provider connected; it will not bypass platform access controls. For now, use an authorized direct MP4/MOV file link or upload the video."
   :"Link import failed: "+(e.message||e)+". This source must be a public HTTPS video file on a server-enabled host.");
  return false;
 }
}
async function getFFmpeg(){
 if(state.ffmpeg)return state.ffmpeg;
 ui.status.textContent="Loading the single-thread video engine…";
 const [{FFmpeg},{toBlobURL}]=await Promise.all([import("https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.10/dist/esm/index.js"),import("https://cdn.jsdelivr.net/npm/@ffmpeg/util@0.12.2/dist/esm/index.js")]);
 const ff=new FFmpeg();ff.on("progress",e=>{if(Number.isFinite(e.progress))progress(30+Math.max(0,Math.min(1,e.progress))*45,"Processing video…","Rendering locally. Keep Safari open.")});
 const base="https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd";
 await ff.load({coreURL:await toBlobURL(base+"/ffmpeg-core.js","text/javascript"),wasmURL:await toBlobURL(base+"/ffmpeg-core.wasm","application/wasm")});
 state.ffmpeg=ff;return ff;
}
async function getASR(){
 if(state.asr)return state.asr;
 ui.status.textContent="Loading Whisper Tiny English. First download may take several minutes…";
 const {pipeline,env}=await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.2");
 env.allowLocalModels=false;env.useBrowserCache=true;
 state.asr=await pipeline("automatic-speech-recognition","onnx-community/whisper-tiny.en",{dtype:"q8",device:"wasm",progress_callback:p=>{if(p.status==="progress"&&p.total)ui.status.textContent="Downloading speech model: "+Math.round(p.loaded/p.total*100)+"%"}});
 return state.asr;
}
function wavSamples(buffer){
 const v=new DataView(buffer);if(v.getUint32(0,false)!==0x52494646||v.getUint32(8,false)!==0x57415645)throw Error("Audio extraction returned an invalid WAV.");
 let p=12,channels=1,rate=0,bits=16,format=1,start=-1,size=0;
 while(p+8<=v.byteLength){const id=v.getUint32(p,false),len=v.getUint32(p+4,true);if(id===0x666d7420){format=v.getUint16(p+8,true);channels=v.getUint16(p+10,true);rate=v.getUint32(p+12,true);bits=v.getUint16(p+22,true)}if(id===0x64617461){start=p+8;size=len;break}p+=8+len+(len&1)}
 if(start<0||format!==1||bits!==16||rate!==16000)throw Error("Could not convert source audio to 16 kHz PCM.");
 const out=new Float32Array(Math.floor(size/2/channels));let k=0;
 for(let i=0;i<size/2;i+=channels){let sum=0;for(let c=0;c<channels;c++)sum+=v.getInt16(start+(i+c)*2,true)/32768;out[k++]=sum/channels}
 return out;
}
async function analyze(file){
 const ff=await getFFmpeg();progress(10,"Extracting audio…","Preparing mono 16 kHz audio on this device.");
 const ext=(file.name.split(".").pop()||"mp4").toLowerCase().replace(/[^a-z0-9]/g,"").slice(0,5)||"mp4",input="source."+ext;if(state.inputName&&state.inputName!==input)await ff.deleteFile(state.inputName).catch(()=>{});
 await ff.deleteFile(input).catch(()=>{});state.inputName=input;
 await ff.writeFile(input,new Uint8Array(await file.arrayBuffer()));
 await ff.exec(["-i",input,"-vn","-ac","1","-ar","16000","-c:a","pcm_s16le","audio.wav"]);
 const wav=await ff.readFile("audio.wav"),samples=wavSamples(wav.buffer.slice(wav.byteOffset,wav.byteOffset+wav.byteLength));
 progress(38,"Transcribing speech…","Whisper is running locally. Keep this app in the foreground.");
 const model=await getASR(),transcript=await model(samples,{sampling_rate:16000,chunk_length_s:30,stride_length_s:5,return_timestamps:"chunk"});
 await ff.deleteFile("audio.wav");
 const chunks=normalizeTranscriptChunks(transcript.chunks,transcript.text,state.duration);
 return chunks;
}
const patterns={funny:/\b(lol|laugh|funny|joke|hilarious|crazy|wild|bro|bruh)\b/i,story:/\b(then|because|when i|one time|story|happened|first time|after that|finally)\b/i,hype:/\b(oh my|no way|let's go|lets go|wow|seriously|insane|unbelievable|wait)\b/i,educational:/\b(here's how|here is how|the key|important|for example|step|tip|learn|remember)\b/i};
function rank(chunks,maxLen,style,wanted){
 const candidates=[];
 for(let i=0;i<chunks.length;i++){
  let start=chunks[i].start,end=chunks[i].end,text=chunks[i].text,j=i;
  while(j+1<chunks.length&&chunks[j+1].end-start<=maxLen){j++;end=chunks[j].end;text+=" "+chunks[j].text}
  const words=text.split(/\s+/).filter(Boolean),t=text.toLowerCase();if(end-start<5||words.length<6)continue;
  let score=35;if(words.length>=18&&words.length<=115)score+=15;if(/[!?]/.test(text))score+=8;if(/\b(you|your|i|we)\b/i.test(t))score+=5;if(/\b(but|however|so|because|until|finally)\b/i.test(t))score+=8;
  if(style==="all")score+=Math.min(18,Object.values(patterns).filter(r=>r.test(t)).length*6);else if(patterns[style]?.test(t))score+=22;
  if(words.length>145)score-=12;score=Math.max(10,Math.min(98,score));
  const clipStart=Math.max(0,start-1);
  const clipEnd=Math.min(state.duration,end+1,clipStart+maxLen);
  if(clipEnd-clipStart<5)continue;
  candidates.push({start:clipStart,end:clipEnd,text,score,approved:false});
 }
 candidates.sort((a,b)=>b.score-a.score);const chosen=[];
 for(const c of candidates){if(chosen.every(x=>Math.abs(x.start-c.start)>Math.min(18,maxLen*.45)))chosen.push(c);if(chosen.length>=wanted)break}
 return chosen.sort((a,b)=>a.start-b.start);
}
function downloadCaptions(clip,index){
 const content=buildSrt(state.transcript,clip.start,clip.end);
 if(!content){error("No timed captions are available for this clip.");return}
 const url=URL.createObjectURL(new Blob([content],{type:"application/x-subrip;charset=utf-8"})),a=document.createElement("a");a.href=url;a.download="ov-clip-"+(index+1)+"-captions.srt";a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function render(){
 ui.results.replaceChildren();ui.empty.classList.toggle("hidden",!!state.clips.length);ui.count.textContent=state.clips.length+" clips";
 state.clips.forEach((c,i)=>{
  const card=document.createElement("article");card.className="clip-card";
  const h=document.createElement("h3");h.textContent="Clip "+(i+1)+" · "+c.score+"/100";
  const time=document.createElement("p");time.textContent=fmt(c.start)+" – "+fmt(c.end)+" · "+fmt(c.end-c.start);
  const transcript=document.createElement("p");transcript.className="transcript";transcript.textContent=c.text;
  const actions=document.createElement("div");actions.className="clip-actions";
  const trim=document.createElement("div");trim.className="clip-trim";
  const startLabel=document.createElement("label");startLabel.textContent="Start (sec)";
  const startInput=document.createElement("input");startInput.type="number";startInput.min="0";startInput.max=String(state.duration);startInput.step="0.1";startInput.inputMode="decimal";startInput.value=c.start.toFixed(1);startLabel.append(startInput);
  const endLabel=document.createElement("label");endLabel.textContent="End (sec)";
  const endInput=document.createElement("input");endInput.type="number";endInput.min="0";endInput.max=String(state.duration);endInput.step="0.1";endInput.inputMode="decimal";endInput.value=c.end.toFixed(1);endLabel.append(endInput);
  const applyTrim=()=>{const a=Number(startInput.value),b=Number(endInput.value);if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b>state.duration||b-a<3){error("Clip trim must stay inside the source and be at least 3 seconds.");startInput.value=c.start.toFixed(1);endInput.value=c.end.toFixed(1);return}c.start=a;c.end=b;time.textContent=fmt(c.start)+" – "+fmt(c.end)+" · "+fmt(c.end-c.start);clearError()};
  startInput.onchange=applyTrim;endInput.onchange=applyTrim;trim.append(startLabel,endLabel);
  const preview=document.createElement("button");preview.className="secondary-button";preview.textContent="Preview";preview.onclick=()=>{ui.preview.currentTime=c.start;ui.preview.play().catch(()=>{});ui.preview.scrollIntoView({behavior:"smooth",block:"center"})};
  const approve=document.createElement("button");approve.className="secondary-button";approve.textContent=c.approved?"Approved ✓":"Approve";approve.onclick=()=>{c.approved=!c.approved;approve.textContent=c.approved?"Approved ✓":"Approve";approve.classList.toggle("approved",c.approved);exp.disabled=!c.approved};
  const captions=document.createElement("button");captions.className="secondary-button";captions.textContent="Download captions (.SRT)";captions.onclick=()=>downloadCaptions(c,i);
  const exp=document.createElement("button");exp.className="primary-button";exp.textContent="Export "+getExportFormat($("aspectRatio").value).label+" MP4";exp.disabled=!c.approved;exp.onclick=()=>exportClip(c,exp);
  actions.append(preview,approve,captions,exp);card.append(h,time,transcript,trim,actions);ui.results.append(card);
 });
}
async function exportClip(c,button){
 if(state.busy)return;if(!c.approved)return error("Approve this clip before exporting.");busy(true);button.disabled=true;clearError();
 try{
  if(!state.cloudJobId)throw Error("This clip is not attached to a cloud processing job.");
  progress(88,"Rendering your edit…","Applying your selected trim to the original video in the cloud.");
  const response=await apiFetch("/api/jobs/"+state.cloudJobId+"/clips/"+c.cloudIndex+"/render",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({start:c.start,end:c.end})});
  if(!response.ok){let detail="HTTP "+response.status;try{detail=(await response.json()).error||detail}catch{}throw Error(detail)}
  const blob=await response.blob(),url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download="ov-clip-"+(c.cloudIndex+1)+".mp4";a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  progress(100,"Clip downloaded","On iPhone, open the download and use Share → Save Video.");
 }catch(e){error("Download failed: "+(e.message||e));}
 finally{busy(false);button.disabled=false}
}

ui.create.addEventListener("click",async()=>{
 if(state.busy)return;clearError();
 if(!state.file&&!state.remoteObjectKey){const link=$("videoUrl").value.trim();if(!link)return error("Choose a video file or paste a supported video link.");const loaded=await loadVideoLink();if(!loaded)return}
 if(!state.file&&!state.remoteObjectKey)return error("Choose a video file or import a supported link.");
 if(state.file&&state.file.size>150*1024*1024*1024)return error("This video exceeds the 150 GiB upload limit.");
 if(state.file&&(!Number.isFinite(state.duration)||state.duration<=0)){try{await waitForPreviewMetadata()}catch(e){return error(e.message||String(e))}}
 if(state.file&&(!Number.isFinite(state.duration)||state.duration<=0))return error("Safari could not read the video duration.");
 busy(true);state.clips=[];state.cloudJobId=null;render();
 try{
  progress(3,"Connecting to OV CLIP AI…","Starting a private guest session automatically.");
  let objectKey=state.remoteObjectKey;
  if(state.file){
   progress(8,"Uploading video…","Securely transferring your source video to cloud storage.");
   const partSize=16*1024*1024,totalParts=Math.ceil(state.file.size/partSize);
   if(totalParts>10000)throw Error("This video exceeds the multipart upload part limit.");
   const upload=await api("/api/uploads/multipart",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({size:state.file.size,contentType:state.file.type||"video/mp4"})});
   const parts=[];
   for(let partNumber=1;partNumber<=totalParts;partNumber++){
    const start=(partNumber-1)*partSize,end=Math.min(state.file.size,start+partSize),chunk=state.file.slice(start,end);
    let result=null,lastUploadError=null;
    for(let attempt=0;attempt<3&&!result;attempt++){
     try{result=await api("/api/uploads/"+upload.objectId+"/parts/"+partNumber+"?uploadId="+encodeURIComponent(upload.uploadId),{method:"PUT",headers:{"Content-Type":"application/octet-stream"},body:chunk})}
     catch(uploadError){lastUploadError=uploadError;if(attempt<2)await new Promise(resolve=>setTimeout(resolve,700*(attempt+1)))}
    }
    if(!result)throw Error("Upload part "+partNumber+" failed after 3 attempts: "+(lastUploadError?.message||"network error"));
    parts.push(result);
    progress(8+(end/state.file.size)*10,"Uploading video…",Math.round(end/state.file.size*100)+"% transferred · "+partNumber+"/"+totalParts+" parts");
   }
   await api("/api/uploads/"+upload.objectId+"/complete",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({uploadId:upload.uploadId,parts})});
   objectKey=upload.objectKey;
  }
  if(!objectKey)throw Error("The source video was not imported.");
  progress(18,"Starting AI processing…","Source ready. Creating a cloud job and sending it to the media processor.");
  const created=await api("/api/jobs",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({objectKey,settings:{clipLength:Number($("clipLength").value),clipCount:Number($("clipCountSetting").value),aspectRatio:$("aspectRatio").value,focalX:Number($("focalX").value),focalY:Number($("focalY").value),language:"auto",momentTypes:[$("clipStyle").value],captionStyle:$("captionStyle").value,captionPosition:$("captionPosition").value}})});
  state.cloudJobId=created.jobId;
  let job=null;
  for(let attempt=0;attempt<800;attempt++){
   await new Promise(resolve=>setTimeout(resolve,3000));
   job=await api("/api/jobs/"+created.jobId);
   const pct=Math.max(18,Math.min(88,Number(job.progress)||18));
   progress(pct,"AI processing: "+(job.stage||job.status||"working"),"Your video is being analyzed and rendered on the cloud. You can keep this page open.");
   if(job.status==="complete")break;
   if(job.status==="failed"||job.status==="blocked"||job.status==="cancelled")throw Error(job.error||("Cloud job "+job.status));
  }
  if(!job||job.status!=="complete")throw Error("Cloud processing is taking longer than expected. Your job ID is "+created.jobId+".");
  state.duration=Number(job.result?.sourceDuration)||state.duration;
  const clips=job.result?.clips||[];
  if(!clips.length)throw Error("The processor finished but returned no clips.");
  state.clips=clips.map((c,i)=>({start:Number(c.start)||0,end:Number(c.end)||0,text:c.transcript||c.title||c.reason||"AI-selected moment",score:Number(c.score)||0,approved:false,cloudIndex:i}));
  render();progress(100,"Cloud processing complete","Your clips are ready. Download each MP4 below.");
  ui.status.textContent="Connected to OV CLIP AI cloud processor. Finished clips are stored in your private media bucket.";
 }catch(e){console.error(e);error("Cloud processing stopped: "+(e.message||e));}
 finally{busy(false)}
});

window.addEventListener("beforeunload",()=>{if(state.url)URL.revokeObjectURL(state.url)});
if("serviceWorker" in navigator&&location.protocol==="https:")addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(console.warn));
console.info("OV CLIP AI local-first engine ready.");
