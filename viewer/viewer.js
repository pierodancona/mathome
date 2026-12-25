'use strict';
const $=id=>document.getElementById(id), cv=$('canvas'), ctx=cv.getContext('2d'),
      over=$('overlay'), ink=over.getContext('2d'), fmt=n=>n.toLocaleString('en-US');
const labels=['100 rescaled modes projected onto two principal axes.',
 'First two positive modes with inverse hyperbolic sine scaling.',
 'First two positive modes with linear scaling.',
 '16 modes after adding uniform background weights, projected onto two principal axes.'];
function el(tag,cls='',str=''){
  const e=document.createElement(tag);e.className=cls;e.textContent=str;return e;
}
function btn(str,fn,cls='link'){
  const b=el('button',cls,str);b.onclick=fn;return b;
}
function press(b,on){b.setAttribute('aria-pressed',String(on))}
const note=str=>el('div','note',str);
function badge(color){const d=el('span','dot');d.style.setProperty('--c',color);return d}
function row(title,...children){
  const r=el('div','row');r.append(el('strong','',title),...children);return r;
}
function check(str,checked,change){
  const l=el('label','check'), c=el('input');c.type='checkbox';c.checked=checked;
  c.onchange=()=>change(c.checked);l.append(c,str);return l;
}
async function unpack(key){
  const s=$('bin-'+key).textContent;
  let bytes;
  if(Uint8Array.fromBase64)bytes=Uint8Array.fromBase64(s);
  else{const b=atob(s);bytes=new Uint8Array(b.length);for(let i=0;i<b.length;i++)bytes[i]=b.charCodeAt(i)}
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}
async function json(key){return JSON.parse(new TextDecoder().decode(await unpack(key)))}
let names,dirs,di,Y,pal,lower,dirLow,paths,searchOrder,ids,X,Z,loc,rx,ry,cx,cy,W,H,ratio,
    graph=1,view=0,mode='pan',zoom=1,ready=false,version=0,tab='fields',
    drag=null,region=null,regionOnly=false,inside=[],pin=-1,historyStack=[],contours=false,
    active=[],slots,groups=[],frame=0,contourTimer,overlayPaths=[],hover=-1;
