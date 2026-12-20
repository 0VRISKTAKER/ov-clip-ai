import { normalizeTranscriptChunks } from "./transcript.js";
import { buildSrt } from "./captions.js";
import { getExportFormat } from "./formats.js";
const $ = id => document.getElementById(id);
const ui = {file:$("videoInput"),name:$("fileName"),preview:$("videoPreview"),previewWrap:$("videoPreviewWrap"),create:$("createClips"),progress:$("progressArea"),bar:$("progressBar"),pct:$("progressPercent"),title:$("progressText"),detail:$("progressDetail"),error:$("errorBox"),status:$("engineStatusText"),results:$("clipResults"),empty:$("emptyState"),count:$("clipCount")};
const state={file:null,url:null,duration:0,ffmpeg:null,asr:null,clips:[],transcript:[],busy:false,inputName:"source.mp4"};
const fmt=n=>{n=Math.max(0,Math.floor(n||0));return Math.floor(n/60)+":"+String(n%60).padStart(2,"0")};
function progress(p,t,d){ui.progress.classList.remove("hidden");ui.bar.style.width=p+"%";ui.pct.textContent=Math.round(p)+"%";ui.title.textContent=t;ui.detail.textContent=d}
function error(s){ui.error.textContent=s;ui.error.classList.remove("hidden")}
function clearError(){ui.error.classList.add("hidden");ui.error.textContent=""}
function busy(v){state.busy=v;ui.create.disabled=v;ui.create.textContent=v?"Working…":"✦ Analyze video & find clips"}
function clearSourceSelection(){
 if(state.url)URL.revokeObjectURL(state.url);
 state.url=null;state.file=null;state.duration=0;state.clips=[];state.transcript=[];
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
 if(f.size>200*1024*1024){error("This file is over 200 MB. For iPhone stability, try a shorter or smaller video.");return false}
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
 let parsed;try{parsed=new URL(raw)}catch{error("Enter a valid video URL.");return false}
 if(/(^|\.)((youtube\.com)|(youtu\.be)|(twitch\.tv)|(kick\.com))$/i.test(parsed.hostname)){
  error("YouTube, Twitch and Kick page links cannot be imported directly by this iPhone-only app. Their video streams are protected or blocked from browser access. Use a video file you own, or paste a direct MP4/MOV file URL.");return false;
 }
 progress(3,"Loading video link…","Checking whether this URL serves a video file that Safari can access.");
 try{
  const response=await fetch(parsed.href,{mode:"cors"});
  if(!response.ok)throw Error("The video host returned HTTP "+response.status);
  const type=(response.headers.get("content-type")||"").split(";")[0].toLowerCase();
  if(!type.startsWith("video/")&&!/\.(mp4|mov|webm|m4v)(?:$|[?#])/i.test(parsed.pathname+parsed.search))throw Error("This is a webpage, not a direct video-file URL.");
  const blob=await response.blob();
  if(!blob.size)throw Error("The video file was empty.");
  const ext=(parsed.pathname.match(/\.(mp4|mov|webm|m4v)$/i)||[])[1]||"mp4";
  const accepted=setSourceFile(new File([blob],"linked-video."+ext,{type:type.startsWith("video/")?type:"video/mp4"}));if(!accepted)return false;await waitForPreviewMetadata();return true;
 }catch(e){
  error("Could not load that video URL: "+(e.message||e)+". The host may block browser access (CORS). Try a direct, public MP4/MOV URL or upload the file.");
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
  const approve=document.createElement("button");approve.className="secondary-button";approve.textContent=c.approved?"Approved ✓":"Approve";approve.onclick=()=>{c.approved=!c.approved;approve.textContent=c.approved?"Approved ✓":"Approve";approve.classList.toggle("approved",c.approved)};
  const captions=document.createElement("button");captions.className="secondary-button";captions.textContent="Download captions (.SRT)";captions.onclick=()=>downloadCaptions(c,i);
  const exp=document.createElement("button");exp.className="primary-button";exp.textContent="Export "+getExportFormat($("aspectRatio").value).label+" MP4";exp.onclick=()=>exportClip(c,exp);
  actions.append(preview,approve,captions,exp);card.append(h,time,transcript,trim,actions);ui.results.append(card);
 });
}
async function exportClip(c,button){
 if(state.busy)return;busy(true);button.disabled=true;clearError();
 try{
  const ff=await getFFmpeg(),out="ov-clip-"+Math.floor(c.start)+"-"+Date.now()+".mp4";
  progress(76,"Rendering vertical MP4…","Center-cropping to 9:16. This can take time on iPhone.");
  const {vf}=getExportFormat($("aspectRatio").value,Number($("focalX").value),Number($("focalY").value));
  await ff.exec(["-ss",String(c.start),"-i",state.inputName,"-t",String(c.end-c.start),"-vf",vf,"-c:v","libx264","-preset","ultrafast","-crf","27","-c:a","aac","-b:a","128k","-movflags","+faststart",out]);
  const data=await ff.readFile(out),blob=new Blob([data.buffer],{type:"video/mp4"}),url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=out;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);await ff.deleteFile(out);
  progress(100,"Export ready","MP4 download started. On iPhone, open the download and use Share → Save Video.");
 }catch(e){error("Export failed: "+(e.message||e)+". Try a shorter source or clip.");}
 finally{busy(false);button.disabled=false}
}
ui.create.addEventListener("click",async()=>{
 if(state.busy)return;clearError();
 if(!state.file){
  const link=$("videoUrl").value.trim();
  if(!link)return error("Choose a video file or paste a direct video-file URL.");
  busy(true);
  const loaded=await loadVideoLink();if(!loaded){busy(false);return}
 } else if(!Number.isFinite(state.duration)||state.duration<=0){
  try{await waitForPreviewMetadata()}catch(e){error(e.message||String(e));return}
 }
 if(!Number.isFinite(state.duration)||state.duration<=0){busy(false);return error("Safari could not read the video duration. Try a smaller MP4 or MOV.")}
 if(state.duration>1200){busy(false);return error("For iPhone reliability, choose a source video under 20 minutes. Longer videos can exceed browser memory limits.")}
 busy(true);state.clips=[];render();
 try{
  progress(2,"Starting local AI…","First use downloads the runtime and speech model.");
  const chunks=await analyze(state.file);state.transcript=chunks;if(!chunks.length)throw Error("No timestamped speech was detected. Clear spoken audio is needed for this version.");
  progress(86,"Finding promising moments…","Ranking transcript sections for hooks, context and complete thoughts.");
  state.clips=rank(chunks,Number($("clipLength").value),$("clipStyle").value,Number($("clipCountSetting").value));
  if(!state.clips.length)throw Error("Speech was found, but not enough usable timestamped sections. Try a longer video.");
  render();progress(100,"Analysis complete","Review the transcript and approve the moments you want to export.");
  ui.status.textContent="Whisper model loaded. Video analysis ran locally in this browser.";
 }catch(e){console.error(e);error("Analysis stopped: "+(e.message||e)+". Keep Safari open, use a stable connection, and try a short H.264/AAC MP4.");progress(0,"Analysis stopped","No clips were generated.")}
 finally{busy(false)}
});
window.addEventListener("beforeunload",()=>{if(state.url)URL.revokeObjectURL(state.url)});
if("serviceWorker" in navigator&&location.protocol==="https:")addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(console.warn));
console.info("OV CLIP AI local-first engine ready.");
