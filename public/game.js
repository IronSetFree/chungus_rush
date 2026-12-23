'use strict';
const $=id=>document.getElementById(id),icon=(n,cls='')=>'<svg aria-hidden="true" class="'+cls+'"><use href="#'+n+'"/></svg>';
const digits=value=>String(value).padStart(6,'0');
const mainButton=(action,label,symbol='play')=>'<button class="start" data-do="'+action+'"><span>'+icon(symbol)+label+'</span></button>';
const textButton=(action,label)=>'<button data-do="'+action+'">'+label+'</button>';
const links=(...children)=>'<div class="links">'+children.join('<i></i>')+'</div>';
const scores=new Records(()=>localStorage),field=new Stadium($('pitch'));
const controls=new Set(),touches=new Map();
let nudge=0,ranked,carry=0,burst=false;
let mode='menu', modal='',run,prev=0,countdown=0,banner=0,record=null,bestBefore=0,drag=null,nextSound=0,pausedFrom='',ready=0;
const popup=$('pop');
class AudioFX{
  constructor(){
    this.on=true;this.ctx=null;
    try{this.on=localStorage.getItem('chungus-rush.sound')!=='off'}catch{}
    this.icon()
  }
  icon(){
    $('audio').innerHTML=icon(this.on?'sound':'mute');
    $('audio').title=(this.on?'Mute':'Unmute')+' (M)';$('audio').setAttribute('aria-label',this.on?'Mute sound':'Enable sound')
  }
  init(){
    if(!this.on)return;
    try{
      if(!this.ctx){
        const Audio=window.AudioContext||window.webkitAudioContext;
        this.ctx=new Audio();
        this.noise=this.ctx.createBuffer(1,this.ctx.sampleRate*2,this.ctx.sampleRate);
        const data=this.noise.getChannelData(0);let last=0;
        for(let i=0;i<data.length;i++){last=.68*last+.32*(Math.random()*2-1);data[i]=last}
      }
      if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{})
    }catch{}
  }
  tone(f,end,d=.13,vol=.09,after=0,type='triangle'){
    const c=this.ctx;if(!c||!this.on)return;
    const osc=c.createOscillator(),gain=c.createGain(),t=c.currentTime+after;
    osc.type=type;osc.frequency.setValueAtTime(f,t);osc.frequency.exponentialRampToValueAtTime(end,t+d);
    gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(vol,t+.012);gain.gain.exponentialRampToValueAtTime(.0001,t+d);
    osc.connect(gain);gain.connect(c.destination);osc.start(t);osc.stop(t+d+.01)
  }
  hiss(duration,volume,frequency){
    const c=this.ctx;if(!c||!this.on||!this.noise)return;
    const a=c.createBufferSource(),f=c.createBiquadFilter(),v=c.createGain(),t=c.currentTime;
    a.buffer=this.noise;f.type='lowpass';f.frequency.value=frequency;
    a.connect(f);f.connect(v);v.connect(c.destination);
    v.gain.setValueAtTime(0,t);v.gain.linearRampToValueAtTime(volume,t+duration*.13);v.gain.exponentialRampToValueAtTime(.0001,t+duration);
    a.start();a.stop(t+duration)
  }
  play(event){
    if(!this.on||!this.ctx)return;
    const notes={click:[420,700],start:[330,495,660],juke:[680,980],td:[392,523,659,784,1046],end:[494,392,294,196],winner:[392,494,587,784,988,1175],bolt:[660,830,1100],clock:[880,1175,1760],go:[900,1200]};
    if(notes[event])notes[event].forEach((n,i)=>this.tone(n,n,.28,.13,i*(event==='click'?.04:.093)));
    if(event==='td'||event==='winner')this.hiss(1.75,.44,1150);
    if(event==='hit'||event==='smash'){this.hiss(.48,.75,850);this.tone(175,39,.46,.34)}
    if(event==='rush'){this.hiss(1.4,.36,1800);this.tone(84,565,.75,.16)}
    if(event==='tick')this.tone(440,390,.17,.12);
    if(event==='step')this.hiss(.14,.08,410)
  }
  toggle(){
    this.on=!this.on;this.icon();this.init();
    try{localStorage.setItem('chungus-rush.sound',this.on?'on':'off')}catch{}
    this.play('click')
  }
}
const sound=new AudioFX();
function high(){scores.read();$('high').textContent=digits(scores.best)}
high();
for(let i=0;i<23;i++){
  let particle=document.createElement('i');
  particle.style.cssText='left:'+(Math.random()*94)+'%;top:'+(35+Math.random()*80)+'%;--w:'+(2+Math.random()*6)+'px;--d:'+(1.6+Math.random()*3.5)+'s;--t:-'+(Math.random()*8)+'s';
  $('embers').append(particle)
}
function setModal(kind,title,html,close=true){
  modal=kind;$('close').hidden=!close;
  $('content').innerHTML='<h2 id="heading">'+title+'</h2>'+html;
  if(!popup.open)popup.showModal();
  popup.scrollTop=0;
  const el=popup.querySelector('.start')||$('close');
  el.focus({preventScroll:true})
}
function hideDialog(){
  if(popup.open)popup.close();modal='';$('content').textContent=''
}
function savedNotice(){return scores.live?'Top 10 runs on this browser':'Storage unavailable. Scores last for this session.'}
function help(){
  const touch=matchMedia('(pointer:coarse)').matches;
  const line=(symbol,txt)=>'<div class="instr"><div>'+symbol+'</div><span>'+txt+'</span></div>';
  setModal('help','How to play',
    '<p>Run as Monangai. Score as many touchdowns as you can before the clock hits zero.</p>'+
    line('<kbd>A</kbd><kbd>D</kbd>','Use A / D, the arrow keys or drag to steer. A tackle costs <strong>4 seconds</strong>.')+
    line(icon('bolt','cyan'),(touch?'Tap Rush or press Space':'Press Space or tap Rush')+' to smash through defenders for <strong>150 points</strong> each. Blue bolts refill half your meter.')+
    line(icon('clock'),'Grab a clock for <strong>+3 seconds</strong>. Every 100 yards earns a touchdown, <strong>1,000 points</strong> and <strong>+5 seconds</strong>.')+
    line(icon('trophy'),'Each yard scores 10 points. A close dodge earns 100 extra, stacking up to <strong>5×</strong> until you get tackled.')+
    (mode==='pause'?mainButton('resume','Resume'):mainButton('start','Start run'))+
    '<p class="fine">Esc or P pauses the run. M toggles sound.</p>')
}
function resetInput(){nudge=0;controls.clear();touches.clear();drag=null;document.querySelectorAll('.down').forEach(el=>el.classList.remove('down'))}
function menu(){
  resetInput();hideDialog();mode='menu';high();
  $('field').hidden=true;$('menu').hidden=false;$('stop').hidden=true;
  $('call').textContent='';record=null;run=null
}
function pause(){
  if(mode!=='play'&&mode!=='count')return;
  pausedFrom=mode;mode='pause';resetInput();
  setModal('pause','Paused','<p>'+digits(run.score)+' points &nbsp; / &nbsp; '+Math.floor(run.yards)+' yards</p>'+mainButton('resume','Resume')+links(textButton('help','Controls'),textButton('start','Restart'))+links(textButton('menu','Main menu'))+'<p class="fine">Finish your run to post a score.</p>')
}
function resume(){
  hideDialog();resetInput();mode=pausedFrom;prev=performance.now();
  if(mode==='play'){mode='count';countdown=.71;ready=1;announce('READY','',.86)}
}
function results(){
  const rank=scores.rows.findIndex(r=>r.id===record.id)+1;
  const line=run.score>bestBefore?'New personal best!':rank?'Local rank #'+rank:'Best  '+digits(scores.best);
  setModal('over',"Time’s up",'<p class="tag">'+line+'</p><div class="bigPoints">'+digits(run.score)+'</div>'+
    '<div class="result"><span>Yards<b>'+Math.floor(run.yards)+'</b></span><span>TDs<b>'+run.td+'</b></span><span>Jukes<b>'+run.dodges+'</b></span><span>Smashes<b>'+run.smashes+'</b></span></div>'+
    '<div id="submission"></div>'+
    '<p class="fine">'+(rank&&scores.live?'Saved on this browser.':savedNotice())+'</p>'+
    mainButton('start','Play again','retry')+links(textButton('scores','Leaderboard'),textButton('menu','Main menu')),false);
  showPosting()
}
function closePopup(){
  if(modal==='scores'&&mode==='over'){results();return}
  if(modal==='over'){menu();return}
  if(mode==='pause'){resume();return}
  hideDialog()
}
function announce(big,small,duration){
  banner=duration;const call=$('call');call.classList.remove('pop');call.textContent=big;
  if(small){const sub=document.createElement('small');sub.textContent=small;call.appendChild(sub)}
  void call.offsetWidth;call.classList.add('pop')
}
function triggered(event,item){
  if(event==='end'){
    mode='over';resetInput();record=scores.add(run);sound.play(run.score>bestBefore?'winner':'end');results();return
  }
  field.effect(event,run,item);sound.play(event);
  if(event==='td')announce('TOUCHDOWN!','+1,000 PTS   /   +5 SEC',1.13);
  if(event==='rush'&&banner<.3)announce('RUSH!','',.54)
}
async function start(){
  if(mode==='loading')return;
  hideDialog();mode='loading';resetInput();
  const pending=newTicket();
  const wait=setTimeout(()=>{if(mode==='loading')announce('GET READY','',4)},400);
  $('menu').hidden=true;$('field').hidden=false;$('stop').hidden=true;
  $('call').textContent='';
  const next=await pending;
  clearTimeout(wait);
  if(!await assets){
    mode='menu';$('menu').hidden=false;$('field').hidden=true;$('stop').hidden=true;
    setModal('error','Load interrupted','<p>Some field artwork could not load. Reload to try again.</p>'+mainButton('reload','Reload'));return
  }
  sound.play('start');high();bestBefore=scores.best;record=null;
  ranked={ticket:next,ticks:0,moves:[],last:0,pending:false,published:null};
  carry=0;burst=false;
  run=new Run(triggered,next?seeded(next.seed):Math.random);
  field.dust=[];field.badges=[];field.flash=0;nextSound=0;
  $('menu').hidden=true;$('field').hidden=false;$('stop').hidden=false;
  mode='count';countdown=2.16;ready=3;prev=performance.now();
  field.resize();field.draw(run,0);updateHud();
  announce('3',matchMedia('(pointer:coarse)').matches?'DRAG TO STEER':'A / D TO STEER   ·   SPACE TO RUSH',2.2)
}
function updateHud(){
  // Skip text replacement on frames where the visible value is unchanged.
  const put=(id,value)=>{const node=$(id);if(node.textContent!==value)node.textContent=value};
  put('points',digits(run.score));put('best',digits(Math.max(bestBefore,run.score)));
  put('time',String(Math.ceil(run.time)).padStart(2,'0'));
  $('clockBox').classList.toggle('low',run.time<=8);
  put('driveNo','Drive '+(run.td+1));
  put('yards',Math.ceil(100-run.yards%100)+' YD');
  $('distance').style.transform='scaleX('+(run.yards%100/100)+')';
  $('meter').style.transform='scaleX('+(run.rush?run.rush/RUSH_TIME:run.charge)+')';
  $('boost').classList.toggle('charged',run.charge===1||run.rush>0);
  put('boostLabel',run.rush?'Rushing':run.charge===1?'Rush ready':'Rush '+Math.floor(run.charge*100)+'%');
}
function frame(now){
  const delta=Math.max(0,(now-prev)/1000);prev=now;
  if(mode==='play'||mode==='count'){
    if(delta>1.5){pause();requestAnimationFrame(frame);return}
    const dt=Math.min(delta,.25);
    if(banner>0&&(banner-=dt)<=0)$('call').textContent='';
    if(mode==='count'){
      countdown-=dt;
      if(countdown<=0){
        mode='play';sound.play('go');announce('GO!','',.51)
      }else if(ready!==Math.ceil(countdown/.72)){
        ready=Math.ceil(countdown/.72);sound.play('tick');announce(String(ready),'',.85)
      }
    }else{
      const left=controls.has('arrowleft')||controls.has('a')||[...touches.values()].includes(-1);
      const right=controls.has('arrowright')||controls.has('d')||[...touches.values()].includes(1);
      let direction=Number(right)-Number(left);
      if(!direction&&nudge&&!drag)direction=Math.sign(nudge);
      nudge=Math.sign(nudge)*Math.max(0,Math.abs(nudge)-dt);
      carry+=dt*RATE;
      const ticks=Math.floor(carry),old=Math.ceil(run.time);
      carry-=ticks;
      const command=direction||!drag?direction:Math.round(drag.target*100)+892;
      for(let i=0;i<ticks&&!run.over;i++){
        if(ranked.ticket&&(command!==ranked.last||burst))ranked.moves.push([ranked.ticks,command,Number(burst)]);
        ranked.last=command;ranked.ticks++;
        advance(run,command,burst);burst=false;
      }
      if(run.time<6&&Math.ceil(run.time)!==old&&run.time>0)sound.play('tick');
      if(run.legs*2>nextSound){nextSound=Math.ceil(run.legs*2);sound.play('step')}
    }
    field.draw(run,dt);updateHud()
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame);
function rush(){if(mode==='play')burst=true}
function syncFull(){
  const active=document.fullscreenElement||document.webkitFullscreenElement;
  $('full').innerHTML=icon(active?'collapse':'expand');
  $('full').title=(active?'Exit fullscreen':'Fullscreen')+' (F)';
  $('full').setAttribute('aria-label',active?'Exit fullscreen':'Fullscreen')
}
if(!document.fullscreenEnabled&&!document.webkitFullscreenEnabled)$('full').hidden=true;
async function fullscreen(){
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else if(document.webkitFullscreenElement)document.webkitExitFullscreen();
    else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();
    else document.documentElement.webkitRequestFullscreen()
  }catch{$('full').hidden=true}
}
document.addEventListener('fullscreenchange',syncFull);document.addEventListener('webkitfullscreenchange',syncFull);
const actions={post:postScore,refresh:reloadOnline,local:()=>changeBoard("local"),online:()=>changeBoard("online"),start,close:closePopup,menu,help,scores:board,fullscreen,pause,resume,sound:()=>sound.toggle(),boost:rush,reload:()=>location.reload()};
document.addEventListener('click',e=>{
  const action=e.target.closest('[data-do]')?.dataset.do;
  if(!action)return;
  sound.init();if(!['start','boost','sound'].includes(action))sound.play('click');
  actions[action]()
});
popup.addEventListener('cancel',e=>{e.preventDefault();closePopup()});
popup.addEventListener('click',e=>{
  if(e.target!==popup||modal==='over')return;
  const b=popup.getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closePopup()
});
window.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey)return;
  const k=e.key.toLowerCase();
  if(e.target.tagName==='INPUT'){
    if(k==='enter'||k==='escape'){e.preventDefault();e.target.blur()}
    return
  }
  if(e.repeat&&['p','escape','m','f',' ','enter'].includes(k)){e.preventDefault();return}
  if(k==='m'){sound.toggle();return}
  if(k==='f'&&!$('full').hidden){fullscreen();return}
  if(popup.open){
    if(k==='p'&&mode==='pause'){resume();e.preventDefault()}
    return
  }
  if(mode==='menu'){
    if((k===' '||k==='enter')&&e.target.tagName!=='BUTTON'){e.preventDefault();sound.init();start()}
    return
  }
  if(mode!=='play'&&mode!=='count')return;
  if(k==='p'||k==='escape'){e.preventDefault();pause();return}
  if(k===' '){e.preventDefault();rush();return}
  if(['arrowleft','arrowright','a','d'].includes(k)){if(!controls.has(k))nudge=(k==="a"||k==="arrowleft")?-.09:.09;controls.add(k);e.preventDefault()}
});
window.addEventListener('keyup',e=>controls.delete(e.key.toLowerCase()));
for(const button of document.querySelectorAll('[data-dir]')){
  button.onpointerdown=e=>{e.preventDefault();button.setPointerCapture(e.pointerId);button.classList.add('down');touches.set(e.pointerId,+button.dataset.dir);nudge=button.dataset.dir*.16};
  button.onclick=e=>{if(!e.detail)nudge=button.dataset.dir*.16};
  button.onlostpointercapture=e=>{button.classList.remove('down');touches.delete(e.pointerId)}
}
const pitch=$('pitch');
pitch.onpointerdown=e=>{
  if((mode!=='play'&&mode!=='count')||drag)return;
  nudge=0;pitch.setPointerCapture(e.pointerId);drag={id:e.pointerId,origin:e.clientX,home:run.x,target:run.x}
};
pitch.onpointermove=e=>{
  if(e.pointerId!==drag?.id)return;
  const offset=e.clientX-drag.origin;drag.target=clamp(drag.home+offset/(field.scale*.56),-8.9,8.9);
  if(Math.abs(drag.target)===8.9){drag.home=drag.target;drag.origin=e.clientX}
};
pitch.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null};
window.addEventListener('resize',()=>{field.resize();if(run)field.draw(run,0)});
window.addEventListener('blur',pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('storage',high);