let story='', pair, five, category, categoryAnchor, order, multicolour=false;
const selected=new Set(), extras=new Map();
const smallContext=$('context');
const colors=['#ff7048','#51e4c3','#faca5a','#be96ff','#60d8ff','#ff82ca','#b3dc63','#f59356'];
const onMap=t=>loc[t]>=0;
const px=i=>W*(.5+(X[i]-cx)*zoom/rx),py=i=>H*(.5-(Z[i]-cy)*zoom/ry);
const xy=(x,y)=>[cx+(x/W-.5)*rx/zoom,cy-(y/H-.5)*ry/zoom];
const mapToCanvas=([x,y])=>[W*(.5+(x-cx)*zoom/rx),H*(.5-(y-cy)*zoom/ry)];
function switchTab(name){
  tab=name;
  for(const s of ['fields','region','theorem','story']){
    $(s).hidden=s!==name;press($(s+'Tab'),s===name);
  }
  if(name==='region')regionPanel();
  if(name==='theorem'&&pin<0)$('theorem').replaceChildren(note('Click a dot or search above to read a statement and follow its proof links.'));
}
function setMode(m){
  if(drag)region=drag.previous;
  mode=m;drag=null;
  $('clearRegion').hidden=!region;
  for(const key of ['pan','circle','lasso'])press($(key),mode===key);
  cv.style.cursor=m==='pan'&&zoom>1?'grab':'crosshair';
  $('hint').textContent=m==='pan'?zoom>1?'Scroll to zoom · Drag to move · Click to inspect':'Scroll to zoom · Click to inspect':
    m==='circle'?'Drag from the centre outwards':'Draw around a group of points';
  if(ready)overlay();
}
let homeX,homeY;
function fitMap(){
  cx=homeX;cy=homeY;zoom=1;
}
function resetCamera(){
  function limits(a){
    let lo=Infinity,hi=-Infinity;
    for(const x of a){if(x<lo)lo=x;if(x>hi)hi=x}
    return [(lo+hi)/2,(hi-lo)*1.055||1];
  }
  [homeX,rx]=limits(X);[homeY,ry]=limits(Z);fitMap();
}
const coords=new Map();
async function loadGraph(){
  const v=++version, g=$('graph').selectedIndex, k=$('view').selectedIndex;
  ready=false;$('loading').hidden=false;hideTip();drag=null;
  try{
    const key=g+'-'+k;
    if(!coords.has(key))coords.set(key,Promise.all([unpack('ids'+g),unpack('xy'+key)]));
    const [a,b]=await coords.get(key);
    if(v!==version)return;
    graph=g;view=k;ids=new Uint32Array(a);X=new Float32Array(b,0,ids.length);
    Z=new Float32Array(b,4*ids.length);loc=new Int32Array(names.length).fill(-1);
    ids.forEach((t,i)=>loc[t]=i);
    $('counts').textContent=fmt(ids.length)+' in largest component · '+fmt(names.length)+' theorems total';
    // Keep the paint order independent of the order of the fields.
    order=Uint32Array.from(ids,(_,i)=>i);
    let seed=42;
    for(let i=order.length-1;i>0;i--){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const j=Math.floor((i+1)*seed/4294967296);
      [order[i],order[j]]=[order[j],order[i]];
    }
    if(graph===1&&view===0){
      const tail=order.filter(i=>Y[ids[i]]===category).sort((a,b)=>X[b]-X[a]);
      categoryAnchor=tail[Math.floor(.08*tail.length)];
    }
    resetCamera();region=null;inside=[];regionOnly=false;ready=true;setMode('pan');
    $('loading').hidden=true;$('caption').textContent=labels[k];
    tally();rebuildGroups();
    if(pin>=0)theoremPanel();
    if(tab==='region')switchTab('fields');
  }catch(e){fail(e)}
}
function fail(e){$('loading').hidden=false;$('loading').textContent='Could not open this map. Use a current browser. '+e.message;console.error(e)}
function fieldButton(label,color,n,on,fn){
  const b=btn('',fn,'field');press(b,on);b.style.setProperty('--c',color);
  b.append(badge(color),el('span','',label),el('span','number',fmt(n)));return b;
}
function rebuildGroups(){
  if(!ready)return;
  const counts=new Uint32Array(pal.length);
  for(const t of ids)counts[Y[t]]++;
  $('keys').replaceChildren(...pal.map(([label,color],j)=>
    fieldButton(label,color,counts[j],selected.has(j),()=>{
      endStory();
      if(selected.has(j))selected.delete(j);else selected.add(j);
      rebuildGroups();
    })));
  const modules=Array.from(extras.values()).sort((a,b)=>a.path.length-b.path.length);
  const fields=selected.size||modules.length?[...selected]:pal.map((_,j)=>j);
  groups=fields.map(j=>({color:pal[j][1],label:pal[j][0],list:[]}));
  const index=pal.map((_,j)=>fields.indexOf(j));
  const moduleSlot=new Int32Array(dirs.length).fill(-1);
  $('extras').replaceChildren();
  for(const o of modules){
    const j=groups.length;
    groups.push({color:o.color,label:o.path,list:[]});
    dirs.forEach((d,i)=>{if(d===o.path||d.startsWith(o.path+'.'))moduleSlot[i]=j});
    const b=fieldButton(o.path.slice(8),o.color,paths.get(o.path).n,true,()=>{
      endStory();extras.delete(o.path);rebuildGroups();
    });
    b.title='Remove '+o.path;b.append('×');$('extras').append(b);
  }
  active=[];slots=new Int16Array(ids.length).fill(-1);
  for(let i=0;i<ids.length;i++){
    const t=ids[i],s=moduleSlot[di[t]],g=s<0?index[Y[t]]:s;
    if(g>=0){active.push(i);slots[i]=g;groups[g].list.push(i)}
  }
  // Labels on the broad fields retain their total counts. Module overlays
  // report their visible contribution after nested overlays take precedence.
  for(let j=0;j<modules.length;j++){
    const b=$('extras').children[j],count=groups[fields.length+j].list.length;
    b.querySelector('.number').textContent=fmt(count);
    if(count!==paths.get(modules[j].path).n)b.title+=' · excludes separately coloured submodules';
  }
  const plain=!selected.size&&!extras.size;
  $('clear').textContent=plain?(multicolour?'Default colours':'All colours'):'Show all';
  $('context').disabled=plain;
  for(const b of $('examples').children)press(b,extras.has('Mathlib.'+b.dataset.path));
  if(tab==='region')regionPanel();
  redraw();
}
function tally(){
  for(const item of paths.values())item.n=0;
  const count=new Uint32Array(dirs.length);
  for(const t of ids)count[di[t]]++;
  dirs.forEach((d,i)=>{
    while(d.includes('.')){paths.get(d).n+=count[i];d=d.slice(0,d.lastIndexOf('.'))}
  });
}
function togglePath(path){
  endStory();
  if(extras.has(path))extras.delete(path);
  else{
    const used=new Set([...extras.values()].map(o=>o.color));
    const color=colors.find(c=>!used.has(c))||'hsl('+Math.round(extras.size*137.508%360)+' 80% 70%)';
    extras.set(path,{path,color});
  }
  $('sub').value='';$('suggest').hidden=true;$('hits').hidden=true;$('query').value='';
  switchTab('fields');rebuildGroups();
}
function clearFields(){
  endStory();
  if(!selected.size&&!extras.size)multicolour=!multicolour;
  selected.clear();extras.clear();$('sub').value='';$('suggest').hidden=true;rebuildGroups();
}
function matchingPaths(q,n){
  return Array.from(paths.values()).filter(o=>o.low.includes(q))
    .sort((a,b)=>Number(b.low===q)-Number(a.low===q)||a.path.length-b.path.length||b.n-a.n).slice(0,n);
}
function choice(o){
  const b=btn('',()=>togglePath(o.path),'entry');
  b.append(el('span','',o.path.slice(8)),el('small','',(extras.has(o.path)?'Remove overlay':'Overlay module')+' · '+fmt(o.n)+' on map'));
  return b;
}
function entry(t){
  const b=btn('',()=>selectTheorem(t,true),'entry');
  b.append(names[t],el('small','',dirs[di[t]].slice(8)+(onMap(t)?'':' · outside map')));return b;
}
function search(){
  if(!ready)return;
  const q=$('query').value.trim().toLowerCase(),out=$('hits');
  out.replaceChildren();out.hidden=!q;if(!q)return;
  const exact=[],prefix=[],other=[];
  for(const t of searchOrder){
    const n=lower[t];
    if(n===q)exact.push(t);
    else if(prefix.length<10&&n.startsWith(q))prefix.push(t);
    else if(other.length<10&&n.includes(q))other.push(t);
  }
  const modules=matchingPaths(q,4);
  const results=[...exact,...prefix,...other].slice(0,12);
  if(!results.length&&modules.length){
    for(let i=0;i<ids.length&&results.length<8;i++)if(dirLow[di[ids[i]]].includes(q))results.push(ids[i]);
  }
  out.append(...exact.map(entry),...modules.map(choice),...results.slice(exact.length).map(entry));
  if(!out.children.length)out.append(note('No matching theorem or module.'));
  out.scrollTop=0;
}
function suggest(){
  const q=$('sub').value.toLowerCase().trim(),box=$('suggest');
  box.hidden=!q;box.replaceChildren();if(!q)return;
  box.append(...matchingPaths(q,20).map(choice));
  if(!box.children.length)box.append(note('No matching module.'));
  box.scrollTop=0;
  $('fields').scrollTop=$('fields').scrollHeight;
}
function searchable(id,box,fn){
  const input=$(id),out=$(box);
  input.oninput=fn;input.onfocus=fn;
  input.onkeydown=e=>{
    if(e.key==='Escape'){out.hidden=true;input.blur();return}
    const choices=[...out.querySelectorAll('button')];if(!choices.length||out.hidden)return;
    let j=choices.findIndex(b=>b.classList.contains('active'));
    if(e.key==='Enter'){e.preventDefault();choices[Math.max(0,j)].click();input.blur()}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();j=(j+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length;
      choices.forEach((b,k)=>b.classList.toggle('active',k===j));choices[j].scrollIntoView({block:'nearest'});
    }
  };
}

