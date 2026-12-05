// Warzone 3D - authoritative multiplayer server (Node.js + ws)
const http=require('http'),fs=require('fs'),path=require('path'),{WebSocketServer}=require('ws');
const PORT=process.env.PORT||3000,WW=1800,WH=1100,R=16,DT=1/30;
const walls=[];[[300,200,160,30],[300,870,160,30],[500,450,30,200],[620,280,120,120],[620,700,120,120],[760,60,40,200],[760,840,40,200],[420,540,50,30]].forEach(r=>walls.push(r,[WW-r[0]-r[2],r[1],r[2],r[3]]));walls.push([860,470,80,160]);
const WP={pistol:{d:16,r:.35,s:.03,n:1,sp:800},rifle:{d:9,r:.11,s:.07,n:1,sp:900},shotgun:{d:8,r:.8,s:.28,n:6,sp:750}},WN=['rifle','shotgun','pistol'];
const LBF=path.join(__dirname,'leaderboard.json');let career={};try{career=JSON.parse(fs.readFileSync(LBF))}catch(e){}
const save=()=>fs.writeFile(LBF,JSON.stringify(career),()=>{});
const rooms={},send=(ws,o)=>ws.readyState==1&&ws.send(JSON.stringify(o)),cl=(v,a,b)=>Math.max(a,Math.min(b,+v||0));
const MIME={'.html':'text/html','.js':'text/javascript'};
const srv=http.createServer((q,s)=>{if(q.url=='/lb'){s.writeHead(200,{'content-type':'application/json'});return s.end(JSON.stringify(career))}
const f=path.join(__dirname,'public','index.html');s.writeHead(200,{'content-type':'text/html'});fs.createReadStream(f).pipe(s)});
const wss=new WebSocketServer({server:srv});

const inW=(x,y)=>walls.some(w=>x>w[0]&&x<w[0]+w[2]&&y>w[1]&&y<w[1]+w[3]);
function coll(u){for(const w of walls){const cx=cl(u.x,w[0],w[0]+w[2]),cy=cl(u.y,w[1],w[1]+w[3]),dx=u.x-cx,dy=u.y-cy,d=Math.hypot(dx,dy);if(d<R&&d>0){u.x=cx+dx/d*R;u.y=cy+dy/d*R}}u.x=cl(u.x,R,WW-R);u.y=cl(u.y,R,WH-R)}
function los(a,b){const d=Math.hypot(b.x-a.x,b.y-a.y),n=Math.ceil(d/16);for(let i=1;i<n;i++)if(inW(a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n))return false;return true}
function shoot(r,u,ang){const w=WP[u.wp];if(u.cd>0)return;u.cd=w.r;for(let i=0;i<w.n;i++){const a=ang+(Math.random()-.5)*2*w.s*(u.bot?1.6:1);r.B.push({x:u.x,y:u.y,vx:Math.cos(a)*w.sp,vy:Math.sin(a)*w.sp,o:u,d:w.d,l:.9})}}
function nade(r,u,tx,ty){if(u.dead||u.nades<1)return;u.nades--;const a=Math.atan2(ty-u.y,tx-u.x),s=Math.min(520,Math.hypot(tx-u.x,ty-u.y)*1.6);r.N.push({x:u.x,y:u.y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,t:1.5,o:u})}
function hurt(r,v,amt,a){if(v.dead)return;v.hp-=amt;a.d+=amt;v.hits[a.id]=r.T;if(v.hp<=0){v.dead=true;a.k++;r.f.push(a.name+' ✖ '+v.name);r.U.forEach(o=>{if(o!=a&&o.team==a.team&&v.hits[o.id]&&r.T-v.hits[o.id]<6)o.a++})}}

