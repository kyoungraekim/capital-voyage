// Capital Voyage multiplayer: Cloudflare Worker + KV polling (no Durable Objects needed for v1)
// Bind KV namespace as MP_KV. Routes:
// POST /api/match/queue {playerId,name,country} -> {ticket,room?,players,status}
// GET  /api/match/queue?ticket= -> poll; matched when 4 queued or oldest waited >15s (AI fill)
// POST /api/match/leave {ticket}
// POST /api/room/create {playerId,name,country} -> {code,players}
// POST /api/room/join {code,playerId,name,country}
// GET  /api/room/state?code=&since= -> {players,started,version,actions}
// POST /api/room/start {code,playerId} (host only; fills empty seats with AI)
// POST /api/room/action {code,playerId,action} -> appends to relay log (host-authoritative sync)
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type'};
const json=(o,st=200)=>new Response(JSON.stringify(o),{status:st,headers:{'Content-Type':'application/json',...CORS}});
const code6=()=>Array.from({length:6},()=>'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random()*31)]).join('');
const AI=['🤖 서울봇','🤖 DiceBot','🤖 GlobeBot'];
async function get(env,k){const v=await env.MP_KV.get(k);return v?JSON.parse(v):null;}
async function put(env,k,v,ttl=3600){await env.MP_KV.put(k,JSON.stringify(v),{expirationTtl:ttl});}
function fillAI(players){const p=players.slice();let i=0;while(p.length<4)p.push({playerId:'ai'+i,name:AI[i++],country:'AI',ai:true});return p;}
export default{async fetch(req,env){
 if(req.method==='OPTIONS')return new Response(null,{headers:CORS});
 const u=new URL(req.url),path=u.pathname;
 const body=req.method==='POST'?await req.json().catch(()=>({})): {};
 if(path==='/api/match/queue'&&req.method==='POST'){
  const ticket=crypto.randomUUID();
  let q=(await get(env,'queue'))||[];
  q=q.filter(e=>Date.now()-e.at<60000);
  q.push({ticket,playerId:body.playerId,name:String(body.name||'Player').slice(0,12),country:body.country||'KR',at:Date.now()});
  await put(env,'queue',q,300);
  return json({ticket,status:'waiting',queued:q.length});
 }
 if(path==='/api/match/queue'){
  const ticket=u.searchParams.get('ticket');
  let q=(await get(env,'queue'))||[];
  const me=q.find(e=>e.ticket===ticket);
  if(!me){const room=await get(env,'ticket:'+ticket);return room?json({status:'matched',...room}):json({status:'gone'},404);}
  const waited=Date.now()-q[0].at;
  if(q.length>=4||waited>15000){
   const group=q.slice(0,4);q=q.slice(group.length);await put(env,'queue',q,300);
   const code=code6();const players=fillAI(group.map(({playerId,name,country})=>({playerId,name,country})));
   const room={code,players,host:group[0].playerId,started:true,version:1,actions:[],seed:Math.floor(Math.random()*1e9)};
   await put(env,'room:'+code,room);
   for(const g of group)await put(env,'ticket:'+g.ticket,{code,players,seed:room.seed},300);
   return json({status:'matched',code,players,seed:room.seed});
  }
  return json({status:'waiting',queued:q.length,waitedMs:waited});
 }
 if(path==='/api/match/leave'){let q=(await get(env,'queue'))||[];q=q.filter(e=>e.ticket!==body.ticket);await put(env,'queue',q,300);return json({ok:true});}
 if(path==='/api/room/create'){
  const code=code6();const players=[{playerId:body.playerId,name:String(body.name||'Player').slice(0,12),country:body.country||'KR'}];
  await put(env,'room:'+code,{code,players,host:body.playerId,started:false,version:1,actions:[],seed:Math.floor(Math.random()*1e9)});
  return json({code,players});
 }
 if(path==='/api/room/join'){
  const room=await get(env,'room:'+String(body.code||'').toUpperCase());
  if(!room)return json({error:'room_not_found'},404);
  if(room.started)return json({error:'already_started'},409);
  if(!room.players.find(p=>p.playerId===body.playerId)){
   if(room.players.length>=4)return json({error:'room_full'},409);
   room.players.push({playerId:body.playerId,name:String(body.name||'Player').slice(0,12),country:body.country||'KR'});
   room.version++;await put(env,'room:'+room.code,room);}
  return json({code:room.code,players:room.players,host:room.host});
 }
 if(path==='/api/room/start'){
  const room=await get(env,'room:'+String(body.code||'').toUpperCase());
  if(!room)return json({error:'room_not_found'},404);
  if(room.host!==body.playerId)return json({error:'host_only'},403);
  room.players=fillAI(room.players);room.started=true;room.version++;
  await put(env,'room:'+room.code,room);
  return json({code:room.code,players:room.players,seed:room.seed,started:true});
 }
 if(path==='/api/room/state'){
  const room=await get(env,'room:'+String(u.searchParams.get('code')||'').toUpperCase());
  if(!room)return json({error:'room_not_found'},404);
  const since=+u.searchParams.get('since')||0;
  return json({code:room.code,players:room.players,host:room.host,started:room.started,version:room.version,seed:room.seed,actions:room.actions.filter(a=>a.v>since)});
 }
 if(path==='/api/room/action'){
  const room=await get(env,'room:'+String(body.code||'').toUpperCase());
  if(!room)return json({error:'room_not_found'},404);
  room.version++;room.actions.push({v:room.version,playerId:body.playerId,action:body.action,at:Date.now()});
  room.actions=room.actions.slice(-200);await put(env,'room:'+room.code,room);
  return json({ok:true,version:room.version});
 }
 return json({error:'not_found'},404);
}};