// Bilinear deposition and three box-filter passes approximate a Gaussian KDE.
// Each contour threshold is a fraction of mass, never a fraction of peak height.
function density(list){
  const n=180,m=Math.max(80,Math.min(220,Math.round(n*H/W))),stride=n+1;
  let a=new Float64Array((n+1)*(m+1)),b=a.slice(),count=0;
  for(const i of list){
    const x=px(i)*n/W,y=py(i)*m/H;
    if(x<0||x>=n||y<0||y>=m)continue;
    const u=Math.floor(x),v=Math.floor(y),k=v*stride+u,dx=x-u,dy=y-v;
    a[k]+=(1-dx)*(1-dy);a[k+1]+=dx*(1-dy);
    a[k+stride]+=(1-dx)*dy;a[k+stride+1]+=dx*dy;count++;
  }
  if(!count)return [];
  for(let pass=0;pass<3;pass++){
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      let v=0;for(let l=Math.max(0,i-3);l<=Math.min(i+3,n);l++)v+=a[j*stride+l];
      b[j*stride+i]=v/7;
    }
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      let v=0;for(let l=Math.max(0,j-3);l<=Math.min(j+3,m);l++)v+=b[l*stride+i];
      a[j*stride+i]=v/7;
    }
  }
  const sorted=a.slice().sort(),sum=sorted.reduce((x,y)=>x+y,0);
  return [.85,.50].map(frac=>{
    let mass=0,k=sorted.length;
    while(k>0&&mass<sum*frac)mass+=sorted[--k];
    const t=sorted[k]*(1-1e-8),path=new Path2D();
    // Marching triangles with a consistent diagonal on the whole grid.
    function triangle(i,j,l){
      if((a[i]>=t)===(a[j]>=t)&&(a[i]>=t)===(a[l]>=t))return;
      if((a[i]>=t)===(a[j]>=t))[i,l]=[l,i];
      else if((a[i]>=t)===(a[l]>=t))[i,j]=[j,i];
      const u=i%stride,v=Math.floor(i/stride);
      const f=(t-a[i])/(a[j]-a[i]),g=(t-a[i])/(a[l]-a[i]);
      path.moveTo((u+f*(j%stride-u))*W/n,(v+f*(Math.floor(j/stride)-v))*H/m);
      path.lineTo((u+g*(l%stride-u))*W/n,(v+g*(Math.floor(l/stride)-v))*H/m);
    }
    for(let y=0;y<m;y++)for(let x=0;x<n;x++){
      const i=y*stride+x;
      triangle(i,i+1,i+stride);triangle(i+stride+1,i+1,i+stride);
    }
    return path;
  });
}
function computeContours(){
  if(!ready||!contours)return;
  const sets=selected.size||extras.size?groups:[{list:active,color:'#e6f4ff'}];
  overlayPaths=sets.map(s=>[s.color,density(s.list)]);overlay();
}
function overlay(){
  ink.clearRect(0,0,W,H);ink.save();ink.lineCap='round';
  for(const [color,paths] of overlayPaths){
    paths.forEach((p,j)=>{
      ink.globalAlpha=.82;ink.lineWidth=3.8;ink.strokeStyle='#09101a';ink.stroke(p);
      ink.globalAlpha=j?1:.94;ink.lineWidth=j?2:1.35;ink.strokeStyle=color;ink.stroke(p);
    });
  }
  ink.restore();
  drawExamples();
  if(region){
    ink.beginPath();for(const p of region)ink.lineTo(...mapToCanvas(p));ink.closePath();
    ink.fillStyle='#b8e4ff18';ink.fill('evenodd');ink.strokeStyle='#f6fbff';ink.lineWidth=1.5;
    ink.setLineDash([5,4]);ink.stroke();ink.setLineDash([]);
  }
  for(const t of [hover,pin]){
    if(t<0||!onMap(t))continue;
    const i=loc[t],x=px(i),y=py(i);
    ink.beginPath();ink.arc(x,y,t===pin?8:5,0,Math.PI*2);
    ink.strokeStyle='#050e19';ink.lineWidth=4;ink.stroke();
    ink.strokeStyle=t===pin?'#fff':pal[Y[t]][1];ink.lineWidth=1.8;ink.stroke();
    ink.fillStyle='#fff';ink.fillRect(x-1,y-1,2,2);
  }
}
function resize(){
  W=cv.clientWidth;H=cv.clientHeight;ratio=Math.min(2,window.devicePixelRatio||1);
  for(const c of [cv,over]){c.width=W*ratio;c.height=H*ratio;c.getContext('2d').setTransform(ratio,0,0,ratio,0,0)}
  if(ready)redraw();
}
function draw(){
  if(!ready||!W)return;
  ctx.clearRect(0,0,W,H);
  const x0=W*(.5-cx*zoom/rx),y0=H*(.5+cy*zoom/ry);
  ctx.strokeStyle='#182a40';ctx.lineWidth=.85;ctx.beginPath();
  ctx.moveTo(x0,0);ctx.lineTo(x0,H);ctx.moveTo(0,y0);ctx.lineTo(W,y0);ctx.stroke();
  const bx=W*zoom/rx,by=H*zoom/ry,ax=W/2-cx*bx,ay=H/2+cy*by;
  let visible=0,total=0;
  const focus=!!(selected.size||extras.size);
  $('hint').textContent=mode==='pan'?(contours?'Density contours · 50% and 85%':zoom>1?'Scroll to zoom · Drag to move · Click to inspect':'Scroll to zoom · Click to inspect'):$('hint').textContent;
  const sz=Math.min(4.5,1.04+Math.log2(Math.max(zoom,1))*.24+105/Math.sqrt(active.length+520));
  ctx.fillStyle='#8baacb';ctx.globalAlpha=.12;
  for(let i=0;i<ids.length;i++){
    const x=ax+bx*X[i],y=ay-by*Z[i];
    if(x<0||x>W||y<0||y>H)continue;
    total++;
    if(slots[i]<0&&smallContext.checked)ctx.fillRect(x-.5,y-.5,1,1);
  }
  const coloured=focus||multicolour;
  ctx.globalAlpha=contours ? .35 : (coloured ? .81 : story ? .26 : .52);
  ctx.fillStyle='#82b9e8';
  for(const i of coloured?order:active){
    if(slots[i]<0)continue;
    const x=ax+bx*X[i],y=ay-by*Z[i];
    if(x<0||x>W||y<0||y>H)continue;
    if(coloured)ctx.fillStyle=groups[slots[i]].color;
    visible++;ctx.fillRect(x-sz/2,y-sz/2,sz,sz);
  }
  if(opening()){
    ctx.globalAlpha=contours ? .42 : .82;ctx.fillStyle=pal[category][1];
    for(const i of groups[category].list)ctx.fillRect(ax+bx*X[i]-sz/2,ay-by*Z[i]-sz/2,sz,sz);
  }
  ctx.globalAlpha=1;
  $('stat').textContent=(focus?fmt(visible)+' highlighted · ':'')+fmt(total)+' in view / '+fmt(ids.length);
  $('minus').disabled=zoom===1;
  if(mode==='pan')cv.style.cursor=zoom===1?'crosshair':(drag?'grabbing':'grab');
  $('fit').textContent=zoom===1?'Fit':zoom.toFixed(zoom<10?1:0)+'×';
  overlayPaths=[];overlay();
  clearTimeout(contourTimer);
  if(contours)contourTimer=setTimeout(computeContours,75);
}
function redraw(){
  if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw()});
}
function zoomAt(s,x=W/2,y=H/2){
  if(!ready)return;
  const z=Math.min(1e8,zoom*s);
  if(z<=1+1e-10){
    if(zoom!==1){fitMap();hideTip();redraw()}
    return;
  }
  cx+=(x/W-.5)*rx*(1/zoom-1/z);cy-=(y/H-.5)*ry*(1/zoom-1/z);zoom=z;hideTip();redraw();
}
function nearest(x,y){
  let d=100,best=-1;
  for(const t of story==='jacobi'?pair:story==='semi'?five:[]){
    const i=loc[t],r=(px(i)-x)**2+(py(i)-y)**2;
    if(r<d){best=t;d=r}
  }
  if(best>=0)return best;
  for(const i of active){
    const r=(px(i)-x)**2+(py(i)-y)**2;
    if(r<d){best=ids[i];d=r}
  }
  return best;
}
function hideTip(){
  hover=-1;$('tooltip').hidden=true;if(ready)overlay();
}
function tooltip(x,y){
  hover=nearest(x,y);overlay();const b=$('tooltip');
  if(hover<0){b.hidden=true;return}
  b.hidden=false;b.replaceChildren(names[hover],el('small','',dirs[di[hover]].slice(8)));
  b.style.color=groups[slots[loc[hover]]].color;
  b.style.left=Math.max(5,Math.min(W-b.offsetWidth-5,x+15))+'px';
  b.style.top=(y>b.offsetHeight+20?y-b.offsetHeight-14:y+14)+'px';
}