function lobby(r){r.ps.forEach(ws=>send(ws,{t:'lobby',code:r.code,mode:r.mode,names:r.names,host:ws==r.host,players:r.ps.map(p=>({name:p.name,team:p.team}))}))}
function startMatch(r){r.U=[];let id=0;const per=[r.ps.filter(p=>p.team==0),r.ps.filter(p=>p.team==1)];
for(let t=0;t<2;t++)for(let i=0;i<r.mode;i++){const ws=per[t][i];const u={id:id++,team:t,i,name:ws?ws.name:'Bot '+(t?'R':'B')+(i+1),ws:ws||null,bot:!ws,k:0,a:0,d:0,wp:ws?'rifle':WN[(i+t)%3],nades:2,hits:{},cd:0,em:0,emT:0,aim:0,inp:{fw:0,rt:0,yaw:0,sh:0}};if(ws)ws.u=u;r.U.push(u)}
r.ps.forEach(ws=>{if(!r.U.includes(ws.u))ws.u=null;send(ws,{t:'init',you:ws.u?ws.u.id:-1,names:r.names,units:r.U.map(u=>({team:u.team,name:u.name}))})});
r.wins=[0,0];r.round=0;nextRound(r)}
function nextRound(r){r.round++;r.B=[];r.N=[];r.X=[];r.tm=75;r.st='play';r.msg='ROUND '+r.round+' / 4';
r.U.forEach(u=>{u.hp=100;u.dead=false;u.hits={};u.x=u.team?WW-90:90;u.y=WH/2+(u.i-(r.mode-1)/2)*110;u.cd=0;u.nades=Math.max(u.nades,2)})}
function finish(r){r.st='over';const w=r.wins[0]>r.wins[1]?0:r.wins[1]>r.wins[0]?1:-1,gain={};
r.U.forEach(u=>{if(u.bot)return;const s=career[u.name]||(career[u.name]={k:0,a:0,d:0,w:0}),old=s.k;s.k+=u.k;s.a+=u.a;s.d+=Math.round(u.d);if(w==u.team)s.w++;gain[u.id]=old<100&&s.k>=100});save();
const board=r.U.map(u=>({name:u.name,team:u.team,k:u.k,a:u.a,d:Math.round(u.d)})).sort((a,b)=>b.k-a.k);
r.ps.forEach(ws=>send(ws,{t:'end',wins:r.wins,names:r.names,board,career:career[ws.name]||null,newBadge:!!(ws.u&&gain[ws.u.id])}))}

function tick(r){if(r.st=='lobby')return;r.T+=DT;const dt=DT;
if(r.st=='gap'){if((r.tm-=dt)<=0)r.round>=4?finish(r):nextRound(r)}
else if(r.st=='play'){r.tm-=dt;
r.U.forEach(u=>{if(u.dead)return;u.cd-=dt;u.emT-=dt;u.nades=Math.min(3,u.nades+dt/7);let mx=0,my=0,sp=190;
if(!u.bot){const i=u.inp;mx=Math.cos(i.yaw)*i.fw-Math.sin(i.yaw)*i.rt;my=Math.sin(i.yaw)*i.fw+Math.cos(i.yaw)*i.rt;u.aim=i.yaw;if(i.sh)shoot(r,u,i.yaw)}
else{sp=150;let e=null,bd=1e9;r.U.forEach(o=>{if(!o.dead&&o.team!=u.team){const d=Math.hypot(o.x-u.x,o.y-u.y);if(d<bd){bd=d;e=o}}});
if(e){const a=Math.atan2(e.y-u.y,e.x-u.x),v=los(u,e),s=Math.sin(r.T*1.3+u.id);u.aim=a;
if(bd>320||!v){mx=Math.cos(a)+Math.cos(a+1.57)*.4*s;my=Math.sin(a)+Math.sin(a+1.57)*.4*s}else if(bd<160){mx=-Math.cos(a);my=-Math.sin(a)}else{mx=Math.cos(a+1.57)*s;my=Math.sin(a+1.57)*s}
if(v&&bd<650)shoot(r,u,a);if(v&&bd>200&&bd<460&&Math.random()<.004)nade(r,u,e.x,e.y)}}
const m=Math.hypot(mx,my);if(m>0){u.x+=mx/m*sp*dt;u.y+=my/m*sp*dt;coll(u)}});
r.B=r.B.filter(b=>{b.x+=b.vx*dt;b.y+=b.vy*dt;b.l-=dt;if(b.l<=0||inW(b.x,b.y)||b.x<0||b.y<0||b.x>WW||b.y>WH)return false;for(const u of r.U)if(!u.dead&&u.team!=b.o.team&&Math.hypot(u.x-b.x,u.y-b.y)<R+2){hurt(r,u,b.d,b.o);return false}return true});
r.N=r.N.filter(n=>{const ox=n.x,oy=n.y;n.x+=n.vx*dt;n.y+=n.vy*dt;if(inW(n.x,n.y)){n.x=ox;n.y=oy;n.vx*=-.3;n.vy*=-.3}const f=Math.pow(.05,dt);n.vx*=f;n.vy*=f;n.t-=dt;
if(n.t<=0){r.X.push({x:n.x,y:n.y,t:r.T});r.U.forEach(u=>{const d=Math.hypot(u.x-n.x,u.y-n.y);if(!u.dead&&u.team!=n.o.team&&d<120)hurt(r,u,75*(1-d/120)+10,n.o)});return false}return true});
const al=[0,1].map(t=>r.U.filter(u=>u.team==t&&!u.dead).length);
if(!al[0]||!al[1]||r.tm<=0){let w;if(!al[0]||!al[1])w=al[0]?0:1;else{const h=[0,1].map(t=>r.U.filter(u=>u.team==t).reduce((s,u)=>s+Math.max(0,u.hp),0));w=h[0]>=h[1]?0:1}r.wins[w]++;r.st='gap';r.tm=3;r.msg=r.names[w]+' wins round '+r.round+'!'}}
r.X=r.X.filter(x=>r.T-x.t<.5);
const snap=JSON.stringify({t:'s',st:r.st,round:r.round,wins:r.wins,tm:Math.ceil(r.tm),f:r.f,msg:r.msg,
u:r.U.map(u=>[Math.round(u.x),Math.round(u.y),+u.aim.toFixed(2),Math.round(u.hp),u.dead?1:0,+u.nades.toFixed(1),u.wp,u.emT>0?u.em:-1,u.k,u.a,Math.round(u.d)]),
b:r.B.map(b=>[b.x|0,b.y|0]),n:r.N.map(n=>[n.x|0,n.y|0]),x:r.X.map(x=>[x.x|0,x.y|0,+(r.T-x.t).toFixed(2)])});
r.f=[];r.msg='';r.ps.forEach(ws=>ws.readyState==1&&ws.send(snap))}
setInterval(()=>Object.values(rooms).forEach(tick),1000/30);

