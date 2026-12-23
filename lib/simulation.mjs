/* Field units are yards downfield and scaled units across five running lanes. */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const START_TIME=35, CHARGE_TIME=10, RUSH_TIME=1.8;
class Run {
  constructor(onEvent=()=>{},rng=Math.random){
    Object.assign(this,{onEvent,rng,score:0,time:START_TIME,yards:0,td:0,dodges:0,smashes:0,
      x:0,vx:0,camX:0,speed:0,t:0,legs:0,charge:1,rush:0,immune:0,hit:0,streak:0,next:0,items:[],over:false});
    this.generate();this.generate();
  }
  generate(){
    const drive=this.next++, start=100*drive,R=this.rng;
    // Leave at least one clear lane and keep the early gaps generous.
    const rows=drive===0?5:drive<3?6:drive<6?7:8;
    let safe=R()<.5?1:3;
    for(let j=0;j<rows;j++){
      let z=start+ (drive?12:19)+j*((drive?79:71)/(rows-1));
      const move=R()>.5?1:-1;
      safe=clamp(safe+move*(R()<.26?0:1),0,4);
      if(!drive&&!j)safe=1;
      let lanes=[0,1,2,3,4].filter(l=>l!==safe);
      for(let i=3;i>0;i--){let k=Math.floor(R()*(i+1));[lanes[i],lanes[k]]=[lanes[k],lanes[i]]}
      let count=Math.min(4,(drive===0?1:drive<4?2:3)+(R()<.43?1:0));
      if(!drive&&!j){lanes=[2,4];count=2}
      for(let lane of lanes.slice(0,count)){
        let x=(lane-2)*4;
        this.items.push({type:'red',x,home:x,z:z+R()*.9,phase:R()*6.28,dx:0,shift:0,done:false,drive});
      }
      if(j===1||j===rows-2){
        // Clock and recharge tokens deliberately mark clear paths.
        this.items.push({type:j===1?'clock':'bolt',x:(safe-2)*4,z:z-2.9,phase:1,done:false});
      }
    }
  }
  activate(){
    if(this.charge<1||this.immune>1.02||this.rush>0||this.over)return false;
    this.charge=0;this.rush=RUSH_TIME;this.onEvent('rush');return true;
  }
  update(dt,steer,target=null){
    if(this.over)return;
    this.t+=dt;
    this.immune=Math.max(0,this.immune-dt);
    this.hit=Math.max(0,this.hit-dt);
    this.rush=Math.max(0,this.rush-dt);
    if(!this.rush)this.charge=Math.min(1,this.charge+dt/CHARGE_TIME);
    const pace=Math.min(15,8.8+.75*this.td);
    const top=this.rush?18:14.6;
    const wanted=target===null?steer*top:clamp((target-this.x)*15,-top,top);
    this.vx+=(wanted-this.vx)*(1-Math.exp(-dt*(steer?22:30)));
    this.x=clamp(this.x+this.vx*dt,-8.9,8.9);
    if(Math.abs(this.x)>=8.9)this.vx=0;
    this.camX+=(this.x-this.camX)*(1-Math.exp(-dt*13));
    const wantSpeed=pace*(this.rush?1.58:1)*(.18+.82*(1-clamp(this.hit/.65,0,1)));
    this.speed+=(wantSpeed-this.speed)*(1-Math.exp(-dt*10));
    this.legs+=dt*(1.14+this.speed*.081);
    let oldYards=this.yards;
    this.yards+=dt*this.speed;
    this.score+=10*(Math.floor(this.yards)-Math.floor(oldYards));
    this.time=Math.max(0,this.time-dt);
    for(const item of this.items){
      if(item.z-this.yards>55)continue;
      if(item.out){item.out+=dt;continue}
      if(item.type==='red'){
        // A defender commits to a line on approach, then cannot track the final cut.
        if(item.z-this.yards<6.3&&!item.locked){
          item.locked=true;
          item.shift=clamp(this.x-item.home,-1,1)*Math.min(1.3,.52+.14*item.drive);
        }
        if(item.locked)item.x+=(item.home+item.shift-item.x)*(1-Math.exp(-dt*5));
        else item.x=item.home+Math.sin(item.phase+this.t*2.6)*.42;
      }
      const z=item.z-this.yards, gap=Math.abs(this.x-item.x);
      if(item.done||z>1.22)continue;
      if(item.type!=='red'){
        if(gap<1.86&&z>-.95){
          item.done=true;
          if(item.type==='clock'){this.time+=3;this.onEvent('clock',item)}
          else {this.charge=Math.min(1,this.charge+.5);this.score+=50;this.onEvent('bolt',item)}
        }
        if(z<=-.95)item.done=true;
        continue
      }
      if(Math.pow(gap/1.92,2)+Math.pow(z/1.22,2)<1){
        item.done=true;
        if(this.rush){
          item.out=.001;item.dir=item.x===this.x?1:Math.sign(item.x-this.x);
          this.score+=150;this.smashes++;this.onEvent('smash',item)
        }else if(!this.immune){
          this.time=Math.max(0,this.time-4);
          this.hit=.67;this.speed*=.19;this.immune=1.48;this.streak=0;this.onEvent('hit',item)
        }
      }else if(z<=-.95){
        item.done=true;
        if(gap<3.42&&!this.immune&&!this.rush){
          this.streak=Math.min(this.streak+1,5);this.dodges++;this.score+=100*this.streak;this.onEvent('juke',item)
        }
      }
    }
    if(this.yards>=(this.td+1)*100){
      this.td++;this.score+=1000;this.time+=5;this.generate();this.onEvent('td')
    }
    this.items=this.items.filter(o=>o.z>this.yards-5&&(!o.out||o.out<.55));
    if(this.time<=0){this.over=true;this.onEvent('end')}
  }
}
class Records {
  constructor(getStore){
    this.key='chungus-rush.high-scores.v1';this.rows=[];this.tag='YOU';this.live=true;
    try{this.store=getStore();this.read()}catch{this.live=false}
  }
  read(){
    if(!this.live)return;
    try{
      const data=JSON.parse(this.store.getItem(this.key)||'{}');
      if(Array.isArray(data.rows))this.rows=data.rows.filter(r=>r&&Number.isSafeInteger(r.score)&&r.score>=0&&Number.isSafeInteger(r.yd)&&Number.isSafeInteger(r.td)&&/^[A-Z0-9]{1,3}$/.test(r.name)).sort((a,b)=>b.score-a.score).slice(0,10);
      if(typeof data.tag==='string'&&/^[A-Z0-9]{1,3}$/.test(data.tag))this.tag=data.tag;
    }catch{this.rows=[]}
  }
  save(){
    try{this.store.setItem(this.key,JSON.stringify({rows:this.rows,tag:this.tag}))}catch{this.live=false}
  }
  get best(){return this.rows[0]?.score||0}
  add(run){
    this.read();
    const record={name:this.tag,id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),score:run.score,td:run.td,yd:Math.floor(run.yards)};
    this.rows.push(record);
    this.rows.sort((a,b)=>b.score-a.score||b.yd-a.yd);
    this.rows.length=Math.min(10,this.rows.length);
    this.save();return record
  }
  rename(id,name){
    if(!/^[A-Z0-9]{1,3}$/.test(name))return;
    this.read();this.tag=name;
    const row=this.rows.find(r=>r.id===id);if(row)row.name=name;
    this.save()
  }
}

// One simulation clock for both the player and the score verifier.
const RATE=60;
function seeded(seed){
  let n=seed;
  return ()=>((n=n*16807%2147483647)-1)/2147483646;
}
// -1, 0, 1 = keys. 2..1782 = absolute finger position in hundredths of a yard.
function advance(sim,command,burst){
  if(burst)sim.activate();
  if(command>1)sim.update(1/RATE,0,(command-892)/100);
  else sim.update(1/RATE,command);
}
export {RATE,seeded,Run,Records,advance};