// Store boundaries in map coordinates so panning and zooming preserve membership.
function inPolygon(x,y,poly){
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [u,v]=poly[i],[a,b]=poly[j];
    if((v>y)!==(b>y)&&x<u+(a-u)*(y-v)/(b-v))hit=!hit;
  }
  return hit;
}
function measure(circle=null){
  inside=[];
  const xx=region.map(p=>p[0]),yy=region.map(p=>p[1]);
  const l=Math.min(...xx),r=Math.max(...xx),b=Math.min(...yy),t=Math.max(...yy);
  for(let i=0;i<ids.length;i++){
    if(circle){
      if((px(i)-circle.x)**2+(py(i)-circle.y)**2<=circle.r**2)inside.push(i);
    }else if(X[i]>=l&&X[i]<=r&&Z[i]>=b&&Z[i]<=t&&inPolygon(X[i],Z[i],region))inside.push(i);
  }
  switchTab('region');$('region').scrollTop=0;
}
function list(parent,ts,placeholder){
  const search=el('input');search.type='search';search.placeholder=placeholder;
  search.setAttribute('aria-label',placeholder);search.spellcheck=false;
  const box=el('div'),more=btn('Show more',next);
  let rows=ts,k=0;
  function next(){
    const last=Math.min(k+35,rows.length);
    while(k<last)box.append(entry(rows[k++]));
    more.hidden=k>=rows.length;
    more.textContent='Show more · '+fmt(rows.length-k)+' remaining';
  }
  search.oninput=()=>{
    const q=search.value.toLowerCase().trim();
    rows=q?ts.filter(t=>lower[t].includes(q)||dirLow[di[t]].includes(q)):ts;
    k=0;box.replaceChildren();if(!rows.length)box.append(note('No matches.'));next();
  };
  if(ts.length>10)parent.append(search);
  parent.append(box,more);next();
}
function clearRegion(){
  drag=null;region=null;inside=[];regionOnly=false;
  $('region').replaceChildren();setMode('pan');
  if(tab==='region')switchTab('fields');
}
function regionPanel(){
  const p=$('region');p.replaceChildren();
  if(!region){
    p.append(el('h2','','What is in this area?'),note('Choose Circle or Lasso, then drag on the map. The survey includes all theorems inside the boundary, even faint or hidden points.'));
    return;
  }
  const focus=!!(selected.size||extras.size),restrict=focus&&regionOnly;
  const subset=restrict?inside.filter(i=>slots[i]>=0):inside;
  const ts=subset.map(i=>ids[i]), n=ts.length;
  p.append(row(fmt(n)+' theorem'+(n===1?'':'s'),btn('Clear region',clearRegion)));
  if(focus){
    p.append(check('Highlighted only',restrict,value=>{regionOnly=value;regionPanel()}));
    p.append(note(fmt(inside.filter(i=>slots[i]>=0).length)+' highlighted out of '+fmt(inside.length)+' enclosed.'));
  }
  if(!n){p.append(note('No matching points. Draw a different region or change the selection.'));return}
  const fields=new Uint32Array(pal.length),mods=new Map();
  for(const t of ts){
    fields[Y[t]]++;
    const d=dirs[di[t]];mods.set(d,(mods.get(d)||0)+1);
  }
  p.append(el('h3','','Fields in this region'));
  for(const j of Array.from(fields.keys()).sort((a,b)=>fields[b]-fields[a])){
    if(!fields[j])break;
    const frac=100*fields[j]/n;
    const bar=el('div','bar');bar.style.setProperty('--c',pal[j][1]);bar.style.setProperty('--w',frac+'%');
    bar.append(badge(pal[j][1]),pal[j][0],el('span','number',fmt(fields[j])+' · '+frac.toFixed(1)+'%'));p.append(bar);
  }
  if(extras.size){
    const hits=new Uint32Array(groups.length);
    for(const i of inside)if(slots[i]>=0)hits[slots[i]]++;
    p.append(el('h3','','Subfield overlays'));
    groups.forEach((g,j)=>{
      if(!extras.has(g.label))return;
      const r=el('div','bar');
      r.append(badge(g.color),el('span','',g.label.slice(8)),el('span','number',fmt(hits[j])));
      p.append(r);
    });
  }
  p.append(el('h3','','Leading modules'));
  for(const [name,count] of [...mods].sort((a,b)=>b[1]-a[1]).slice(0,6)){
    const r=el('div','bar');r.append(el('span','',name.slice(8)),el('span','number',fmt(count)));p.append(r);
  }
  p.append(el('h3','','Theorems in this region'));
  list(p,ts.sort((a,b)=>lower[a].localeCompare(lower[b])),'Filter theorems or modules');
}
let linksPromise,offsetsPromise,statementCache=new Map(),panelVersion=0,reverse=false,deep=false;
async function loadLinks(){
  const data=new Uint32Array(await unpack('links')),n=names.length;
  const ptr=data.subarray(0,n+1),col=data.subarray(n+1);
  const rev=new Uint32Array(n+1),src=new Uint32Array(col.length);
  for(const i of col)rev[i+1]++;
  for(let i=1;i<=n;i++)rev[i]+=rev[i-1];
  const next=rev.slice();
  for(let i=0;i<n;i++)for(let k=ptr[i];k<ptr[i+1];k++)src[next[col[k]]++]=i;
  return [[ptr,col],[rev,src]];
}
function related(t,[ptr,col],transitive){
  const out=Array.from(col.subarray(ptr[t],ptr[t+1]));
  if(!transitive)return out;
  const seen=new Uint8Array(names.length);
  seen[t]=1;for(const x of out)seen[x]=1;
  for(let i=0;i<out.length;i++){
    const x=out[i];
    for(let k=ptr[x];k<ptr[x+1];k++){
      const y=col[k];if(!seen[y]){out.push(y);seen[y]=1}
    }
  }
  return out;
}
async function statement(t){
  const offsets=await (offsetsPromise??=unpack('offsets').then(a=>new Uint32Array(a)));
  const k=offsets[t],block=Math.floor(k/1024);
  if(!statementCache.has(block)){
    if(statementCache.size>=10)statementCache.delete(statementCache.keys().next().value);
    statementCache.set(block,json('types'+block));
  }
  return (await statementCache.get(block))[k%1024];
}
function selectTheorem(t,centre=true,back=false){
  if(t<0||!ready)return;
  $('hits').hidden=true;$('query').value='';hideTip();
  if(!back&&pin>=0&&pin!==t)historyStack.push(pin);
  pin=t;const i=loc[t];
  if(zoom>1&&i>=0&&centre&&(px(i)<14||px(i)>W-14||py(i)<14||py(i)>H-14)){
    cx=X[i];cy=Z[i];
  }
  switchTab('theorem');theoremPanel();redraw();
}
async function theoremPanel(){
  const t=pin,v=++panelVersion,p=$('theorem');p.replaceChildren();p.scrollTop=0;
  const back=btn('‹ Back',()=>selectTheorem(historyStack.pop(),true,true));back.disabled=!historyStack.length;
  const close=btn('Unpin',()=>{pin=-1;historyStack=[];panelVersion++;overlay();switchTab('fields')});
  p.append(row(pal[Y[t]][0],back,close));
  const title=el('div','name',names[t]);title.style.color=pal[Y[t]][1];
  p.append(title,note(dirs[di[t]]));
  if(!onMap(t))p.append(note('Outside the largest component of this map. Its proof links are still available.'));
  else p.append(btn('Centre and zoom',()=>{cx=X[loc[t]];cy=Z[loc[t]];zoom=Math.max(zoom,5);redraw()}));
  const type=el('pre','','Loading statement…'),bottom=el('div');
  const expand=btn('Expand',()=>{
    $('fullName').textContent=names[t];$('fullType').textContent=type.textContent;$('detail').showModal();
  });
  p.append(row('Lean statement',expand),type,bottom);
  try{
    const [text,links]=await Promise.all([statement(t),linksPromise??=loadLinks()]);
    if(v!==panelVersion)return;type.textContent=text;
    function showLinks(){
      const sets=links.map(pair=>related(t,pair,deep));
      const buttons=el('div','links');
      for(const [j,label] of ['Premises','Applications'].entries()){
        const b=btn(label+' · '+fmt(sets[j].length),()=>{reverse=!!j;showLinks()},'');
        press(b,!!j===reverse);buttons.append(b);
      }
      bottom.replaceChildren(buttons,check('All levels',deep,q=>{deep=q;showLinks()}));
      const which=reverse?'Theorems using this result':'Results used by this proof';
      bottom.append(note(which+(deep?', including indirect links.':' directly.')));
      const ts=sets[Number(reverse)];
      if(!ts.length)bottom.append(note('No such links in this extraction.'));
      else list(bottom,ts,'Filter links by name or module');
    }
    showLinks();
  }catch(e){type.textContent='Could not load the statement or links.';console.error(e)}
}
function eventPoint(e){
  const r=cv.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];
}
cv.onwheel=e=>{e.preventDefault();if(drag)return;zoomAt(Math.exp(-e.deltaY*.0025),...eventPoint(e))};
cv.onpointerdown=e=>{
  if(!ready||e.button!==0||drag)return;
  cv.setPointerCapture(e.pointerId);hideTip();const [x,y]=eventPoint(e);
  drag={x,y,cx,cy,id:e.pointerId,previous:region};
  if(mode==='pan')cv.style.cursor=zoom>1?'grabbing':'crosshair';else region=[xy(x,y)];
};
cv.onpointermove=e=>{
  if(!ready)return;
  const [x,y]=eventPoint(e);
  if(!drag){if(mode==='pan')tooltip(x,y);return}
  if(e.pointerId!==drag.id)return;
  const dx=x-drag.x,dy=y-drag.y;
  if(mode==='pan'){
    if(zoom===1)return;
    cx=drag.cx-dx*rx/W/zoom;cy=drag.cy+dy*ry/H/zoom;redraw();return;
  }
  if(mode==='circle'){
    const r=Math.hypot(dx,dy);drag.circle={x:drag.x,y:drag.y,r};
    region=Array.from({length:144},(_,k)=>{
      const a=k*Math.PI/72;return xy(drag.x+r*Math.cos(a),drag.y+r*Math.sin(a));
    });
  }else{
    const [u,v]=mapToCanvas(region[region.length-1]);
    if(Math.hypot(x-u,y-v)>2)region.push(xy(x,y));
  }
  overlay();
};
cv.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const [x,y]=eventPoint(e),d=drag;drag=null;
  if(mode==='pan'){
    cv.style.cursor=zoom>1?'grab':'crosshair';
    if(Math.hypot(d.x-x,d.y-y)<4){const t=nearest(x,y);if(t>=0)selectTheorem(t,false)}
  }else{
    if(region.length>=3)measure(d.circle);else region=d.previous;
    setMode('pan');
  }
};
cv.onpointercancel=()=>{if(drag)region=drag.previous;setMode('pan')};
cv.onpointerleave=hideTip;
function reset(){
  if(!ready)return;
  endStory();multicolour=false;$('advanced').open=false;
  drag=null;hover=-1;$('tooltip').hidden=true;
  clearTimeout(contourTimer);
  for(const id of ['theorem','region','hits','suggest'])$(id).replaceChildren();
  selected.clear();extras.clear();pin=-1;historyStack=[];deep=false;reverse=false;panelVersion++;
  region=null;inside=[];regionOnly=false;contours=false;overlayPaths=[];press($('contour'),false);
  $('query').value='';$('hits').hidden=true;$('sub').value='';$('suggest').hidden=true;$('context').checked=true;
  fitMap();setMode('pan');switchTab('fields');$('fields').scrollTop=0;rebuildGroups();
}
async function start(){
  [names,dirs,di,Y,pal]=await json('meta');
  category=pal.findIndex(([label])=>label==='Category theory');
  pal[category][1]='#ff835c';
  pair=['jacobiTheta₂_functional_equation',"fourier_gaussian_pi'"].map(s=>names.indexOf(s));
  five=['IsOpen.upperSemicontinuous_indicator','IsClosed.upperSemicontinuous_indicator',
        'UpperSemicontinuous.upperSemicontinuousOn','UpperSemicontinuous.upperSemicontinuousAt',
        'UpperSemicontinuous.upperSemicontinuousWithinAt'].map(s=>names.indexOf(s));
  lower=names.map(s=>s.toLowerCase());dirLow=dirs.map(s=>s.toLowerCase());
  paths=new Map();
  for(let d of dirs)while(d.includes('.')){
    if(!paths.has(d))paths.set(d,{path:d,low:d.toLowerCase(),n:0});
    d=d.slice(0,d.lastIndexOf('.'));
  }
  searchOrder=names.map((_,j)=>j).sort((a,b)=>names[a].length-names[b].length);
  for(const name of ['fields','region','theorem','story'])$(name+'Tab').onclick=()=>switchTab(name);
  for(const m of ['pan','circle','lasso'])$(m).onclick=()=>{setMode(m);if(m!=='pan')switchTab('region')};
  $('contour').onclick=()=>{contours=!contours;press($('contour'),contours);redraw()};
  $('context').onchange=redraw;$('clear').onclick=clearFields;
  $('fit').onclick=()=>{if(ready){fitMap();redraw()}};
  $('clearRegion').onclick=clearRegion;
  $('minus').onclick=()=>zoomAt(1/1.65);$('plus').onclick=()=>zoomAt(1.65);
  $('reset').onclick=reset;
  $('graph').onchange=$('view').onchange=()=>{
    $('advanced').open=false;endStory();loadGraph();
  };
  searchable('query','hits',search);searchable('sub','suggest',suggest);
  for(const b of $('examples').children)b.onclick=()=>togglePath('Mathlib.'+b.dataset.path);
  $('credits').onclick=()=>{
    const d=$('licences');
    d.querySelectorAll('details').forEach(section=>section.open=false);
    d.showModal();d.scrollTop=0;
  };
  $('fold').onclick=()=>$('detail').close();
  $('help').onclick=()=>$('guide').showModal();$('close').onclick=()=>$('guide').close();
  for(const b of $('trials').children)b.onclick=()=>openStory(b.id).catch(fail);
  document.addEventListener('pointerdown',e=>{
    if(!$('advanced').contains(e.target))$('advanced').open=false;
    if(!$('finder').contains(e.target))$('hits').hidden=true;
    if(!$('subfind').contains(e.target))$('suggest').hidden=true;
  });
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||$('guide').open||$('detail').open||$('licences').open||e.target.tagName==='INPUT')return;
    if($('advanced').open){$('advanced').open=false;return}
    if(tab==='story'){reset();return}
    if(region||mode!=='pan'){clearRegion();return}
    setMode('pan');hideTip();pin=-1;historyStack=[];panelVersion++;overlay();switchTab('fields');
  });
  new ResizeObserver(resize).observe($('plane'));
  resize();switchTab('fields');await loadGraph();
}

