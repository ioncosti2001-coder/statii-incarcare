'use strict';
/* Stații Încărcare — Google Maps JS, vanilla. Data: data/stations.json (group) + data/bfe.json (open data layer). */
const $=s=>document.querySelector(s);
const NIGHT_STYLE=[
  {elementType:'geometry',stylers:[{color:'#0f1218'}]},{elementType:'labels.text.stroke',stylers:[{color:'#0f1218'}]},{elementType:'labels.text.fill',stylers:[{color:'#8b93a2'}]},
  {featureType:'administrative',elementType:'geometry',stylers:[{color:'#2a3140'}]},{featureType:'administrative.locality',elementType:'labels.text.fill',stylers:[{color:'#c9d0dc'}]},
  {featureType:'poi',stylers:[{visibility:'off'}]},{featureType:'poi.park',elementType:'geometry',stylers:[{visibility:'on'},{color:'#132016'}]},{featureType:'poi.park',elementType:'labels',stylers:[{visibility:'off'}]},
  {featureType:'road',elementType:'geometry',stylers:[{color:'#2a3140'}]},{featureType:'road',elementType:'geometry.stroke',stylers:[{color:'#0f1218'}]},{featureType:'road',elementType:'labels.text.fill',stylers:[{color:'#9aa3b2'}]},
  {featureType:'road.highway',elementType:'geometry',stylers:[{color:'#3a4254'}]},{featureType:'road.highway',elementType:'labels.text.fill',stylers:[{color:'#c9d0dc'}]},
  {featureType:'transit',stylers:[{visibility:'off'}]},{featureType:'water',elementType:'geometry',stylers:[{color:'#0a1a28'}]},{featureType:'water',elementType:'labels.text.fill',stylers:[{color:'#4a6a80'}]}];
const COLORS={'Electra':'#19D3B0','EF1':'#FF7A59','Swisscharge':'#4DA3FF','Move':'#B58CFF','Migrol':'#FFD23F','Gofast':'#FF4D8D','Energie360':'#7BE04D','Be Charge':'#FFA630','Tesla':'#E5484D','Ionity':'#C3CAD6','Fastned':'#C7F464','Lidl':'#5B7DB1','Altele':'#8A93A3'};
const ORDER=['Electra','EF1','Swisscharge','Move','Migrol','Gofast','Energie360','Be Charge','Tesla','Ionity','Fastned','Lidl','Altele'];
const ST={works:['Funcționează','ok','#3DDC84'],started:['Pornit la cerere','warn','#FFB020'],problem:['Probleme raportate','bad','#FF6B6B'],untried:['Doar menționată','','#6E7681']};
const col=n=>COLORS[n]||COLORS.Altele;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss');
const svgUrl=s=>'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(s);
const state={group:[],open:[],nets:new Set(),off:new Set(),fast:false,showG:true,showO:true,tab:'G',me:null,sel:null,sheet:'half'};
let gmap=null,clusterer=null,gMarkers=[],oMarkers=[],meMarker=null,meCircle=null;

function daysAgo(s){ if(!s) return null; const d=new Date(s.replace(' ','T')); return (Date.now()-d.getTime())/864e5; }
function agoTxt(s){ const d=daysAgo(s); if(d==null) return ''; if(d<1/24) return 'acum câteva minute'; if(d<1) return 'acum '+Math.round(d*24)+' h'; if(d<2) return 'ieri'; return 'acum '+Math.round(d)+' zile'; }
function recent(s){ const d=daysAgo(s.last_confirmed); return d!=null&&d<=7; }
function km(m){ return m<950?Math.round(m/10)*10+' m':(m/1000).toFixed(m<10000?1:0)+' km'; }
function dist(a,b,c,d){ const R=6371000,p=Math.PI/180,x=Math.sin((c-a)*p/2)**2+Math.cos(a*p)*Math.cos(c*p)*Math.sin((d-b)*p/2)**2; return 2*R*Math.asin(Math.sqrt(x)); }
function ref(){ if(state.me) return state.me; if(gmap){const c=gmap.getCenter(); return {lat:c.lat(),lng:c.lng()};} return {lat:47.3769,lng:8.5417}; }

