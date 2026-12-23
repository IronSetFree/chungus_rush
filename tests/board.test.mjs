import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../lib/sqlite.mjs';
import {handler} from '../server.mjs';
import {Run,seeded,advance,RATE} from '../lib/simulation.mjs';
const url='http://localhost/api/board';
function expectStatus(res,status){assert.equal(res.status,status);return res.json()}
function simulate(ticket,player,name,style=0){
 const run=new Run(()=>{},seeded(ticket.seed)),moves=[];
 let ticks=0,last=0;
 while(!run.over&&ticks<25000){
   const cmd=style===0?0:style===1?Math.sign(Math.sin(ticks/47)):Math.round(892+884*Math.cos(ticks/35));
   const rush=style&&ticks%700===80?1:0;
   if(last!==cmd||rush)moves.push([ticks,cmd,rush]);last=cmd;
   advance(run,cmd,rush);ticks++;
 }
 assert.equal(run.over,true);
 return {action:'post',name,player,id:ticket.id,ticks,moves,score:run.score,yd:Math.floor(run.yards)}
}
test('Requests from independent browsers share a durable board',async(t)=>{
 const dir=mkdtempSync(join(tmpdir(),'rush-test-')),path=join(dir,'test.sqlite');
 let db=openStore(path),respond=handler(db);
 t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true})});
 const post=async(p,status=200)=>expectStatus(await respond(new Request(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p)})),status);
 const board=async()=>expectStatus(await respond(new Request(url)),200);
 const issue=async(player)=>{
  const ticket=await post({action:'start',player});
  db.prepare('UPDATE rush_runs SET created=created-600000 WHERE id=?').bind(ticket.id).run();
  return ticket
 };
 assert.deepEqual((await board()).rows,[]);
 const a=crypto.randomUUID(),b=crypto.randomUUID();
 const first=simulate(await issue(a),a,'ABC',1);
 await post({...first,name:'X!'},400);
 await post({...first,score:first.score+500},422);
 await post({...first,ticks:first.ticks-1},422);
 await post({...first,player:b},410);
 assert.equal((await board()).rows.length,0);
 const reply=await post(first);assert.equal(reply.rank,1);assert.equal(reply.best,first.score);
 await post({...first,name:'ZZZ'});assert.equal((await board()).rows[0].name,'ABC');
 const second=simulate(await issue(b),b,'DEF',2);await post(second);
 assert.equal((await board()).rows.length,2);
 const before=await board();assert.ok(!JSON.stringify(before).includes(a));
 db.close();db=openStore(path);respond=handler(db);
 assert.deepEqual(await board(),before);
 const totals=[first.score];
 for(let i=0;i<8;i++){
   const s=simulate(await issue(a),a,'ABC',i%3);
   totals.push(s.score);
   assert.equal((await post(s)).best,Math.max(...totals))
 }
 assert.equal((await board()).rows.length,2);
 for(let i=0;i<12;i++){
   const id=crypto.randomUUID();await post(simulate(await issue(id),id,'R'+i,i%3))
 }
 const {rows}=await board();
 assert.equal(rows.length,10);
 assert.ok(rows.every((r,i)=>r.td===Math.floor(r.yd/100)&&(i===0||rows[i-1].score>=r.score)));
 assert.equal((await respond(new Request('http://localhost/health'))).status,200);
 assert.equal((await respond(new Request('http://localhost/lib/sqlite.mjs'))).status,404);
 const html=await (await respond(new Request('http://localhost/'))).text();
 assert.match(html,/function advance/);assert.ok(!html.includes('export {RATE'));
 assert.ok(RATE>0)
})
