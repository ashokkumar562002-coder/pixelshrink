(()=>{
const types={jpg:'image/jpeg',png:'image/png',webp:'image/webp',avif:'image/avif'};
const bytes=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(2)+' MB';
const extension=t=>Object.keys(types).find(k=>types[k]===t)||'png';
async function decode(file){const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();if(img.naturalWidth*img.naturalHeight>60000000)throw Error('Image exceeds the 60 megapixel safety limit.');return img}finally{URL.revokeObjectURL(url)}}
function dimensions(w,h,width,height,lock){width=Number(width)||0;height=Number(height)||0;if(!width&&!height)return [w,h];if(lock){let s=width&&height?Math.min(width/w,height/h):width?width/w:height/h;return [Math.max(1,Math.round(w*s)),Math.max(1,Math.round(h*s))]}return [width||w,height||h]}
function canvasFor(img,s,crop){const w=img.naturalWidth,h=img.naturalHeight;const c=crop||{x:0,y:0,w,h};let [dw,dh]=dimensions(c.w,c.h,s.width,s.height,s.lock);if(dw*dh>60000000||dw>16384||dh>16384)throw Error('Output is too large. Reduce the dimensions.');const canvas=document.createElement('canvas');const swap=s.rotate%180!==0;canvas.width=swap?dh:dw;canvas.height=swap?dw:dh;const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable.');if(s.type==='image/jpeg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)}ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(s.rotate*Math.PI/180);ctx.scale(s.flipX?-1:1,s.flipY?-1:1);ctx.drawImage(img,c.x,c.y,c.w,c.h,-dw/2,-dh/2,dw,dh);return canvas}
async function encode(canvas,type,q){const blob=await new Promise(r=>canvas.toBlob(r,type,q));if(!blob||blob.type!==type)throw Error('Your browser cannot encode '+type.split('/')[1].toUpperCase()+'. Choose another format.');return blob}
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
function removeBackground(canvas,tolerance=35,sample=null){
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
async function processImage(file,s,crop){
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
async function makeZip(entries){let parts=[],central=[],offset=0;const enc=new TextEncoder();for(const entry of entries){const data=new Uint8Array(await entry.blob.arrayBuffer()),name=enc.encode(entry.name),crc=crc32(data),local=new Uint8Array(30+name.length),l=new DataView(local.buffer);l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint32(14,crc,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,name.length,true);local.set(name,30);parts.push(local,data);const c=new Uint8Array(46+name.length),v=new DataView(c.buffer);v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x800,true);v.setUint32(16,crc,true);v.setUint32(20,data.length,true);v.setUint32(24,data.length,true);v.setUint16(28,name.length,true);v.setUint32(42,offset,true);c.set(name,46);central.push(c);offset+=local.length+data.length}const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,entries.length,true);v.setUint16(10,entries.length,true);v.setUint32(12,central.reduce((n,c)=>n+c.length,0),true);v.setUint32(16,offset,true);return new Blob([...parts,...central,end],{type:'application/zip'})}