/* ---------- map ---------- */
function loadGoogle(key){ return new Promise((res,rej)=>{ if(window.google&&google.maps) return res();
  const t=setTimeout(()=>rej(new Error('timeout')),15000); window.__gm=()=>{clearTimeout(t);res()};
  const s=document.createElement('script'); s.async=true; s.onerror=()=>{clearTimeout(t);rej(new Error('script'))};
  s.src='https://maps.googleapis.com/maps/api/js?key='+encodeURIComponent(key)+'&v=weekly&loading=async&callback=__gm&language=ro'; document.head.appendChild(s); }); }
function groupIcon(s){
  const c=col(s.network), sc=(ST[s.status]||ST.untried)[2];
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="46" height="56" viewBox="0 0 46 56"><defs><filter id="f" x="-30%" y="-20%" width="160%" height="150%"><feDropShadow dx="0" dy="2" stdDeviation="2.2" flood-color="#000" flood-opacity=".55"/></filter></defs>'+
  '<path filter="url(#f)" d="M23 53C23 53 5 34.5 5 21.5C5 11.3 13 3.5 23 3.5S41 11.3 41 21.5C41 34.5 23 53 23 53Z" fill="'+c+'" stroke="#fff" stroke-width="2.6"/>'+
  '<path d="M25.6 10.5L14.5 25h7l-2 11.5L31 21.5h-7z" fill="#0B0D12"/>'+
  '<circle cx="37" cy="9" r="6.2" fill="'+sc+'" stroke="#0B0D12" stroke-width="2.4"/></svg>';
  return {url:svgUrl(svg),scaledSize:new google.maps.Size(40,48.7),anchor:new google.maps.Point(20,47)};
}
function openIcon(net){ const c=col(net); const svg='<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><circle cx="10" cy="10" r="7" fill="'+c+'" fill-opacity=".92" stroke="#0B0D12" stroke-width="2"/><path d="M10.8 5.5L7 10.6h2.5L8.8 14.5l3.9-5.2h-2.6z" fill="#0B0D12"/></svg>'; return {url:svgUrl(svg),scaledSize:new google.maps.Size(20,20),anchor:new google.maps.Point(10,10)}; }
const clusterRenderer={render:({count,position})=>{ const r=count<50?17:count<200?21:26;
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+(r*2+8)+'" height="'+(r*2+8)+'"><circle cx="'+(r+4)+'" cy="'+(r+4)+'" r="'+(r+3)+'" fill="#0E8F5E" fill-opacity=".2"/><circle cx="'+(r+4)+'" cy="'+(r+4)+'" r="'+r+'" fill="#ffffff" stroke="#0E8F5E" stroke-width="2"/><text x="50%" y="52%" text-anchor="middle" dominant-baseline="middle" font-family="Inter,Arial,sans-serif" font-weight="700" font-size="'+(r>20?14:13)+'" fill="#17202B">'+count+'</text></svg>';
  return new google.maps.Marker({position,icon:{url:svgUrl(svg),scaledSize:new google.maps.Size(r*2+8,r*2+8),anchor:new google.maps.Point(r+4,r+4)},zIndex:100+count}); }};

function buildMarkers(){
  gMarkers=state.group.map(s=>{ const m=new google.maps.Marker({position:{lat:s.lat,lng:s.lng},icon:groupIcon(s),zIndex:100000+(s.status==='works'?1000:0)+Math.min(s.started_ok,500),title:s.name,optimized:false}); m.addListener('click',()=>select(s,true)); m._s=s; return m; });
  oMarkers=state.open.map(o=>{ const m=new google.maps.Marker({position:{lat:o.lat,lng:o.lng},icon:openIcon(o.network),title:o.name,optimized:true}); m.addListener('click',()=>select(o,true)); m._s=o; return m; });
  clusterer=new markerClusterer.MarkerClusterer({map:gmap,markers:[],renderer:clusterRenderer,algorithmOptions:{radius:70,maxZoom:13}});
}
function visible(s){ return !state.off.has(s.network)&&(!state.fast||s.kw>=50); }
function refresh(){
  if(!gmap) { renderList(); return; }
  const g=state.showG?gMarkers.filter(m=>visible(m._s)):[]; gMarkers.forEach(m=>m.setMap(null)); g.forEach(m=>m.setMap(gmap));
  clusterer.clearMarkers(true); if(state.showO) clusterer.addMarkers(oMarkers.filter(m=>visible(m._s)),true); clusterer.render();
  renderList(); updateCount();
}
function updateCount(){ const g=state.showG?state.group.filter(visible).length:0, o=state.showO?state.open.filter(visible).length:0; $('#count').textContent=g+' grup'+(state.showO?' · '+o+' rețea':''); }

