import {Run,seeded,RATE,advance} from './simulation.mjs';
const ttl=2*60*60*1000, maxTicks=60*RATE*30, maxBytes=512*1024;
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v);
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const error=(message,code=400)=>json({error:message},code);
const topSql='SELECT entry AS id, initials AS name, score, yards AS yd FROM rush_best ORDER BY score DESC, yards DESC, posted, entry LIMIT 10';
const rankSql=`SELECT me.entry AS id, me.score, 1 + (
  SELECT COUNT(*) FROM rush_best AS other WHERE
    other.score > me.score OR
    (other.score=me.score AND other.yards>me.yards) OR
    (other.score=me.score AND other.yards=me.yards AND (other.posted<me.posted OR (other.posted=me.posted AND other.entry<me.entry)))
) AS rank FROM rush_best AS me WHERE me.player=?`;

async function readBody(req){
  if(!req.body||Number(req.headers.get('content-length'))>maxBytes)return null;
  const reader=req.body.getReader(),decoder=new TextDecoder();
  let raw='',bytes=0;
  try{
    while(true){
      const part=await reader.read();
      if(part.done)break;
      bytes+=part.value.byteLength;
      if(bytes>maxBytes){await reader.cancel();return null}
      raw+=decoder.decode(part.value,{stream:true});
    }
    return JSON.parse(raw+decoder.decode())
  }catch{return null}
}
function replay(ticket,input,now){
  const {ticks,moves}=input;
  if(!Number.isSafeInteger(ticks)||ticks<1||ticks>maxTicks||ticks/RATE>(now-ticket.created)/1000+1)return null;
  if(!Array.isArray(moves)||moves.length>ticks)return null;
  let prev=-1;
  for(const cmd of moves){
    if(!Array.isArray(cmd)||cmd.length!==3||!cmd.every(Number.isSafeInteger))return null;
    const [at,c,r]=cmd;
    if(at<0||at<=prev||at>=ticks||c< -1||c>1782||(r!==0&&r!==1))return null;
    prev=at
  }
  const run=new Run(()=>{},seeded(ticket.seed));
  let j=0,command=0;
  for(let i=0;i<ticks;i++){
    if(run.over)return null;
    let burst=false;
    if(moves[j]?.[0]===i){command=moves[j][1];burst=moves[j][2];j++}
    advance(run,command,burst)
  }
  if(!run.over||run.score!==input.score||Math.floor(run.yards)!==input.yd)return null;
  return {score:run.score,yd:Math.floor(run.yards)}
}
export async function leaderboard(request,db){
  try{
    if(!db)return error('The online board is temporarily offline.',503);
    if(request.method==='GET'){
      const out=await db.prepare(topSql).all();
      return json({rows:out.results.map(row=>({...row,td:Math.floor(row.yd/100)}))})
    }
    if(request.method!=='POST')return error('Use GET or POST.',405);
    if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||request.headers.get('sec-fetch-site')==='cross-site')return error('Use the game to submit a run.',403);
    const data=await readBody(request);
    if(!data||!uuid(data.player))return error('Invalid player.');
    const now=Date.now();
    if(data.action==='start'){
      const id=crypto.randomUUID();
      const seed=1+crypto.getRandomValues(new Uint32Array(1))[0]%2147483646;
      await db.batch([
        db.prepare('DELETE FROM rush_runs WHERE created < ?').bind(now-ttl),
        db.prepare('INSERT INTO rush_runs(id,player,created,seed) VALUES(?,?,?,?)').bind(id,data.player,now,seed)
      ]);
      return json({id,seed})
    }
    if(data.action!=='post'||!uuid(data.id)||typeof data.name!=='string'||!/^[A-Z0-9]{1,3}$/.test(data.name))return error('Enter 1–3 letters or numbers.');
    const ticket=await db.prepare('SELECT seed,created,posted FROM rush_runs WHERE id=? AND player=?').bind(data.id,data.player).first();
    if(!ticket||ticket.created<now-ttl)return error('This run has expired. Play again to post a score.',410);
    if(!ticket.posted){
      const v=replay(ticket,data,now);
      if(!v)return error('This run could not be verified. Play again to submit a new score.',422);
      // The first completed post locks this ticket, even if two tabs submit concurrently.
      await db.batch([
        db.prepare('UPDATE rush_runs SET posted=?,initials=?,score=?,yards=? WHERE id=? AND player=? AND posted IS NULL').bind(now,data.name,v.score,v.yd,data.id,data.player),
        db.prepare(`INSERT INTO rush_best(player,entry,initials,score,yards,posted)
          SELECT player,id,initials,score,yards,posted FROM rush_runs WHERE id=? AND player=? AND posted IS NOT NULL
          ON CONFLICT(player) DO UPDATE SET entry=excluded.entry,initials=excluded.initials,score=excluded.score,yards=excluded.yards,posted=excluded.posted
          WHERE excluded.score>rush_best.score OR (excluded.score=rush_best.score AND excluded.yards>rush_best.yards)`).bind(data.id,data.player)
      ])
    }
    const best=await db.prepare(rankSql).bind(data.player).first();
    if(!best)return error('Could not confirm the score. Try again.',503);
    return json({rank:best.rank,best:best.score,entry:best.id,improved:best.id===data.id});
  }catch(e){
    console.error('Leaderboard storage',e?.message||'unavailable');
    return error('Could not reach the leaderboard. Try again.',503)
  }
}