const $=id=>document.getElementById(id);const entries=[];let busy=false,cancelled=false,selected=null,serial=0;
const config=JSON.parse($('config').textContent);
const theme=localStorage.getItem('ps-theme');if(theme)document.documentElement.dataset.theme=theme; $('theme').textContent=theme==='dark'?'Light mode':'Dark mode';
$('theme').onclick=()=>{const t=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=t;localStorage.setItem('ps-theme',t);$('theme').textContent=t==='dark'?'Light mode':'Dark mode'};
if($('file-input')){
const status=msg=>{$('status').textContent=msg};const format=$('format'),quality=$('quality'),target=$('target');format.value=config.format||'original';target.value=config.target||'';if(config.expand)$('advanced').open=true;
function sync(){ $('quality-value').textContent=quality.value+'%';$('quality').disabled=false;$('quality-hint').textContent=format.value==='png'||format.value==='original'?'PNG: 100% preserves color precision; lower quality may reduce colors.':'';document.querySelectorAll('[data-quality]').forEach(b=>b.classList.toggle('active',b.dataset.quality===quality.value)); }
if(config.quality)quality.value=config.quality;
const bgEnabled=$('background-enable'),bgTolerance=$('background-tolerance');
if(config.removeBackground){$('background-settings').hidden=false;bgEnabled.checked=true}
bgTolerance.oninput=()=>{$('background-value').textContent=bgTolerance.value+'%'};
bgEnabled.onchange=()=>{if(bgEnabled.checked&&!['png','webp','avif'].includes(format.value)){format.value='png';sync()}render()};
quality.oninput=sync;format.onchange=sync;document.querySelectorAll('[data-quality]').forEach(b=>b.onclick=()=>{quality.value=b.dataset.quality;sync()});sync();
function button(label,fn,title){const b=document.createElement('button');b.className='btn';b.textContent=label;b.title=title||label;b.onclick=fn;b.disabled=busy;return b}
function revoke(e){if(e.url)URL.revokeObjectURL(e.url);if(e.outUrl)URL.revokeObjectURL(e.outUrl)}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
function filename(e){const prefix=$('prefix').value.trim(),base=e.file.name.replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|]/g,'_');return (prefix?prefix.replace(/[\\/:*?"<>|]/g,'_')+'-':'')+base+'-optimized.'+extension(e.result.type)}
function render(){ $('count').textContent=entries.length+' image'+(entries.length===1?'':'s');$('list').replaceChildren();$('count').hidden=!entries.length;document.querySelector('.inventory').hidden=!entries.length;document.querySelector('.stats').hidden=!entries.length;$('clear').disabled=busy||!entries.length;$('run').disabled=busy||!entries.length;$('cancel').hidden=!busy;const ready=entries.filter(e=>e.result);$('download-single').hidden=ready.length!==1;$('download-single').disabled=busy;$('zip').hidden=ready.length<2;$('zip').disabled=busy||ready.length<2;$('file-input').disabled=busy;$('add').disabled=busy;$('sample').disabled=busy;let total=0,out=0,originals=0;
for(const e of entries){total+=e.file.size;const row=document.createElement('div');row.className='file-row';const img=document.createElement('img');img.src=e.url;img.className='thumbnail';img.alt='';const text=document.createElement('div');text.style.minWidth='0';const name=document.createElement('div');name.className='file-name';name.textContent=e.file.name;name.title=e.file.name;const meta=document.createElement('div');meta.className='file-meta';meta.textContent=bytes(e.file.size)+(e.width?' · '+e.width+' × '+e.height:'');if(e.crop)meta.textContent+=' · Crop set';if(e.background)meta.textContent+=' · Background selected';if(e.result){originals+=e.file.size;out+=e.result.blob.size;const saving=Math.round((1-e.result.blob.size/e.file.size)*100);meta.textContent+=' → '+bytes(e.result.blob.size)+' · '+e.result.width+' × '+e.result.height+' · '+(e.result.blob.size===e.file.size?'Same size':saving>=0?saving+'% smaller':-saving+'% larger')+(e.result.method?' · '+e.result.method:'')+(e.result.targetMet?'':' · Target not reached');meta.classList.add(saving>=0&&e.result.targetMet?'success':'error')}if(e.error){meta.textContent+=' · '+e.error;meta.classList.add('error')}else if(e.processing)meta.textContent+=' · Processing…';text.append(name,meta);const actions=document.createElement('div');actions.className='row-actions';if(e.width)actions.append(button('Crop',()=>openCrop(e)));if(e.width&&config.removeBackground&&bgEnabled.checked)actions.append(button('Select background',()=>openBackground(e)));if(e.result)actions.append(button('Compare',()=>compare(e)),button('Download',()=>download(e.result.blob,filename(e))));actions.append(button('×',()=>{revoke(e);entries.splice(entries.indexOf(e),1);if(selected===e){selected=null;$('comparison').hidden=true}render()},'Remove file'));row.append(img,text,actions);$('list').append(row)}
$('before').textContent=bytes(total);$('after').textContent=entries.some(e=>e.result)?bytes(out):'—';$('saved').textContent=originals?Math.abs(Math.round((1-out/originals)*100))+'% '+(out>originals?'larger':'saved'):'—';$('saved').classList.toggle('error',out>originals);$('saved').classList.toggle('success',out<=originals)}
async function add(files){if(busy)return;const prior=entries.length;for(const file of Array.from(files)){if(entries.length>=50){status('Up to 50 images per batch.');break}if(!file.type.startsWith('image/')||file.size>50*1024*1024){status('Skipped unsupported or over 50 MB: '+file.name);continue}const e={id:++serial,file,url:URL.createObjectURL(file)};entries.push(e);render();try{const im=await decode(file);e.width=im.naturalWidth;e.height=im.naturalHeight}catch(err){e.error='Cannot decode this image.'}render()}if(config.cropTool&&prior===0&&entries.length===1&&entries[0].width)openCrop(entries[0])}
$('add').onclick=()=>$('file-input').click();$('file-input').onchange=e=>{add(e.target.files);e.target.value=''};const drop=$('drop');drop.ondragover=e=>{e.preventDefault();if(!busy)drop.classList.add('drag')};drop.ondragleave=()=>drop.classList.remove('drag');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('drag');add(e.dataTransfer.files)};document.addEventListener('paste',e=>{const f=Array.from(e.clipboardData?.files||[]);if(f.length){e.preventDefault();add(f)}});
$('sample').onclick=async()=>{const c=document.createElement('canvas');c.width=1600;c.height=1000;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,1600,1000);g.addColorStop(0,'#0e574c');g.addColorStop(1,'#f1c776');x.fillStyle=g;x.fillRect(0,0,1600,1000);for(let i=0;i<700;i++){x.fillStyle='hsla('+((i*19)%360)+',40%,50%,.20)';x.fillRect((i*107)%1600,(i*67)%1000,80,90)}x.fillStyle='white';x.font='bold 90px system-ui';x.fillText('PixelShrink',90,480);x.font='42px system-ui';x.fillText('Sample image · 1600 × 1000',90,555);if(config.removeBackground){x.fillStyle='#f4f1ec';x.fillRect(0,0,1600,1000);x.fillStyle='#245b4c';x.fillRect(550,230,500,660);x.fillStyle='#d69c42';x.fillRect(620,120,360,110);x.fillStyle='#f8e9ce';x.fillRect(610,450,380,240);x.fillStyle='#245b4c';x.font='bold 42px system-ui';x.fillText('Sample',710,570)}const b=await new Promise(r=>c.toBlob(r,'image/png'));add([new File([b],'sample-image.png',{type:'image/png'})])};
$('clear').onclick=()=>{entries.forEach(revoke);entries.length=0;selected=null;$('comparison').hidden=true;status('');render()};
function settings(){return {format:format.value,quality:+quality.value,target:+target.value,width:+$('width').value,height:+$('height').value,lock:$('lock').checked,rotate:+$('rotate').value,flipX:$('flip-x').checked,flipY:$('flip-y').checked,shrink:$('shrink').checked,removeMetadata:!!config.removeMetadata,removeBackground:bgEnabled.checked,backgroundTolerance:+bgTolerance.value}}
$('run').onclick=async()=>{const s=settings();if([s.target,s.width,s.height].some(n=>!Number.isFinite(n)||n<0||!Number.isInteger(n))){status('Use non-negative whole numbers.');return}busy=true;cancelled=false;let done=0;render();for(const e of entries){if(cancelled)break;if(!e.width)continue;e.processing=true;e.error='';if(e.outUrl)URL.revokeObjectURL(e.outUrl);e.result=null;e.outUrl=null;if(selected===e){selected=null;$('comparison').hidden=true}render();status('Processing '+(done+1)+' of '+entries.length+'…');try{e.result=await processImage(e.file,{...s,backgroundSample:e.background?.sample,backgroundTolerance:e.background?.tolerance??s.backgroundTolerance},e.crop);e.outUrl=URL.createObjectURL(e.result.blob);done++}catch(err){e.error=err.message}e.processing=false;render();await new Promise(r=>setTimeout(r,0))}busy=false;status(cancelled?'Stopped. Completed results are available.':done+' of '+entries.length+' images processed.');render();const first=entries.find(e=>e.result);if(first)compare(first,false)};
$('cancel').onclick=()=>{cancelled=true;status('Stopping after current image…')};$('download-single').onclick=()=>{const e=entries.find(e=>e.result);if(e)download(e.result.blob,filename(e))};$('zip').onclick=async()=>{const seen=new Set();const files=entries.filter(e=>e.result).map(e=>{let base=filename(e),name=base,i=1;while(seen.has(name))name=base.replace(/\.[^.]+$/,m=>'-'+(++i)+m);seen.add(name);return {name,blob:e.result.blob}});try{download(await makeZip(files),'pixelshrink-images.zip')}catch(e){status('ZIP failed: '+e.message)}};
function compare(e,scroll=true){selected=e;$('comparison').hidden=false;$('original-img').src=e.url;$('result-img').src=e.outUrl;$('compare-title').textContent=e.file.name;$('original-size').textContent='Original · '+bytes(e.file.size);$('result-size').textContent='Output · '+bytes(e.result.blob.size);if(scroll)$('comparison').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'nearest'})}
$('compare-range').oninput=e=>$('compare-stage').style.setProperty('--split',e.target.value+'%');
// Visual crop selection stays in original-image coordinates at every display size.
let cropEntry,cropDraft,drag=null;
const stage=$('crop-stage'),selection=$('crop-selection'),cropImg=$('crop-img'),cropView=$('crop-view'),cropDialog=$('crop-dialog');
function fitCrop(){if(!cropEntry||!cropDialog.open)return;const css=getComputedStyle(cropView),w=cropView.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight),h=cropView.clientHeight-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom);if(w<=0||h<=0)return;const scale=Math.min(w/cropEntry.width,h/cropEntry.height,1);stage.style.width=cropEntry.width*scale+'px';stage.style.height=cropEntry.height*scale+'px'}
new ResizeObserver(fitCrop).observe(cropView);
function showCrop(c,fields=true){cropDraft=c;if(fields)for(const k of ['x','y','w','h'])$('crop-'+k).value=c[k];selection.style.left=c.x/cropEntry.width*100+'%';selection.style.top=c.y/cropEntry.height*100+'%';selection.style.width=c.w/cropEntry.width*100+'%';selection.style.height=c.h/cropEntry.height*100+'%'}
function cropValues(){return Object.fromEntries(['x','y','w','h'].map(k=>[k,+$('crop-'+k).value]))}
function validCrop(c){return Object.values(c).every(n=>Number.isInteger(n)&&n>=0)&&c.w>0&&c.h>0&&c.x+c.w<=cropEntry.width&&c.y+c.h<=cropEntry.height}
function openCrop(e){cropEntry=e;const x=Math.floor(e.width*.08),y=Math.floor(e.height*.08),c=e.crop===null?{x:0,y:0,w:e.width,h:e.height}:e.crop||{x,y,w:e.width-2*x,h:e.height-2*y};cropImg.src=e.url;$('crop-info').textContent='Original dimensions: '+e.width+' × '+e.height+' px';$('crop-error').textContent='';drag=null;showCrop({...c});cropDialog.showModal();fitCrop();}
function point(ev){const r=cropImg.getBoundingClientRect(),clamp=(v,max)=>Math.min(max,Math.max(0,v));return {x:clamp(Math.round((ev.clientX-r.left)/r.width*cropEntry.width),cropEntry.width),y:clamp(Math.round((ev.clientY-r.top)/r.height*cropEntry.height),cropEntry.height)}}
stage.onpointerdown=ev=>{if(ev.button!==0&&ev.pointerType==='mouse')return;ev.preventDefault();stage.focus({preventScroll:true});const p=point(ev),c={...cropDraft},handle=ev.target.dataset.handle,full=c.x===0&&c.y===0&&c.w===cropEntry.width&&c.h===cropEntry.height;drag={id:ev.pointerId,p,c,mode:handle||(selection.contains(ev.target)&&!full?'move':'draw')};stage.setPointerCapture(ev.pointerId)};
stage.onpointermove=ev=>{if(!drag||ev.pointerId!==drag.id)return;const p=point(ev),{c,mode}=drag,W=cropEntry.width,H=cropEntry.height;const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));let next={...c};
 if(mode==='draw'){const x=Math.min(p.x,drag.p.x),y=Math.min(p.y,drag.p.y);next={x:Math.min(W-1,x),y:Math.min(H-1,y),w:Math.max(1,Math.abs(p.x-drag.p.x)),h:Math.max(1,Math.abs(p.y-drag.p.y))}}
 else if(mode==='move'){next.x=clamp(c.x+p.x-drag.p.x,0,W-c.w);next.y=clamp(c.y+p.y-drag.p.y,0,H-c.h)}
 else {let l=c.x,t=c.y,r=c.x+c.w,b=c.y+c.h;if(mode.includes('w'))l=clamp(l+p.x-drag.p.x,0,r-1);if(mode.includes('e'))r=clamp(r+p.x-drag.p.x,l+1,W);if(mode.includes('n'))t=clamp(t+p.y-drag.p.y,0,b-1);if(mode.includes('s'))b=clamp(b+p.y-drag.p.y,t+1,H);next={x:l,y:t,w:r-l,h:b-t}}
 showCrop(next);$('crop-error').textContent='';
};
stage.onpointerup=stage.onpointercancel=ev=>{if(drag?.id===ev.pointerId)drag=null};
stage.onkeydown=ev=>{const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[ev.key];if(!delta||!cropDraft)return;ev.preventDefault();const c={...cropDraft},step=ev.shiftKey?10:1;c.x=Math.max(0,Math.min(cropEntry.width-c.w,c.x+delta[0]*step));c.y=Math.max(0,Math.min(cropEntry.height-c.h,c.y+delta[1]*step));showCrop(c)};
for(const k of ['x','y','w','h'])$('crop-'+k).oninput=()=>{const c=cropValues();if(validCrop(c)){showCrop(c,false);$('crop-error').textContent=''}};
$('crop-apply').onclick=()=>{const c=cropValues();if(!validCrop(c)){$('crop-error').textContent='Crop must fit within original dimensions.';return}const next=c.x===0&&c.y===0&&c.w===cropEntry.width&&c.h===cropEntry.height?null:c;if(JSON.stringify(cropEntry.crop||null)!==JSON.stringify(next)&&cropEntry.result){if(cropEntry.outUrl)URL.revokeObjectURL(cropEntry.outUrl);cropEntry.outUrl=null;cropEntry.result=null;if(selected===cropEntry){selected=null;$('comparison').hidden=true}}cropEntry.crop=next;$('crop-dialog').close();render();status('Crop set. Process images to apply it.')};
$('crop-reset').onclick=()=>{showCrop({x:0,y:0,w:cropEntry.width,h:cropEntry.height});$('crop-error').textContent=''};
$('crop-close').onclick=()=>$('crop-dialog').close();
// Color sampling preview is intentionally downscaled; final processing uses full resolution.
let backgroundEntry,backgroundSample,previewSequence=0;
const originalCanvas=$('background-original'),previewCanvas=$('background-preview'),sampleTolerance=$('sample-tolerance');
function updateBackgroundPreview(){if(!backgroundEntry)return;const seq=++previewSequence;requestAnimationFrame(()=>{if(seq!==previewSequence||!$('background-dialog').open)return;const ctx=previewCanvas.getContext('2d');ctx.clearRect(0,0,previewCanvas.width,previewCanvas.height);ctx.drawImage(originalCanvas,0,0);const r=removeBackground(previewCanvas,+sampleTolerance.value,backgroundSample);$('sample-value').textContent=sampleTolerance.value+'%';$('background-feedback').textContent=r.removed===r.total?'Entire preview removed. Lower tolerance or choose a different color.':r.removed?Math.round(r.removed/r.total*100)+'% of preview pixels removed.':'No matching background pixels found.'})}
async function openBackground(e){backgroundEntry=e;backgroundSample=e.background?.sample||null;sampleTolerance.value=e.background?.tolerance??bgTolerance.value;$('sample-value').textContent=sampleTolerance.value+'%';$('background-feedback').textContent='Loading preview…';$('background-apply').disabled=true;$('background-dialog').showModal();try{const img=await decode(e.file);if(backgroundEntry!==e||!$('background-dialog').open)return;const scale=Math.min(1,640/img.naturalWidth,480/img.naturalHeight);originalCanvas.width=previewCanvas.width=Math.max(1,Math.round(img.naturalWidth*scale));originalCanvas.height=previewCanvas.height=Math.max(1,Math.round(img.naturalHeight*scale));originalCanvas.getContext('2d').drawImage(img,0,0,originalCanvas.width,originalCanvas.height);$('background-apply').disabled=false;updateBackgroundPreview()}catch(err){$('background-feedback').textContent=err.message}}
originalCanvas.onclick=ev=>{if($('background-apply').disabled)return;const r=originalCanvas.getBoundingClientRect(),x=Math.min(originalCanvas.width-1,Math.max(0,Math.floor((ev.clientX-r.left)/r.width*originalCanvas.width))),y=Math.min(originalCanvas.height-1,Math.max(0,Math.floor((ev.clientY-r.top)/r.height*originalCanvas.height))),color=[...originalCanvas.getContext('2d').getImageData(x,y,1,1).data].slice(0,3);backgroundSample={color,x:(x+.5)/originalCanvas.width,y:(y+.5)/originalCanvas.height};$('background-color').value='#'+color.map(v=>v.toString(16).padStart(2,'0')).join('');updateBackgroundPreview()};
$('background-color').oninput=()=>{const hex=$('background-color').value;backgroundSample={color:[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))};updateBackgroundPreview()};sampleTolerance.oninput=updateBackgroundPreview;$('background-auto').onclick=()=>{backgroundSample=null;updateBackgroundPreview()};
$('background-apply').onclick=()=>{backgroundEntry.background={sample:backgroundSample,tolerance:+sampleTolerance.value};$('background-dialog').close();render();status('Background selection set. Process images to apply it.')};
$('background-close').onclick=()=>$('background-dialog').close();render();

}
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register(config.root+'sw.js').catch(()=>{});

})();