/* ---------- chips ---------- */
function buildChips(){
  const cnt={}; [...state.group,...state.open].forEach(s=>cnt[s.network]=(cnt[s.network]||0)+1);
  const gcnt={}; state.group.forEach(s=>gcnt[s.network]=(gcnt[s.network]||0)+1);
  const nets=ORDER.filter(n=>cnt[n]);
  const el=$('#chips'); el.innerHTML='';
  const fast=document.createElement('button'); fast.className='chip fast'; fast.innerHTML='⚡ Rapide ≥50 kW'; fast.onclick=()=>{state.fast=!state.fast; fast.classList.toggle('on',state.fast); refresh();}; el.appendChild(fast);
  const all=document.createElement('button'); all.className='chip all'; all.textContent='Toate'; all.onclick=()=>{state.off.clear(); syncChips(); refresh();}; el.appendChild(all);
  nets.forEach(n=>{ const b=document.createElement('button'); b.className='chip'; b.dataset.n=n; b.style.setProperty('--c',col(n)); b.innerHTML='<i></i>'+esc(n)+' <em>'+(gcnt[n]||0)+(cnt[n]-(gcnt[n]||0)?'+'+(cnt[n]-(gcnt[n]||0)):'')+'</em>';
    b.onclick=()=>{ // tap = show only this network (or toggle when already filtered)
      if(state.off.size===0){ nets.forEach(x=>{ if(x!==n) state.off.add(x); }); } else if(state.off.has(n)) state.off.delete(n); else state.off.add(n);
      if(state.off.size===nets.length) state.off.clear(); syncChips(); refresh(); };
    el.appendChild(b); });
  syncChips();
}
function syncChips(){ document.querySelectorAll('.chip[data-n]').forEach(b=>b.classList.toggle('off',state.off.has(b.dataset.n))); }

/* ---------- list ---------- */
function rowHtml(s,isGroup,d){
  const st=ST[s.status]||ST.untried;
  const badges=isGroup?((recent(s)?'<span class="badge ok">Confirmat recent</span>':'')+'<span class="badge '+st[1]+'">'+st[0]+'</span>'):'<span class="badge">'+(s.kw?s.kw+' kW':'')+'</span>';
  return '<button class="row" data-id="'+esc(s.id)+'"><span class="dot'+(isGroup?'':' sm')+'" style="--c:'+col(s.network)+(isGroup?';--sc:'+st[2]:'')+'">⚡'+(isGroup?'<span class="st"></span>':'')+'</span><span class="t"><b>'+esc(s.name)+'</b><small>'+esc(s.network)+' · '+esc(s.address||'')+'</small><small>'+badges+'</small></span><span class="d">'+km(d)+'</span></button>';
}
function renderList(){
  const r=ref(); const isG=state.tab==='G';
  let src=isG?state.group:state.open; src=src.filter(visible);
  const withD=src.map(s=>[s,dist(r.lat,r.lng,s.lat,s.lng)]).sort((a,b)=>a[1]-b[1]);
  const lim=isG?withD:withD.slice(0,80);
  $('#list').innerHTML=lim.length?lim.map(([s,d])=>rowHtml(s,isG,d)).join(''):'<div class="empty">Nicio stație cu filtrele alese.</div>';
  $('#sum').textContent=(isG?'Stațiile grupului':'Rețea deschisă (cele mai apropiate '+lim.length+')')+' · sortate după distanță '+(state.me?'de la locația ta':'față de centrul hărții');
  $('#list').querySelectorAll('.row').forEach(b=>b.onclick=()=>{ const s=(isG?state.group:state.open).find(x=>x.id===b.dataset.id); select(s,true); });
}
function setTab(t){ state.tab=t; $('#tabG').classList.toggle('on',t==='G'); $('#tabO').classList.toggle('on',t==='O'); renderList(); }

