function clampPercent(value){const number=Number(value);return Number.isFinite(number)?Math.max(0,Math.min(100,number)):50}
export function getExportFormat(value,focalX=50,focalY=50){
 const ratio=["9:16","1:1","16:9"].includes(value)?value:"9:16";
 const x=(clampPercent(focalX)/100).toFixed(3),y=(clampPercent(focalY)/100).toFixed(3);
 if(ratio==="16:9")return {ratio,width:1280,height:720,label:"landscape",vf:"scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2"};
 const dimensions=ratio==="1:1"?"1080:1080":"720:1280";
 const width=ratio==="1:1"?1080:720,height=ratio==="1:1"?1080:1280;
 return {ratio,width,height,label:ratio==="1:1"?"square":"vertical",vf:"scale="+dimensions+":force_original_aspect_ratio=increase,crop="+dimensions+":(iw-ow)*"+x+":(ih-oh)*"+y};
}
