(()=>{
const SOURCES=['','Customer Provided','Selected/Purchased by Customer'];
const el=(tag,props={},...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e};
const store=()=>db.storage.from('designs');

async function shrink(file,max){
const img=await createImageBitmap(file),k=Math.min(1,max/Math.max(img.width,img.height));
const c=el('canvas',{width:Math.round(img.width*k),height:Math.round(img.height*k)}),x=c.getContext('2d');
x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
return new Promise(r=>c.toBlob(r,'image/jpeg',0.85))}

async function put(id,f,stamp){
const name=stamp+'-'+Math.random().toString(36).slice(2,8)+'.jpg';
for(const [dir,max] of [['full',2000],['thumb',320]]){
const {error}=await store().upload(dir+'/'+id+'/'+name,await shrink(f,max),{contentType:'image/jpeg'});
if(error)throw error}}
const erase=(id,names)=>run(store().remove(names.flatMap(n=>['full/'+id+'/'+n,'thumb/'+id+'/'+n])));

function tile(id,name,img,box){
const del=el('button',{textContent:'Delete',onclick:async()=>{
if(!confirm('Delete this image?'))return;
await erase(id,[name]);gallery(id,box)}});
del.style.background='var(--red)';
const input=el('input',{type:'file',accept:'image/*',hidden:true});
const rep=el('button',{textContent:'Replace',onclick:()=>input.click()});
input.onchange=async()=>{const f=input.files[0];if(!f)return;rep.disabled=true;rep.textContent='Wait…';
try{await put(id,f,name.split('-')[0]);await erase(id,[name])}catch(e){alert(e.message)}
gallery(id,box)};
return el('div',{},img,rep,del,input)}

async function gallery(id,box){
const files=await run(store().list('thumb/'+id,{limit:1000,sortBy:{column:'name',order:'asc'}}));
box.textContent=files.length?'':'No design images yet.';
if(!files.length)return;
const urls=await run(store().createSignedUrls(files.map(f=>'thumb/'+id+'/'+f.name),3600));
urls.forEach((u,i)=>{
const img=el('img',{src:u.signedUrl,alt:'Design '+(i+1)});
img.style.cssText='width:100%;aspect-ratio:1;object-fit:cover;border:2px solid var(--blue)';
if(role==='owner')img.onclick=async()=>{const f=await run(store().createSignedUrl('full/'+id+'/'+files[i].name,3600));zoom(f.signedUrl)};
box.append(role==='owner'?tile(id,files[i].name,img,box):img)})}

async function upload(id,input,msg,box){
const files=[...input.files];let done=0;input.disabled=true;
for(const f of files){
msg.textContent=`Uploading ${done+1} of ${files.length}…`;
try{
await put(id,f,Date.now());
done++}catch(e){alert(f.name+': '+e.message)}}
msg.textContent=`${done} of ${files.length} uploaded.`;input.value='';input.disabled=false;gallery(id,box)}

function zoom(url){
let s=1,x=0,y=0,gap=0;const pts=new Map();
const img=el('img',{src:url,draggable:false});
img.style.cssText='max-width:100%;max-height:100%';
const show=()=>{if(s===1){x=0;y=0}img.style.transform=`translate(${x}px,${y}px) scale(${s})`};
const scale=k=>{const n=Math.min(6,Math.max(1,s*k));x*=n/s;y*=n/s;s=n;show()};
const stage=el('div',{},img);
stage.style.cssText='flex:1;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden;touch-action:none';
stage.onpointerdown=e=>{stage.setPointerCapture(e.pointerId);pts.set(e.pointerId,e);gap=0};
stage.onpointermove=e=>{const old=pts.get(e.pointerId);if(!old)return;pts.set(e.pointerId,e);
if(pts.size===1){if(s>1){x+=e.clientX-old.clientX;y+=e.clientY-old.clientY;show()}}
else{const [a,b]=[...pts.values()],d=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);if(gap)scale(d/gap);gap=d}};
stage.onpointerup=stage.onpointercancel=e=>{pts.delete(e.pointerId);gap=0};
stage.onwheel=e=>{e.preventDefault();scale(e.deltaY<0?1.15:0.87)};
const view=el('div');
view.style.cssText='position:fixed;inset:0;z-index:99;background:#000;display:flex;flex-direction:column;padding:8px';
const bar=el('nav',{},el('button',{textContent:'Zoom +',onclick:()=>scale(1.4)}),el('button',{textContent:'Zoom −',onclick:()=>scale(1/1.4)}),el('button',{textContent:'Close ✕',onclick:()=>view.remove()}));
bar.lastChild.style.background='var(--red)';
view.append(bar,stage);document.body.append(view)}

async function panel(o,body){
body.textContent='Loading…';
const f=(await run(db.from('fabrics').select('*').eq('order_id',o.id)))[0]||{};
const own=role==='owner';
const type=el('input',{value:f.fabric_type||'',placeholder:'e.g. Satin, Chitenje'});
const colour=el('input',{value:f.colour||'',placeholder:'e.g. Royal Blue'});
const source=el('select',{},...SOURCES.map(v=>el('option',{value:v,textContent:v||'Choose source'})));
source.value=f.source||'';
const notes=el('textarea',{value:f.notes||'',placeholder:'Special instructions'});
[type,colour,source,notes].forEach(i=>i.disabled=!own);
const grid=el('div');grid.style.cssText='display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:8px 0';
body.textContent='';
body.append(el('h2',{textContent:'Fabric Details'}),el('label',{},'Fabric Type',type),el('label',{},'Fabric Colour',colour),el('label',{},'Fabric Source',source),el('label',{},'Fabric Notes',notes));
if(own){const save=el('button',{textContent:'Save fabric details'});
save.onclick=async()=>{await run(db.from('fabrics').upsert({order_id:o.id,fabric_type:type.value.trim(),colour:colour.value.trim(),source:source.value,notes:notes.value.trim()}));save.textContent='Saved ✔';setTimeout(()=>save.textContent='Save fabric details',2000)};
body.append(save)}
body.append(el('h2',{textContent:'Design Images'}));
if(own){const msg=el('div'),input=el('input',{type:'file',accept:'image/*',multiple:true,hidden:true});
input.onchange=()=>upload(o.id,input,msg,grid);
body.append(el('button',{textContent:'Upload Design Images',onclick:()=>input.click()}),input,msg)}
body.append(grid);
await gallery(o.id,grid)}

const before=draw;
draw=function(){before();
document.querySelectorAll('select[onchange^="setStatus("]').forEach(sel=>{
const o=orders.find(x=>x.id===Number(sel.getAttribute('onchange').match(/\d+/)[0]));
const body=el('div'),d=el('details',{},el('summary',{textContent:'▶ Fabric & Design Images'}),body);
d.firstChild.style.cssText='padding:10px 0;font-weight:700;color:var(--blue);cursor:pointer';
let loaded=false;
d.ontoggle=()=>{if(d.open&&!loaded){loaded=true;panel(o,body).catch(()=>{loaded=false;body.textContent='Could not load. Close and open again.'})}};
const row=sel.closest('.row');
row.querySelectorAll('button').forEach(btn=>{
if(btn.textContent!=='Delete order')return;
const remove=btn.onclick;
btn.onclick=async()=>{await remove();
const left=await run(db.from('orders').select('id').eq('id',o.id));
if(left.length)return;
const files=await run(store().list('thumb/'+o.id,{limit:1000}));
if(files.length)await erase(o.id,files.map(f=>f.name))}});
row.append(d)})};
if(db&&role&&role!=='pending')load();
})();