wss.on('connection',ws=>{ws.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch(e){return}
if(m.t=='join'){const code=String(m.room||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);if(!code||ws.r)return send(ws,{t:'err',m:'Enter a room code'});
let r=rooms[code];if(!r)r=rooms[code]={code,mode:2,names:['Blue Wolves','Red Vipers'],ps:[],host:null,st:'lobby',U:[],B:[],N:[],X:[],f:[],msg:'',T:0,wins:[0,0],round:0,tm:0};
if(r.st!='lobby')return send(ws,{t:'err',m:'Match already running in that room'});
ws.name=String(m.name||'Player').slice(0,14);ws.team=m.team==1?1:0;ws.r=r;r.ps.push(ws);if(!r.host)r.host=ws;lobby(r);return}
const r=ws.r;if(!r)return;
if(m.t=='cfg'&&ws==r.host&&r.st=='lobby'){r.mode=[1,2,4].includes(m.mode)?m.mode:r.mode;r.names=[0,1].map(i=>String((m.names||[])[i]||r.names[i]).slice(0,16));lobby(r)}
else if(m.t=='team'&&r.st=='lobby'){ws.team=m.team==1?1:0;lobby(r)}
else if(m.t=='start'&&ws==r.host&&r.st=='lobby')startMatch(r);
else if(m.t=='again'&&ws==r.host&&r.st=='over'){r.st='lobby';lobby(r)}
else if(ws.u&&r.st=='play'){const u=ws.u;
if(m.t=='in')u.inp={fw:cl(m.fw,-1,1),rt:cl(m.rt,-1,1),yaw:+m.yaw||0,sh:m.sh?1:0};
else if(m.t=='nade')nade(r,u,u.x+Math.cos(u.inp.yaw)*400,u.y+Math.sin(u.inp.yaw)*400);
else if(m.t=='wp')u.wp=WN[(WN.indexOf(u.wp)+1)%3];
else if(m.t=='em'){u.em=cl(m.i,0,3)|0;u.emT=2}}});
ws.on('close',()=>{const r=ws.r;if(!r)return;r.ps=r.ps.filter(p=>p!=ws);if(ws.u){ws.u.bot=true;ws.u.ws=null}
if(!r.ps.length)delete rooms[r.code];else{if(r.host==ws)r.host=r.ps[0];if(r.st=='lobby')lobby(r)}})});
srv.listen(PORT,()=>console.log('Warzone server on http://localhost:'+PORT));
