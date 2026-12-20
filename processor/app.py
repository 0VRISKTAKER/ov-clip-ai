import os, json, tempfile, threading, subprocess, secrets
from pathlib import Path
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field
from typing import Literal
import boto3, requests
from botocore.config import Config
from moments import rank_moments
from captions import build_ass_captions

app=FastAPI(title="OV CLIP AI Processor",version="0.1.0")
jobs={}
active_jobs=set()
lock=threading.Lock()
model=None
model_lock=threading.Lock()

class Settings(BaseModel):
    clipLength:int=Field(default=60,ge=15,le=90)
    clipCount:int=Field(default=5,ge=1,le=10)
    aspectRatio:Literal["9:16","1:1","16:9"]="9:16"
    focalX:float=Field(default=50,ge=0,le=100)
    focalY:float=Field(default=50,ge=0,le=100)
    language:str="auto"
    momentTypes:list[str]=Field(default_factory=lambda:["best-overall"],max_length=8)
    captionStyle:Literal["bold","classic","minimal"]="bold"
    captionPosition:Literal["bottom","center","top"]="bottom"
class Job(BaseModel):
    jobId:str=Field(pattern=r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$")
    objectKey:str=Field(pattern=r"^uploads/[0-9a-fA-F-]{36}$",max_length=64)
    settings:Settings
class ClipRenderRequest(BaseModel):
    jobId:str=Field(pattern=r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$")
    objectKey:str=Field(pattern=r"^uploads/[0-9a-fA-F-]{36}$",max_length=64)
    clipIndex:int=Field(ge=0,le=9)
    start:float=Field(ge=0)
    end:float=Field(gt=0)
    settings:Settings

REQUIRED_CONFIG=("PROCESSOR_TOKEN","PROCESSOR_CALLBACK_URL","PROCESSOR_CALLBACK_TOKEN","R2_ENDPOINT","R2_ACCESS_KEY_ID","R2_SECRET_ACCESS_KEY","R2_BUCKET")

def missing_config():
    return [key for key in REQUIRED_CONFIG if not os.getenv(key)]

def auth(value):
    token=os.getenv("PROCESSOR_TOKEN","")
    if not token or not secrets.compare_digest(value or "", "Bearer "+token):
        raise HTTPException(401,"Unauthorized")
def update(jid,**kw):
    with lock: jobs.setdefault(jid,{}).update(kw)
    if "progress" in kw and kw.get("stage"):
        try: callback(jid,{"status":"processing","progress":int(kw["progress"]),"stage":str(kw["stage"])})
        except Exception: pass
def s3():
    return boto3.client("s3",endpoint_url=os.environ["R2_ENDPOINT"],aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],region_name="auto",config=Config(signature_version="s3v4"))
def callback(jid,payload):
    url=os.getenv("PROCESSOR_CALLBACK_URL","").rstrip("/")
    token=os.getenv("PROCESSOR_CALLBACK_TOKEN","")
    if url and token:
        requests.post(f"{url}/internal/jobs/{jid}/complete",json=payload,headers={"Authorization":"Bearer "+token},timeout=20).raise_for_status()
def ffmpeg(args):
    p=subprocess.run(args,capture_output=True,text=True,timeout=3600)
    if p.returncode: raise RuntimeError((p.stderr or "FFmpeg error")[-1800:])
def whisper():
    global model
    with model_lock:
        if model is None:
            from faster_whisper import WhisperModel
            model=WhisperModel(os.getenv("WHISPER_MODEL","base"),device="cpu",compute_type="int8")
    return model
def detect_scene_changes(source):
    """Extract coarse scene-cut timestamps from one sampled frame per second."""
    command = ["ffmpeg", "-hide_banner", "-i", str(source), "-vf",
               "fps=1,select='gt(scene,0.28)',showinfo", "-an", "-f", "null", "-"]
    try:
        result = subprocess.run(command, capture_output=True, text=True, timeout=600)
    except (subprocess.TimeoutExpired, OSError):
        return []
    if result.returncode not in (0, 1):
        return []
    import re
    return [float(value) for value in re.findall(r"pts_time:([0-9]+(?:\.[0-9]+)?)", result.stderr)]

def process(job):
    jid=job.jobId; store=s3(); bucket=os.environ["R2_BUCKET"]
    update(jid,status="processing",progress=2,stage="downloading")
    with tempfile.TemporaryDirectory() as td:
        root=Path(td); src=root/"source"
        store.download_file(bucket,job.objectKey,str(src))
        p=subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",str(src)],capture_output=True,text=True,timeout=30)
        if p.returncode: raise RuntimeError("The uploaded file is not a valid readable video.")
        duration=float(p.stdout.strip())
        if duration<5 or duration>14400: raise RuntimeError("Video duration must be between 5 seconds and 4 hours.")
        update(jid,progress=10,stage="transcribing")
        lang=None if job.settings.language=="auto" else job.settings.language
        segments,info=whisper().transcribe(str(src),language=lang,word_timestamps=True,vad_filter=True)
        transcript=[]
        for s in segments:
            transcript.append({"start":round(s.start,2),"end":round(s.end,2),"text":s.text.strip(),"words":[{"start":round(w.start,2),"end":round(w.end,2),"word":w.word} for w in (s.words or [])]})
        update(jid,progress=43,stage="analyzing-scenes")
        scene_times=detect_scene_changes(src)
        update(jid,progress=48,stage="finding-moments")
        chosen=rank_moments(transcript,duration,job.settings.clipLength,limit=job.settings.clipCount,scene_times=scene_times,moment_types=job.settings.momentTypes)
        if not chosen:
            chosen=[{"start":0,"end":min(duration,job.settings.clipLength),"score":20,"title":"Opening segment","reason":"No usable speech detected; review manually.","transcript":""}]
        outputs=[]
        for i,c in enumerate(chosen):
            update(jid,progress=50+i*9,stage=f"rendering-{i+1}")
            ratio=job.settings.aspectRatio
            if ratio=="9:16":
                fx=job.settings.focalX/100; fy=job.settings.focalY/100
                vf=f"scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280:(iw-ow)*{fx:.3f}:(ih-oh)*{fy:.3f}"; dims=[720,1280]
            elif ratio=="1:1":
                fx=job.settings.focalX/100; fy=job.settings.focalY/100
                vf=f"scale=1080:1080:force_original_aspect_ratio=increase,crop=1080:1080:(iw-ow)*{fx:.3f}:(ih-oh)*{fy:.3f}"; dims=[1080,1080]
            else: vf="scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2"; dims=[1280,720]
            clip=root/f"clip-{i+1}.mp4"
            caption_file=root/f"captions-{i+1}.ass"
            caption_file.write_text(build_ass_captions(transcript,c["start"],c["end"],ratio,job.settings.captionStyle,job.settings.captionPosition),encoding="utf-8")
            caption_filter=f"subtitles=filename='{caption_file}'"
            ffmpeg(["ffmpeg","-y","-ss",str(c["start"]),"-i",str(src),"-t",str(c["end"]-c["start"]),"-vf",vf+","+caption_filter,"-c:v","libx264","-preset",os.getenv("FFMPEG_PRESET","veryfast"),"-crf","23","-af","loudnorm=I=-16:TP=-1.5:LRA=11","-c:a","aac","-b:a","128k","-movflags","+faststart",str(clip)])
            key=f"outputs/{jid}/clip-{i+1}.mp4"
            store.upload_file(str(clip),bucket,key,ExtraArgs={"ContentType":"video/mp4"})
            outputs.append({**c,"objectKey":key,"width":dims[0],"height":dims[1],"duration":round(c["end"]-c["start"],2)})
        transcript_key=f"outputs/{jid}/transcript.json"
        store.put_object(Bucket=bucket,Key=transcript_key,Body=json.dumps({"language":info.language,"segments":transcript}).encode(),ContentType="application/json")
        result={"clips":outputs,"transcriptObjectKey":transcript_key,"sourceDuration":duration,"detectedLanguage":info.language,"engine":"faster-whisper+ffmpeg","analysisType":"transcript-plus-scene-change-heuristic","visualSceneChanges":len(scene_times),"captionStyle":job.settings.captionStyle,"captionPosition":job.settings.captionPosition}
        update(jid,status="complete",progress=100,stage="complete",result=result)
        callback(jid,{"status":"complete","progress":100,"stage":"complete","result":result})

@app.post("/jobs/{jid}/clips/{clip_index}/render")
def render_edited_clip(jid:str,clip_index:int,body:ClipRenderRequest,authorization:str|None=Header(default=None)):
    auth(authorization)
    if jid != body.jobId or clip_index != body.clipIndex:
        raise HTTPException(400,"Render identifiers do not match.")
    if body.end - body.start < 3:
        raise HTTPException(422,"A clip must be at least 3 seconds long.")
    missing=missing_config()
    if missing:
        raise HTTPException(503,"Processor is not configured: "+", ".join(missing))
    store=s3(); bucket=os.environ["R2_BUCKET"]
    with tempfile.TemporaryDirectory() as td:
        root=Path(td); src=root/"source"
        store.download_file(bucket,body.objectKey,str(src))
        probe=subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",str(src)],capture_output=True,text=True,timeout=30)
        if probe.returncode:
            raise HTTPException(422,"The original video is no longer readable.")
        duration=float(probe.stdout.strip())
        if body.end > duration:
            raise HTTPException(422,"Trim end exceeds the source video duration.")
        transcript_key=f"outputs/{jid}/transcript.json"
        transcript_obj=store.get_object(Bucket=bucket,Key=transcript_key)
        transcript=json.loads(transcript_obj["Body"].read().decode("utf-8")).get("segments",[])
        ratio=body.settings.aspectRatio
        if ratio=="9:16":
            fx=body.settings.focalX/100; fy=body.settings.focalY/100
            vf=f"scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280:(iw-ow)*{fx:.3f}:(ih-oh)*{fy:.3f}"; dims=[720,1280]
        elif ratio=="1:1":
            fx=body.settings.focalX/100; fy=body.settings.focalY/100
            vf=f"scale=1080:1080:force_original_aspect_ratio=increase,crop=1080:1080:(iw-ow)*{fx:.3f}:(ih-oh)*{fy:.3f}"; dims=[1080,1080]
        else:
            vf="scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2"; dims=[1280,720]
        ass=root/"captions.ass"
        ass.write_text(build_ass_captions(transcript,body.start,body.end,ratio,body.settings.captionStyle,body.settings.captionPosition),encoding="utf-8")
        clip=root/"edited.mp4"
        ffmpeg(["ffmpeg","-y","-ss",str(body.start),"-i",str(src),"-t",str(body.end-body.start),"-vf",vf+f",subtitles=filename='{ass}'","-c:v","libx264","-preset",os.getenv("FFMPEG_PRESET","veryfast"),"-crf","23","-af","loudnorm=I=-16:TP=-1.5:LRA=11","-c:a","aac","-b:a","128k","-movflags","+faststart",str(clip)])
        key=f"outputs/{jid}/edited-{clip_index+1}-{int(body.start*10)}-{int(body.end*10)}.mp4"
        store.upload_file(str(clip),bucket,key,ExtraArgs={"ContentType":"video/mp4"})
        return {"ok":True,"objectKey":key,"width":dims[0],"height":dims[1],"duration":round(body.end-body.start,2)}
@app.get("/health")
def health():
    missing=missing_config()
    return {"ok":True,"service":"ov-clip-ai-media-processor","configured":not missing,"missingConfiguration":missing,"activeJobs":len(active_jobs)}
@app.post("/jobs",status_code=202)
def submit(job:Job,authorization:str|None=Header(default=None)):
    auth(authorization)
    missing=missing_config()
    if missing:
        raise HTTPException(503,"Processor is not configured: "+", ".join(missing))
    with lock:
        if job.jobId in jobs: return {"jobId":job.jobId,"status":jobs[job.jobId].get("status","processing")}
        max_jobs=max(1,int(os.getenv("MAX_CONCURRENT_JOBS","1")))
        if len(active_jobs)>=max_jobs: raise HTTPException(503,"Processor is at capacity; retry the job shortly.")
        active_jobs.add(job.jobId)
        jobs[job.jobId]={"status":"queued","progress":0,"stage":"queued"}
    def run():
        try: process(job)
        except Exception as e:
            err=str(e)[:1000]; update(job.jobId,status="failed",stage="failed",error=err)
            try: callback(job.jobId,{"status":"failed","progress":0,"stage":"failed","error":err})
            except Exception: pass
        finally:
            with lock: active_jobs.discard(job.jobId)
    threading.Thread(target=run,daemon=True).start()
    return {"jobId":job.jobId,"status":"queued"}
@app.get("/jobs/{jid}")
def status(jid:str,authorization:str|None=Header(default=None)):
    auth(authorization)
    with lock: return {"jobId":jid,**jobs.get(jid,{"status":"not-found"})}
