export function getExportFormat(value){
 const ratio=["9:16","1:1","16:9"].includes(value)?value:"9:16";
 if(ratio==="16:9")return {ratio,width:1280,height:720,label:"landscape",vf:"scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2"};
 const dimensions=ratio==="1:1"?"1080:1080":"720:1280";
 return {ratio,width:ratio==="1:1"?1080:720,height:ratio==="1:1"?1080:1280,label:ratio==="1:1"?"square":"vertical",vf:"scale="+dimensions+":force_original_aspect_ratio=increase,crop="+dimensions};
}
