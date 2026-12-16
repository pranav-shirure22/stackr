(()=>{
'use strict';
const $=id=>document.getElementById(id);
const c=$('c'),ctx=c.getContext('2d');
const scoreEl=$('score'),bestEl=$('best'),menu=$('menu'),result=$('result'),flash=$('flash'),titleEl=$('title');

/* ---------- Config: world is a fixed 360-unit-wide field, so every device plays the same ---------- */
const VW=360, BH=26, DX=9, DY=-6, AD_EVERY=4;
const THEMES=[
 {n:'Dusk',u:0,ink:'#ffffff',veil:'rgba(20,14,40,.42)',bg:['#3b3355','#1f1b33','#7a4b6e','#2d1f3d'],blocks:['#f4a6a0','#f7c59f','#f9e0a0','#a8d8b9','#8fc1e3','#b9a6e8']},
 {n:'Lagoon',u:15,ink:'#ffffff',veil:'rgba(8,30,36,.42)',bg:['#1f4e5a','#0f2a33','#2f6f73','#10303a'],blocks:['#a8e6cf','#dcedc1','#ffd3b6','#ffaaa5','#f4a6c0','#b5b9ff']},
 {n:'Sand',u:30,ink:'#3a2f2a',veil:'rgba(255,248,235,.55)',bg:['#f6ead7','#e6d2b3','#f3d9c4','#e0b9a0'],blocks:['#e07a5f','#f2cc8f','#81b29a','#6d8bb5','#a98bb5','#d98ca0']},
 {n:'Midnight',u:50,ink:'#ffffff',veil:'rgba(5,8,26,.45)',bg:['#111a3a','#05081a','#26164a','#070a1f'],blocks:['#22d3ee','#818cf8','#f472b6','#fbbf24','#34d399']}
];

const store={
  get(k,d){try{const v=localStorage.getItem(k);return v===null?d:JSON.parse(v)}catch(e){return d}},
  set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
};
let best=store.get('stackrBest',0), themeIdx=store.get('stackrTheme',0), soundOn=store.get('stackrSound',true), games=0;
const today=()=>new Date().toISOString().slice(0,10);
const dailyBest=()=>store.get('stackrDaily_'+today(),0);

/* ---------- Audio + haptics ---------- */
let actx;
function beep(f,d=.1,type='sine',v=.15){
  if(!soundOn)return;
  try{
    actx=actx||new (window.AudioContext||window.webkitAudioContext)();
    const o=actx.createOscillator(),g=actx.createGain();
    o.type=type;o.frequency.value=f;g.gain.value=v;
    g.gain.exponentialRampToValueAtTime(.001,actx.currentTime+d);
    o.connect(g);g.connect(actx.destination);o.start();o.stop(actx.currentTime+d);
  }catch(e){}
}
const buzz=ms=>{try{navigator.vibrate&&navigator.vibrate(ms)}catch(e){}};

/* ---------- Seeded RNG for the daily challenge ---------- */
function rngFrom(str){
  let h=1779033703^str.length;
  for(let i=0;i<str.length;i++){h=Math.imul(h^str.charCodeAt(i),3432918353);h=h<<13|h>>>19}
  let a=h>>>0;
  return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
}

/* ---------- State ---------- */
let W,H,dpr,S,VH,OX;
let stack=[],cur=null,debris=[],parts=[],rings=[],score=0,combo=0,cam=0,camT=0,shake=0;
let state='menu',mode='normal',rng=Math.random,bgK=0,lockUntil=0,last=0;

function resize(){
  dpr=window.devicePixelRatio||1;W=innerWidth;H=innerHeight;
  c.width=W*dpr;c.height=H*dpr;
  S=Math.min(W/VW,H/640);VH=H/S;OX=(W-VW*S)/2;
}
addEventListener('resize',resize);resize();

const T=()=>THEMES[themeIdx]||THEMES[0];
const hex=h=>[1,3,5].map(i=>parseInt(h.substr(i,2),16));
const mix=(a,b,t)=>{const A=hex(a),B=hex(b);return 'rgb('+A.map((v,i)=>Math.round(v+(B[i]-v)*t)).join(',')+')'};
const mixRgb=(a,b,t)=>{const f=s=>s.match(/\d+/g).map(Number),A=f(a),B=f(b);return 'rgb('+A.map((v,i)=>Math.round(v+(B[i]-v)*t)).join(',')+')'};
const blockHue=i=>i;
function blockColor(i){const p=T().blocks,f=(i*.35)%p.length,k=Math.floor(f);return mix(p[k],p[(k+1)%p.length],f-k)}
function applyTheme(){const r=document.documentElement.style;r.setProperty('--ink',T().ink);r.setProperty('--veil',T().veil)}

function colorTitle(){
  titleEl.innerHTML=[...'STACKR'].map((ch,i)=>`<span style="color:${blockColor(i*3)}">${ch}</span>`).join('');
}
function labels(){
  $('theme').textContent='Theme: '+T().n;
  $('sound').textContent='Sound '+(soundOn?'on':'off');
  $('daily').textContent='Daily'+(dailyBest()?' · '+dailyBest():'');
  bestEl.textContent='BEST '+best+(mode==='daily'?'  ·  DAILY '+dailyBest():'');
}
function say(t){flash.textContent=t;flash.classList.remove('pop');void flash.offsetWidth;flash.classList.add('pop')}

/* ---------- Game logic ---------- */
function reset(){
  const w=150;
  stack=[{x:(VW-w)/2,w}];debris=[];parts=[];rings=[];score=0;combo=0;cam=0;camT=0;
  rng=mode==='daily'?rngFrom('stackr-'+today()):Math.random;
  scoreEl.textContent=0;spawn();
}
function spawn(){
  const p=stack[stack.length-1];
  const dir=mode==='daily'?(rng()<.5?1:-1):(stack.length%2?1:-1);
  const mult=mode==='daily'?.88+rng()*.3:1;
  cur={x:dir>0?0:VW-p.w,w:p.w,dir,v:Math.min(190+score*6,420)*mult};
}
const baseY=()=>VH-120;
const levelY=i=>baseY()-i*BH+cam;

function burst(x,y,w,hue){
  for(let k=0;k<16;k++)parts.push({x:x+Math.random()*w,y,vx:(Math.random()-.5)*200,vy:-80-Math.random()*220,life:.7,max:.7,h:hue});
}
function drop(){
  const p=stack[stack.length-1],l=Math.max(cur.x,p.x),r=Math.min(cur.x+cur.w,p.x+p.w),lvl=stack.length;
  if(r<=l){debris.push({x:cur.x,w:cur.w,i:lvl,off:0,vy:0});end();return}
  let nx=l,nw=r-l;
  if(Math.abs(cur.x-p.x)<5){
    nx=p.x;nw=p.w;combo++;
    say(combo>1?'PERFECT x'+combo:'PERFECT');
    beep(520+combo*60,.15,'triangle');buzz(20);
    rings.push({x:nx,i:lvl,w:nw,t:0});burst(nx,levelY(lvl),nw,blockHue(lvl));
    if(combo>=3)nw=Math.min(nw+8,150);
  }else{
    combo=0;beep(260,.08,'square',.08);buzz(8);
    if(cur.x<p.x)debris.push({x:cur.x,w:p.x-cur.x,i:lvl,off:0,vy:0});
    else debris.push({x:p.x+p.w,w:cur.x+cur.w-p.x-p.w,i:lvl,off:0,vy:0});
  }
  stack.push({x:nx,w:nw});score++;scoreEl.textContent=score;
  camT=Math.max(0,(score-5)*BH);spawn();
}
function end(){
  state='menu';cur=null;games++;shake=7;lockUntil=performance.now()+500;
  beep(150,.4,'sawtooth',.12);buzz(120);
  let msg='Score '+score;
  if(score>best){best=score;store.set('stackrBest',best);msg+='  ·  New best'}
  if(mode==='daily'&&score>dailyBest())store.set('stackrDaily_'+today(),score);
  result.textContent=msg;$('go').textContent='TAP TO RETRY';
  
  labels();menu.classList.remove('hidden');
  if(games%AD_EVERY===0)showInterstitialAd();
}
/* Ad hook: connect your ad SDK here (e.g. AdMob via Capacitor). */
function showInterstitialAd(){}

function start(m){
  mode=m;reset();state='play';menu.classList.add('hidden');beep(440,.08);labels();
}

/* ---------- Input ---------- */
c.addEventListener('pointerdown',e=>{e.preventDefault();if(state==='play')drop()});
addEventListener('keydown',e=>{
  if(e.code!=='Space')return;e.preventDefault();
  if(state==='play')drop();else if(performance.now()>lockUntil)start(mode);
});
menu.addEventListener('click',e=>{
  if(e.target.closest('button')||performance.now()<lockUntil)return;
  start(mode);
});
$('daily').onclick=()=>start('daily');
$('theme').onclick=()=>{
  const list=THEMES.filter(t=>best>=t.u),i=list.indexOf(T());
  themeIdx=THEMES.indexOf(list[(i+1)%list.length]);
  store.set('stackrTheme',themeIdx);applyTheme();colorTitle();labels();
  const next=THEMES.find(t=>best<t.u);
  if(next)result.textContent='Next theme unlocks at score '+next.u;
};
$('sound').onclick=()=>{soundOn=!soundOn;store.set('stackrSound',soundOn);labels();beep(440,.08)};
function scoreCard(val){
  const cv=document.createElement('canvas');cv.width=cv.height=1080;const x=cv.getContext('2d');
  const B=T().bg,g=x.createLinearGradient(0,0,0,1080);g.addColorStop(0,B[0]);g.addColorStop(1,B[1]);
  x.fillStyle=g;x.fillRect(0,0,1080,1080);
  const k=2.4,ox=(1080-VW*k)/2,n=Math.min(stack.length,10),from=stack.length-n;
  for(let i=0;i<n;i++){const b=stack[from+i];x.fillStyle=blockColor(from+i);x.beginPath();x.roundRect(ox+b.x*k,980-(i+1)*BH*k,b.w*k,(BH-3)*k,14);x.fill()}
  x.fillStyle=T().ink;x.textAlign='center';
  x.font='900 44px ui-rounded,system-ui,sans-serif';x.globalAlpha=.7;x.fillText('S T A C K R',540,100);x.globalAlpha=1;
  x.font='900 230px ui-rounded,system-ui,sans-serif';x.fillText(String(val),540,310);
  x.font='800 38px ui-rounded,system-ui,sans-serif';x.globalAlpha=.8;x.fillText('Can you beat me?',540,1042);
  return cv;
}
function toast(t){
  let e=$('toast');if(!e){e=document.createElement('div');e.id='toast';document.body.appendChild(e)}
  e.textContent=t;e.classList.remove('show');void e.offsetWidth;e.classList.add('show');
}
async function shareScore(){
  const val=score||best,text='I scored '+val+' in Stackr. Can you beat me?',url=location.href;
  try{
    const blob=await new Promise(r=>scoreCard(val).toBlob(r,'image/png'));
    const file=new File([blob],'stackr-score.png',{type:'image/png'});
    if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],text:text+' '+url});return}
    if(navigator.share){await navigator.share({title:'Stackr',text,url});return}
  }catch(e){if(e&&e.name==='AbortError')return}
  try{await navigator.clipboard.writeText(text+' '+url);toast('Score copied. Paste it anywhere.')}catch(e){toast(text)}
}
$('share').onclick=shareScore;
let deferred;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;$('install').hidden=false});
$('install').onclick=async()=>{if(!deferred)return;deferred.prompt();await deferred.userChoice;deferred=null;$('install').hidden=true};