function opening(){
  return graph===1&&view===0&&!story&&!multicolour&&!selected.size&&!extras.size;
}
function drawExamples(){
  if(!ready)return;
  ink.save();
  ink.font='500 '+(W<500?11:13)+'px Avenir, sans-serif';
  ink.textBaseline='middle';
  function mark(x,y,dx,dy,label,color,r=6){
    if(x<0||x>W||y<0||y>H)return;
    ink.lineWidth=1.4;ink.strokeStyle=color;
    ink.beginPath();ink.arc(x,y,r,0,Math.PI*2);ink.stroke();
    if(!label)return;
    const w=ink.measureText(label).width+14;
    const a=Math.max(2,Math.min(W-w-2,x+dx-(dx<0?w:0)));
    const b=Math.max(13,Math.min(H-13,y+dy));
    ink.lineWidth=1;ink.beginPath();ink.moveTo(x,y);ink.lineTo(dx<0?a+w:a,b);ink.stroke();
    ink.fillStyle='#0c192bf5';ink.beginPath();ink.roundRect(a,b-11,w,22,5);ink.fill();
    ink.fillStyle=color;ink.fillText(label,a+7,b);
  }
  if(opening()&&zoom===1){
    const i=loc[five[0]];
    mark(px(i),py(i),22,19,'Upper semicontinuity','#eaf4ff',9);
    const x=px(categoryAnchor),y=py(categoryAnchor);
    mark(x,y,-14,-H*.19,'Category theory',pal[category][1],0);
  }
  if(story==='elliptic'){
    const [x]=mapToCanvas([0,0]);
    ink.setLineDash([5,5]);ink.strokeStyle='#e2edfbaf';ink.beginPath();
    ink.moveTo(x,0);ink.lineTo(x,H);ink.stroke();
    ink.fillStyle='#e2edfb';ink.fillText('0',x+6,15);
  }
  if(story==='jacobi'){
    pair.forEach((t,j)=>{
      const i=loc[t];
      mark(px(i),py(i),j?20:-20,j?30:-30,j?'Gaussian':'Jacobi',j?'#ffac72':'#74f3d9');
    });
  }
  if(story==='semi'){
    if(zoom<80){
      const i=loc[five[0]];
      mark(px(i),py(i),25,20,'Five theorems','#8af1dc',10);
    }else{
      const offsets=[[26,0],[22,25],[-48,-18],[-38,26],[18,-32]];
      five.forEach((t,j)=>{
        const i=loc[t];mark(px(i),py(i),...offsets[j],String(j+1),'#8af1dc',4);
      });
    }
  }
  ink.restore();
}
function magnify(ts){
  const bounds=a=>{
    const v=ts.map(t=>a[loc[t]]),l=Math.min(...v),r=Math.max(...v);
    return [(l+r)/2,r-l];
  };
  const [x,dx]=bounds(X),[y,dy]=bounds(Z);
  cx=x;cy=y;zoom=Math.max(1,Math.min((W<500 ? .34 : .5)*rx/dx,.55*ry/dy));
  hideTip();redraw();
}
function endStory(){
  if(!story)return;
  story='';$('storyTab').hidden=true;$('story').replaceChildren();
  for(const b of $('trials').children)press(b,false);
  if(tab==='story')switchTab('fields');
}
const para=s=>el('p','',s);
function grid(headers,rows){
  const table=el('table');
  for(const [i,values] of [headers,...rows].entries()){
    const tr=el('tr');
    values.forEach((value,k)=>{
      const c=el(i&&k?'td':'th');c.append(value);tr.append(c);
    });
    if(!i)table.createTHead().append(tr);
    else (table.tBodies[0]||table.createTBody()).append(tr);
  }
  return table;
}
function disclosure(label,...children){
  const d=el('details');d.append(el('summary','',label),...children);return d;
}
function proof(t,label){
  const b=btn(label,()=>selectTheorem(t),'link');
  b.title=names[t];return b;
}
async function openStory(key){
  if(!ready)return;
  reset();
  $('graph').selectedIndex=key==='jacobi'?2:1;$('view').selectedIndex=0;
  const loading=loadGraph(),v=version;
  await loading;
  if(!ready||version!==v)return;
  story=key;
  for(const b of $('trials').children)press(b,b.id===key);
  $('storyTab').hidden=false;switchTab('story');
  const p=$('story'),body=el('div');
  p.replaceChildren(row($(key).querySelector('strong').textContent,btn('Close ×',reset)),body);
  p.scrollTop=0;body.append(note('Reading the proof index…'));
  if(key==='elliptic'){
    for(const [path,color] of [['Mathlib.AlgebraicGeometry','#4bdb9e'],
        ['Mathlib.AlgebraicGeometry.EllipticCurve','#ff844b']])extras.set(path,{path,color});
    rebuildGroups();
  }
  redraw();
  // Build into a separate element so a late result cannot overwrite another example.
  const links=await (linksPromise??=loadLinks());
  if(v!==version||story!==key)return;
  body.replaceChildren();
  if(key==='jacobi')jacobiExample(body,links);
  if(key==='semi')await semiExample(body,links);
  if(key==='elliptic')ellipticExample(body,links);
}
function jacobiExample(p,[forward,[freq]]){
  const [j,f]=pair;
  const a=related(j,forward,false),b=related(f,forward,false);
  const rare=t=>freq[t+1]-freq[t]<78;
  const common=a.filter(t=>b.includes(t)).sort((u,v)=>names[u].localeCompare(names[v]));
  const kept=common.filter(rare);
  const distance=i=>(X[i]-X[loc[j]])**2+(Z[i]-Z[loc[j]])**2;
  const d=distance(loc[f]);
  let closer=0;
  for(let i=0;i<ids.length;i++)if(i!==loc[j]&&distance(i)<d)closer++;
  const ordinal=n=>fmt(n)+([11,12,13].includes(n%100)?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th'));
  p.append(para('Which proof is closest to Jacobi’s transformation formula? By cosine similarity of the premise lists, the Gaussian comes first. On the map, it is Jacobi’s '+ordinal(closer+1)+' nearest neighbour.'),
    note(fmt(closer)+' points are closer in Euclidean distance. We use both principal coordinates before scaling the axes to fit the screen.'),
    btn('Zoom to the pair',()=>magnify(pair)),row('Inspect the proofs',proof(j,'Jacobi'),proof(f,'Gaussian')));
  const counts=(label,x,y,z)=>[label,x,y,z,(z/Math.sqrt(x*y)).toFixed(3)];
  p.append(grid(['Premises','Jacobi','Gaussian','Shared','Cosine'],[
    counts('All',a.length,b.length,common.length),
    counts('Filtered',a.filter(rare).length,b.filter(rare).length,kept.length)]),
    para('Omit the 1,535 results cited in at least 78 proofs. A single shared premise survives.'),
    proof(kept[0],'i² = −1  ·  '+names[kept[0]]),
    note('This filter applies only to the comparison. The map stays fixed.'));
  const dlist=disclosure('Inspect all '+common.length+' shared premises');
  list(dlist,common,'Filter shared premises');p.append(dlist);
  const via=a.find(t=>related(t,forward,false).includes(f));
  p.append(disclosure('How are the proofs connected?',
    note('Jacobi’s proof uses the following result, whose proof uses the Fourier transform of the Gaussian.'),
    entry(via)));
}
async function semiExample(p,[forward,reverseLinks]){
  const mode=new Float32Array(await unpack('xy1-2'),0,ids.length);
  const mass=five.reduce((s,t)=>s+mode[loc[t]]**2,0)/mode.reduce((s,x)=>s+x*x,0);
  const uses=new Set(five.flatMap(t=>related(t,reverseLinks,false)));
  const internal=[],crossing=[];
  for(const t of uses){
    const premises=related(t,forward,false);
    if(premises.some(i=>!five.includes(i)))crossing.push(t);
    else if(premises.length>1)internal.push(t);
  }
  const bridge=crossing[0];
  p.append(para('These five theorems carry '+(100*mass).toFixed(4)+'% of the squared norm of the first positive Laplacian mode. They almost coincide on the full map.'),
    btn('Zoom to the five',()=>magnify(five)),
    el('h3','','One proof connects them to the rest'),
    note('This lemma in the proof of the Vitali–Carathéodory theorem cites one of the five and 65 other results.'),
    entry(bridge),el('h3','','The five theorems'));
  five.forEach((t,j)=>{
    const link=btn('',()=>selectTheorem(t),'entry numbered');
    link.append(el('span','',String(j+1)),el('span','',names[t]));p.append(link);
  });
  p.append(note('Lean generated the six proofs linking the five by duality.'),
    disclosure('Inspect the six internal proofs',...internal.map(entry)));
}
function ellipticExample(p,[forward]){
  const rows=[groups[1],groups[0]].map(({list,color},j)=>{
    const label=el('span');label.append(badge(color),j?'Other algebraic geometry':'Elliptic curves');
    const left=list.filter(i=>X[i]<0).length;
    const cites=list.filter(i=>related(ids[i],forward,false).some(t=>Y[t]===category)).length;
    return [label,fmt(left),fmt(list.length-left),fmt(list.length),fmt(cites)];
  });
  p.append(para('Most results on elliptic curves lie to the left. Almost all the rest of algebraic geometry lies to the right.'),
    grid(['','Left','Right','Total'],rows.map(r=>r.slice(0,4))),
    note('The dashed line marks zero on the first principal axis. It has no mathematical significance of its own.'),
    el('h3','','A clue in the proofs'),
    para('Of the '+rows[0][3]+' theorems on elliptic curves, '+(rows[0][4]==='0'?'none':rows[0][4])+' cite a theorem from CategoryTheory directly. Of the other '+rows[1][3]+', '+rows[1][4]+' do.'),
    para('Does the split reflect two ways of doing algebraic geometry, or the way mathlib’s authors chose to formalize it?'));
}
start().catch(fail);
