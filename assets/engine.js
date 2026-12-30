export const types={jpg:'image/jpeg',png:'image/png',webp:'image/webp',avif:'image/avif'};
export const bytes=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(2)+' MB';
export const extension=t=>Object.keys(types).find(k=>types[k]===t)||'png';
export async function decode(file){const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();if(img.naturalWidth*img.naturalHeight>60000000)throw Error('Image exceeds the 60 megapixel safety limit.');return img}finally{URL.revokeObjectURL(url)}}
export function dimensions(w,h,width,height,lock){width=Number(width)||0;height=Number(height)||0;if(!width&&!height)return [w,h];if(lock){let s=width&&height?Math.min(width/w,height/h):width?width/w:height/h;return [Math.max(1,Math.round(w*s)),Math.max(1,Math.round(h*s))]}return [width||w,height||h]}
export function canvasFor(img,s,crop){const w=img.naturalWidth,h=img.naturalHeight;const c=crop||{x:0,y:0,w,h};let [dw,dh]=dimensions(c.w,c.h,s.width,s.height,s.lock);if(dw*dh>60000000||dw>16384||dh>16384)throw Error('Output is too large. Reduce the dimensions.');const canvas=document.createElement('canvas');const swap=s.rotate%180!==0;canvas.width=swap?dh:dw;canvas.height=swap?dw:dh;const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable.');if(s.type==='image/jpeg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)}ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(s.rotate*Math.PI/180);ctx.scale(s.flipX?-1:1,s.flipY?-1:1);ctx.drawImage(img,c.x,c.y,c.w,c.h,-dw/2,-dh/2,dw,dh);return canvas}
export async function encode(canvas,type,q){const blob=await new Promise(r=>canvas.toBlob(r,type,q));if(!blob||blob.type!==type)throw Error('Your browser cannot encode '+type.split('/')[1].toUpperCase()+'. Choose another format.');return blob}
// Indexed PNG encoding: weighted median-cut palette, native zlib, PNG chunks.
function pngChunk(name,data){
 const label=new TextEncoder().encode(name),chunk=new Uint8Array(data.length+12),view=new DataView(chunk.buffer);
 view.setUint32(0,data.length);chunk.set(label,4);chunk.set(data,8);view.setUint32(data.length+8,crc32(chunk.subarray(4,data.length+8)));return chunk;
}
async function indexedPNG(canvas,quality){
 if(typeof CompressionStream==='undefined'||canvas.width*canvas.height>8000000)return null;
 const {width:w,height:h}=canvas,pixels=canvas.getContext('2d').getImageData(0,0,w,h).data;
 const bins=new Map(),keyAt=i=>pixels[i+3]===0?0:((pixels[i]>>4)<<12)|((pixels[i+1]>>4)<<8)|((pixels[i+2]>>4)<<4)|Math.max(1,pixels[i+3]>>4);
 for(let i=0;i<pixels.length;i+=4){const k=keyAt(i);let b=bins.get(k);if(!b){b={k,n:0,c:[0,0,0,0]};bins.set(k,b)}b.n++;for(let c=0;c<4;c++)b.c[c]+=pixels[i+c]}
 const colors=[...bins.values()];for(const c of colors)c.c=c.c.map(v=>Math.round(v/c.n));
 const limit=quality>=.7?256:quality>=.4?128:64;
 function box(items){const lo=[255,255,255,255],hi=[0,0,0,0];let n=0;for(const it of items){n+=it.n;for(let j=0;j<4;j++){lo[j]=Math.min(lo[j],it.c[j]);hi[j]=Math.max(hi[j],it.c[j])}}const ranges=hi.map((v,i)=>v-lo[i]);const axis=ranges.indexOf(Math.max(...ranges));return {items,n,axis,score:items.length>1?ranges[axis]*Math.sqrt(n):0}}
 const transparent=colors.filter(c=>c.k===0),opaque=colors.filter(c=>c.k!==0);let boxes=[...(transparent.length?[box(transparent)]:[]),...(opaque.length?[box(opaque)]:[])];
 while(boxes.length<limit){let index=0;for(let i=1;i<boxes.length;i++)if(boxes[i].score>boxes[index].score)index=i;const b=boxes[index];if(!b.score)break;b.items.sort((a,c)=>a.c[b.axis]-c.c[b.axis]);let sum=0,j=0;while(j<b.items.length-1&&sum<b.n/2)sum+=b.items[j++].n;j=Math.max(1,Math.min(b.items.length-1,j));boxes.splice(index,1,box(b.items.slice(0,j)),box(b.items.slice(j)))}
 const palette=new Uint8Array(boxes.length*3),alpha=new Uint8Array(boxes.length),indexByKey=new Map();
 boxes.forEach((b,i)=>{const sums=[0,0,0,0];for(const it of b.items){indexByKey.set(it.k,i);for(let j=0;j<4;j++)sums[j]+=it.c[j]*it.n}for(let j=0;j<3;j++)palette[i*3+j]=Math.round(sums[j]/b.n);alpha[i]=Math.round(sums[3]/b.n)});
 const rows=new Uint8Array((w+1)*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)rows[y*(w+1)+x+1]=indexByKey.get(keyAt((y*w+x)*4));
 const z=new Uint8Array(await new Response(new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
 const header=new Uint8Array(13),v=new DataView(header.buffer);v.setUint32(0,w);v.setUint32(4,h);header[8]=8;header[9]=3;
 return new Blob([new Uint8Array([137,80,78,71,13,10,26,10]),pngChunk('IHDR',header),pngChunk('PLTE',palette),pngChunk('tRNS',alpha),pngChunk('IDAT',z),pngChunk('IEND',new Uint8Array())],{type:'image/png'});
}
// Remove edge-connected pixels similar to a sampled background color.
// A manually sampled color can also seed the connected region at its pixel.
export function removeBackground(canvas,tolerance=35,sample=null){
 const w=canvas.width,h=canvas.height,n=w*h;if(n>16000000)throw Error('Background removal supports up to 16 megapixels. Resize first.');
 const ctx=canvas.getContext('2d',{willReadFrequently:true}),im=ctx.getImageData(0,0,w,h),d=im.data;
 const dist=(a,b)=>Math.sqrt(((a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2)/3);
 const at=i=>[d[i*4],d[i*4+1],d[i*4+2]];
 const corners=[0,w-1,(h-1)*w,n-1].filter(i=>d[4*i+3]>0).map(at);
 const limit=Math.max(0,Math.min(100,tolerance))*2.55;
 // Select the corner color with broadest support, rather than averaging foreground corners.
 const target=sample?.color||corners.sort((a,b)=>corners.filter(c=>dist(b,c)<=limit).length-corners.filter(c=>dist(a,c)<=limit).length)[0];
 if(!target)return {removed:0,total:n};
 const seen=new Uint8Array(n),queue=new Uint32Array(n);let head=0,tail=0;
 const visit=i=>{if(seen[i])return;seen[i]=1;const p=i*4;if(d[p+3]===0||Math.sqrt(((d[p]-target[0])**2+(d[p+1]-target[1])**2+(d[p+2]-target[2])**2)/3)<=limit)queue[tail++]=i};
 for(let x=0;x<w;x++){visit(x);visit((h-1)*w+x)}
 for(let y=0;y<h;y++){visit(y*w);visit(y*w+w-1)}
 if(sample&&Number.isFinite(sample.x)&&Number.isFinite(sample.y))visit(Math.min(h-1,Math.max(0,Math.floor(sample.y*h)))*w+Math.min(w-1,Math.max(0,Math.floor(sample.x*w))));
 let removed=0;
 while(head<tail){const i=queue[head++],x=i%w,y=Math.floor(i/w);if(d[i*4+3])removed++;d[i*4+3]=0;if(x>0)visit(i-1);if(x<w-1)visit(i+1);if(y>0)visit(i-w);if(y<h-1)visit(i+w)}
 ctx.putImageData(im,0,0);return {removed,total:n};
}
export async function processImage(file,s,crop){
 const img=await decode(file),type=s.format==='original'?(Object.values(types).includes(file.type)?file.type:'image/png'):types[s.format];
 if(s.removeBackground&&!['image/png','image/webp','image/avif'].includes(type))throw Error('Choose PNG or WebP for a transparent background.');
 let canvas=canvasFor(img,{...s,type},crop),blob,method;
 // Sample on transformed canvas only when no geometric edits are requested; otherwise use color at edges.
 let backgroundResult=null;
 if(s.removeBackground){const sample=s.backgroundSample;const mapped=sample&&(crop||s.rotate||s.flipX||s.flipY)?{color:sample.color}:sample;backgroundResult=removeBackground(canvas,s.backgroundTolerance,mapped);}
 const target=s.target*1024,q=s.quality/100;
 const unchanged=!crop&&!s.width&&!s.height&&!s.rotate&&!s.flipX&&!s.flipY&&!s.removeMetadata&&!s.removeBackground&&type===file.type;
 // A smaller untouched input already satisfies the requested limit when no edits are needed.
 if(unchanged&&target&&file.size<=target)return {blob:file,width:img.naturalWidth,height:img.naturalHeight,targetMet:true,type,method:'Original already meets target'};
 async function optimize(c){
  let b=await encode(c,type,q),m=s.removeBackground?(backgroundResult.removed?'Background removed':'No matching background'):'Re-encoded';
  if(type==='image/png'&&q<1){const indexed=await indexedPNG(c,q);if(indexed&&indexed.size<b.size){b=indexed;m=s.removeBackground?(backgroundResult.removed?'Background removed · Palette optimized':'No matching background · Palette optimized'):'Palette optimized'}}
  return [b,m];
 }
 [blob,method]=await optimize(canvas);
 if(target&&blob.size>target){
  for(let pass=0;pass<10;pass++){
   if(type!=='image/png'){let low=.04,high=Math.max(low,q),best=null;for(let i=0;i<9;i++){const mid=(low+high)/2,b=await encode(canvas,type,mid);if(b.size<=target){best=b;low=mid}else high=mid}if(best){blob=best;break}blob=await encode(canvas,type,.04);if(blob.size<=target)break}
   if(!s.shrink||canvas.width===1&&canvas.height===1)break;
   const scale=Math.min(.85,Math.max(.15,Math.sqrt(target/blob.size)*.9)),next=document.createElement('canvas');next.width=Math.max(1,Math.floor(canvas.width*scale));next.height=Math.max(1,Math.floor(canvas.height*scale));next.getContext('2d').drawImage(canvas,0,0,next.width,next.height);canvas=next;[blob,method]=await optimize(canvas);if(blob.size<=target)break;
  }
 }
 // Never present a larger same-format, unedited image as successful compression.
 // Explicit conversion, crop, resize, rotation or metadata removal is never undone.
 if(unchanged&&blob.size>=file.size)return {blob:file,width:img.naturalWidth,height:img.naturalHeight,targetMet:!target||file.size<=target,type,method:'Original kept — no smaller result'};
 return {blob,width:canvas.width,height:canvas.height,targetMet:!target||blob.size<=target,type,method};
}
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
function crc32(a){let c=0xffffffff;for(const v of a)c=crcTable[(c^v)&255]^(c>>>8);return (c^0xffffffff)>>>0}
export async function makeZip(entries){let parts=[],central=[],offset=0;const enc=new TextEncoder();for(const entry of entries){const data=new Uint8Array(await entry.blob.arrayBuffer()),name=enc.encode(entry.name),crc=crc32(data),local=new Uint8Array(30+name.length),l=new DataView(local.buffer);l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint32(14,crc,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,name.length,true);local.set(name,30);parts.push(local,data);const c=new Uint8Array(46+name.length),v=new DataView(c.buffer);v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x800,true);v.setUint32(16,crc,true);v.setUint32(20,data.length,true);v.setUint32(24,data.length,true);v.setUint16(28,name.length,true);v.setUint32(42,offset,true);c.set(name,46);central.push(c);offset+=local.length+data.length}const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,entries.length,true);v.setUint16(10,entries.length,true);v.setUint32(12,central.reduce((n,c)=>n+c.length,0),true);v.setUint32(16,offset,true);return new Blob([...parts,...central,end],{type:'application/zip'})}