/* ---------- detail ---------- */
function navLinks(s){ const ll=s.lat+','+s.lng; return {g:'https://www.google.com/maps/dir/?api=1&destination='+ll+'&travelmode=driving',w:'https://waze.com/ul?ll='+ll+'&navigate=yes'}; }
function select(s,pan){
  state.sel=s; const isG=s.id.startsWith('s'); const n=navLinks(s); const st=ST[s.status]||ST.untried;
  let h='<button class="x" aria-label="Închide">✕</button><div><span class="netpill" style="--c:'+col(s.network)+'"><i></i>'+esc(s.network)+'</span>'+(isG?'<span class="badge">★ Stație din grup</span>':'<span class="badge">Rețea deschisă · '+esc(s.src==='OSM'?'OSM':'BFE')+'</span>')+'</div>';
  h+='<h2>'+esc(s.name)+'</h2><div class="addr">'+esc(s.address||'')+'</div>';
  if(isG){
    h+='<div>'+(recent(s)?'<span class="badge ok">Confirmat recent</span>':'')+'<span class="badge '+st[1]+'">'+st[0]+'</span></div>';
    h+='<div class="kv"><div><small>Pornit cu succes</small><b>'+s.started_ok+'×'+(s.started_probable?' <small style="display:inline;text-transform:none;letter-spacing:0">(+'+s.started_probable+' probabil)</small>':'')+'</b></div><div><small>Eșuat / probleme</small><b>'+s.failed+'×</b></div>'
      +'<div><small>Ultima confirmare</small><b>'+(s.last_confirmed?esc(agoTxt(s.last_confirmed)):'–')+'</b></div><div><small>Ultima pornire</small><b>'+(s.last_started?esc(agoTxt(s.last_started)):'–')+'</b></div>'
      +(s.kw?'<div><small>Putere</small><b>'+s.kw+' kW'+(s.dc?' · DC':'')+'</b></div>':'')+(s.n_points?'<div><small>Puncte</small><b>'+s.n_points+'</b></div>':'')+'</div>';
    if(s.last_confirmed) h+='<div class="addr">Data ultimei confirmări: '+esc(s.last_confirmed)+'</div>';
    if(s.precision==='approx'||s.precision==='uncertain') h+='<div class="warn-note">'+(s.precision==='uncertain'?'Poziție nesigură':'Poziție aproximativă')+' – determinată din adresa scrisă în chat. Verifică la fața locului.</div>';
    if(s.outside_ch) h+='<div class="warn-note">Stație în afara Elveției.</div>';
    if(s.note) h+='<div class="warn-note">'+esc(s.note)+'</div>';
  } else {
    h+='<div class="kv">'+(s.kw?'<div><small>Putere max.</small><b>'+s.kw+' kW'+(s.dc?' · DC':'')+'</b></div>':'')+'<div><small>Puncte</small><b>'+(s.n||1)+'</b></div></div><div class="addr">Date deschise – nu e confirmată de grup.</div>';
  }
  h+='<div class="actions"><a class="nav" href="'+n.g+'" target="_blank" rel="noopener">➤ Navighează</a><a class="waze" href="'+n.w+'" target="_blank" rel="noopener">Waze</a></div>';
  const d=$('#detail'); d.innerHTML=h; d.hidden=false; d.querySelector('.x').onclick=closeDetail;
  setSheet('collapsed');
  if(pan&&gmap){ gmap.panTo({lat:s.lat,lng:s.lng}); if(gmap.getZoom()<14) gmap.setZoom(15); gmap.panBy(0,60); }
}
function closeDetail(){ $('#detail').hidden=true; state.sel=null; setSheet('half'); }

/* ---------- sheet ---------- */
function setSheet(m){ state.sheet=m; const sh=$('#sheet'); sh.classList.toggle('collapsed',m==='collapsed'); sh.style.setProperty('--sheet',m==='full'?'78vh':'42vh'); $('#sheetToggle').textContent=m==='collapsed'?'Arată lista':'Ascunde'; $('#sheetToggle').setAttribute('aria-expanded',m!=='collapsed');
  $('#fab').style.bottom=m==='collapsed'?'calc(112px + env(safe-area-inset-bottom,0px))':'calc('+(m==='full'?'78vh':'42vh')+' + 16px)'; if(!$('#detail').hidden&&m!=='collapsed') $('#detail').hidden=true; }