/* ---------- Update + draw (time-based, identical on 60Hz, 144Hz, phone or PC) ---------- */
function update(dt){
  if(state==='play'&&cur){
    cur.x+=cur.v*cur.dir*dt;
    const hi=VW-cur.w;
    if(cur.x>hi){cur.x=hi;cur.dir=-1}
    if(cur.x<0){cur.x=0;cur.dir=1}
  }
  cam+=(camT-cam)*(1-Math.exp(-dt*6));
  bgK+=(Math.min(score/60,1)-bgK)*(1-Math.exp(-dt*2));
  debris.forEach(d=>{d.vy+=1500*dt;d.off+=d.vy*dt});
  debris=debris.filter(d=>d.off<500);
  parts.forEach(p=>{p.vy+=700*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt});
  parts=parts.filter(p=>p.life>0);
  rings.forEach(r=>r.t+=dt);rings=rings.filter(r=>r.t<.5);
  shake=Math.max(0,shake-dt*30);
}
function block(x,y,w,hue,a=1){
  ctx.globalAlpha=a;ctx.fillStyle=blockColor(hue);
  ctx.beginPath();ctx.roundRect(x,y+1,w,BH-3,6);ctx.fill();
  ctx.globalAlpha=1;
}
function draw(){
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const g=ctx.createLinearGradient(0,0,0,H);
  const B=T().bg;g.addColorStop(0,mix(B[0],B[2],bgK));g.addColorStop(1,mix(B[1],B[3],bgK));
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  const sx=(Math.random()-.5)*shake,sy=(Math.random()-.5)*shake;
  ctx.setTransform(dpr*S,0,0,dpr*S,dpr*(OX+sx*S),dpr*sy*S);
  stack.forEach((b,i)=>block(b.x,levelY(i),b.w,blockHue(i)));
  if(cur&&state==='play')block(cur.x,levelY(stack.length),cur.w,blockHue(stack.length));
  debris.forEach(d=>block(d.x,levelY(d.i)+d.off,d.w,blockHue(d.i),Math.max(0,1-d.off/400)));
  rings.forEach(r=>{
    const k=r.t/.5,pad=k*26;
    ctx.globalAlpha=1-k;ctx.strokeStyle=T().ink;ctx.lineWidth=3;
    ctx.strokeRect(r.x-pad,levelY(r.i)-pad,r.w+pad*2,BH+pad*2);ctx.globalAlpha=1;
  });
  parts.forEach(p=>{ctx.globalAlpha=p.life/p.max;ctx.fillStyle=blockColor(p.h);ctx.fillRect(p.x,p.y,5,5);ctx.globalAlpha=1});
}
function loop(t){
  const dt=Math.min((t-last)/1000||0,.05);last=t;
  update(dt);draw();requestAnimationFrame(loop);
}
reset();applyTheme();colorTitle();labels();requestAnimationFrame(loop);
})();