function initSheet(){ $('#sheetToggle').onclick=()=>setSheet(state.sheet==='collapsed'?'half':'collapsed');
  const g=$('#grab'); let y0=null,moved=false; g.addEventListener('pointerdown',e=>{ if(e.target.closest('button')) return; y0=e.clientY; moved=false; });
  window.addEventListener('pointerup',e=>{ if(y0==null) return; const dy=e.clientY-y0; y0=null; if(Math.abs(dy)<8){ return; } if(dy<-30) setSheet(state.sheet==='collapsed'?'half':'full'); else if(dy>30) setSheet(state.sheet==='full'?'half':'collapsed'); });
  $('#tabG').onclick=()=>setTab('G'); $('#tabO').onclick=()=>setTab('O'); }

/* ---------- search ---------- */
function initSearch(){
  const q=$('#q'), res=$('#results'), clr=$('#qclear');
  function run(){ const t=norm(q.value.trim()); clr.hidden=!t; if(t.length<2){res.hidden=true;return;}
    const words=t.split(/\s+/);
    const hit=a=>words.every(w=>a._k.includes(w));
    const g=state.group.filter(hit).slice(0,6), o=state.open.filter(hit).slice(0,6);
    const r=ref(); const items=[...g,...o];
    items.sort((a,b)=>(b.id[0]==='s')-(a.id[0]==='s')||dist(r.lat,r.lng,a.lat,a.lng)-dist(r.lat,r.lng,b.lat,b.lng));
    res.innerHTML=items.length?items.slice(0,10).map(s=>'<button class="res" data-id="'+esc(s.id)+'"><span class="dot sm" style="--c:'+col(s.network)+'">⚡</span><span class="t"><b>'+esc(s.name)+(s.id.startsWith('s')?' ★':'')+'</b><small>'+esc(s.network)+' · '+esc(s.address||'')+'</small></span></button>').join(''):'<div class="empty">Nimic găsit.</div>';
    res.hidden=false;
    res.querySelectorAll('.res').forEach(b=>b.onclick=()=>{ const s=[...state.group,...state.open].find(x=>x.id===b.dataset.id); res.hidden=true; q.blur(); select(s,true); }); }
  q.addEventListener('input',run); clr.onclick=()=>{q.value='';run();q.focus();}; q.addEventListener('focus',run);
  document.addEventListener('pointerdown',e=>{ if(!e.target.closest('#results,#searchbar')) res.hidden=true; });
}

/* ---------- location ---------- */
let firstFix=true, lastDraw=null, pendingCenter=false;
function drawMe(){ if(!gmap||!state.me) return; const pos=state.me;
  if(!meMarker){ meMarker=new google.maps.Marker({map:gmap,position:pos,zIndex:999999,clickable:false,icon:{path:google.maps.SymbolPath.CIRCLE,scale:8,fillColor:'#4285F4',fillOpacity:1,strokeColor:'#fff',strokeWeight:3}});
    meCircle=new google.maps.Circle({map:gmap,center:pos,radius:state.acc||50,fillColor:'#4285F4',fillOpacity:.15,strokeColor:'#4285F4',strokeOpacity:.3,strokeWeight:1,clickable:false}); }
  else { meMarker.setPosition(pos); meCircle.setCenter(pos); meCircle.setRadius(state.acc||50); } }
function centerOnMe(){ if(!gmap||!state.me) return; gmap.panTo(state.me); if(gmap.getZoom()<14) gmap.setZoom(15); }
function setMe(p){ state.me={lat:p.coords.latitude,lng:p.coords.longitude}; state.acc=p.coords.accuracy; locOk=true; $('#fab').classList.remove('off');
  drawMe();
  if(firstFix||pendingCenter){ if(gmap){ centerOnMe(); firstFix=false; pendingCenter=false; } else pendingCenter=true; }
  const now=Date.now(); if(!lastDraw||now-lastDraw>2500){ lastDraw=now; renderList(); } }
let watching=false, locOk=false, hintShown=false;
function locError(err){ const denied=err&&err.code===1;
  if(!denied && state.me) return; // temporary GPS hiccup: keep last position
  $('#fab').classList.add('off');
  if(!hintShown||denied){ hintShown=true; banner(denied?'Locația este blocată. Permite accesul la locație pentru acest site în setările browserului, apoi apasă butonul de locație.':'Nu pot obține locația acum. Verifică dacă GPS-ul este pornit.',10000); } }
function startWatch(){ if(watching) return;
  if(!navigator.geolocation){ banner('Telefonul nu permite accesul la locație.',8000); return; }
  watching=true;
  navigator.geolocation.watchPosition(setMe,locError,{enableHighAccuracy:true,maximumAge:5000,timeout:20000}); }
function locate(){ // "my location" button: recenter, or (re)start + ask permission
  if(state.me&&locOk){ centerOnMe(); return; }
  startWatch();
  if(navigator.geolocation) navigator.geolocation.getCurrentPosition(p=>{ setMe(p); centerOnMe(); },locError,{enableHighAccuracy:true,maximumAge:5000,timeout:20000}); }
function banner(t,ms){ const b=$('#banner'); b.textContent=t; b.hidden=false; clearTimeout(banner._t); banner._t=setTimeout(()=>b.hidden=true,ms||6000); }

/* ---------- boot ---------- */
async function boot(){
  initSheet(); initSearch();
  $('#fab').onclick=locate;
  $('#lyGroup').onclick=e=>{ state.showG=!state.showG; e.currentTarget.classList.toggle('on',state.showG); e.currentTarget.setAttribute('aria-pressed',state.showG); refresh(); };
  $('#lyOpen').onclick=e=>{ state.showO=!state.showO; e.currentTarget.classList.toggle('on',state.showO); e.currentTarget.setAttribute('aria-pressed',state.showO); $('#tabO').hidden=!state.showO; if(!state.showO&&state.tab==='O') setTab('G'); refresh(); };
  const [sj,bj]=await Promise.all([fetch('data/stations.json?v=202612161716',{cache:'no-cache'}).then(r=>r.json()),fetch('data/bfe.json?v=202612161716',{cache:'no-cache'}).then(r=>r.json()).catch(()=>null)]);
  state.group=sj.stations.map(s=>Object.assign(s,{_k:norm([s.name,s.address,s.network,s.brand].join(' '))}));
  if(bj){ state.open=bj.rows.map((r,i)=>({id:'o'+i,lat:r[0],lng:r[1],network:bj.nets[r[2]],name:r[3],address:r[4],kw:r[5],n:r[6],dc:!!r[7],src:r[8]?'OSM':'BFE',_k:norm([r[3],r[4],bj.nets[r[2]]].join(' '))})); }
  window.__meta=sj.meta;
  buildChips(); setSheet('half'); renderList(); updateCount();
  const key=(window.CFG||{}).mapsKey;
  try{
    window.gm_authFailure=function(){ banner('Google Maps nu s-a încărcat (cheie/restricții). Lista funcționează.'); };
    await loadGoogle(key);
    gmap=new google.maps.Map($('#map'),{center:{lat:47.3969,lng:8.5217},zoom:10,disableDefaultUI:true,clickableIcons:false,gestureHandling:'greedy',backgroundColor:'#ffffff'});
    gmap.addListener('click',()=>{ if(!$('#detail').hidden) closeDetail(); });
    let t=null; gmap.addListener('idle',()=>{ clearTimeout(t); t=setTimeout(()=>{ if(!state.me) renderList(); },300); });
    buildMarkers(); refresh(); window.__ready=true;
    if(state.me){ drawMe(); if(firstFix){ centerOnMe(); firstFix=false; } }
    setTimeout(startWatch,600);
  }catch(e){ console.warn(e); banner('Harta Google nu s-a putut încărca. Lista rămâne disponibilă.'); setTimeout(()=>locate(false),600); }
  if('serviceWorker' in navigator && location.protocol.startsWith('http')) { let hadController=!!navigator.serviceWorker.controller, reloaded=false;
    navigator.serviceWorker.addEventListener('controllerchange',()=>{ if(!hadController){ hadController=true; return; } if(reloaded) return; reloaded=true; try{ if(sessionStorage.getItem('si-reloaded')===('si-'+'202612160140')) return; sessionStorage.setItem('si-reloaded','si-202612160140'); }catch(e){} location.reload(); });
    navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>{ r.update().catch(()=>{}); document.addEventListener('visibilitychange',()=>{ if(!document.hidden) r.update().catch(()=>{}); }); }).catch(()=>{}); }
}
boot();
