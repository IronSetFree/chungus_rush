'use strict';
const boardKey='chungus-rush.public-best.v1',playerKey='chungus-rush.player.v1';
let playerId,ownEntry=null,scoreView='online',viewId=0,lastPoll=0,loadingBoard=false;
function privatePlayer(){
  if(playerId)return playerId;
  try{
    playerId=localStorage.getItem(playerKey);
    if(!/^[a-f0-9-]{36}$/.test(playerId||'')){
      playerId=crypto.randomUUID();localStorage.setItem(playerKey,playerId)
    }
  }catch{playerId=crypto.randomUUID()}
  return playerId
}
try{ownEntry=localStorage.getItem(boardKey)}catch{}
function requestBoard(payload,timeout=8000){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
  let opts={cache:'no-store',signal:controller.signal};
  if(payload)Object.assign(opts,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  return fetch('/api/board',opts).then(async res=>{
    const body=await res.json();
    if(!res.ok)throw Object.assign(new Error(body.error),{notice:body.error});
    return body
  }).finally(()=>clearTimeout(timer))
}
async function newTicket(){
  try{
    let ticket=await requestBoard({action:'start',player:privatePlayer()},4000);
    if(Number.isInteger(ticket.seed)&&ticket.id)return ticket;
  }catch{}
  return null
}
function scoreTable(rows,personal){
  if(!rows.length)return '<div class="emptyBoard">'+icon('trophy')+'<h3>'+(personal?'No local runs yet':'First place is open')+'</h3><p>'+(personal?'Your completed runs will appear here.':'Finish a run, enter your initials and post the first score.')+'</p></div>';
  const list=rows.map((r,i)=>{
    const mine=personal?r.id===record?.id:r.id===ownEntry;
    const name=/^[A-Z0-9]{1,3}$/.test(r.name)?r.name:'---';
    const points=digits(Number(r.score));
    return '<tr class="'+(mine?'last':'')+'"><td><span class="place">'+(i+1)+'</span></td><td>'+name+(!personal&&mine?'<em>You</em>':'')+'</td><td>'+Number(r.yd)+'</td><td>'+Number(r.td)+'</td><td>'+points+'</td></tr>'
  });
  return '<table><thead><tr><th>Rank</th><th>Player</th><th>Yards</th><th>TD</th><th>Points</th></tr></thead><tbody>'+list.join('')+'</tbody></table>'
}
function board(){
  ++viewId;scoreView='online';loadingBoard=false;
  setModal('scores','Leaderboard',
    '<div id="switcher"><button data-do="online" aria-pressed="true">'+icon('trophy')+'Online</button>'+
    '<button data-do="local" aria-pressed="false">'+icon('stats')+'My runs</button></div>'+
    '<div id="rows"></div><div id="boardFooter"><span id="boardText" aria-live="polite"></span><button data-do="refresh" id="refresh" aria-label="Refresh leaderboard">'+icon('retry')+'Refresh</button></div>'+
    mainButton('start',mode==='over'?'Play again':'Start run')+links(textButton('close',mode==='over'?'Back to results':'Main menu')));
  changeBoard('online');
}
function changeBoard(kind){
  viewId++;scoreView=kind;loadingBoard=false;
  for(const b of document.querySelectorAll('#switcher button'))b.setAttribute('aria-pressed',String(b.dataset.do===kind));
  $('refresh').hidden=kind==='local';
  if(kind==='local'){
    scores.read();$('rows').innerHTML=scoreTable(scores.rows,true);$('boardText').textContent=savedNotice();
  }else{
    $('rows').innerHTML='<p class="loading">Loading scores…</p>';
    $('boardText').textContent='';reloadOnline();
  }
}
async function reloadOnline(){
  if(modal!=='scores'||scoreView!=='online'||loadingBoard)return;
  const token=viewId;loadingBoard=true;lastPoll=Date.now();
  $('refresh').disabled=true;
  try{
    const {rows}=await requestBoard();
    if(modal!=='scores'||token!==viewId)return;
    if(!Array.isArray(rows))throw Error();
    $('rows').innerHTML=scoreTable(rows,false);
    $('boardText').textContent='Top 10 · Best posted run per browser'
  }catch{
    if(modal!=='scores'||token!==viewId)return;
    if(!$('rows').querySelector('table'))$('rows').innerHTML='<div class="emptyBoard">'+icon('stats')+'<h3>Board unavailable</h3><p>Try refreshing or view your local runs.</p></div>';
    $('boardText').textContent='Offline · Scores may be out of date'
  }finally{
    if(modal==='scores'&&token===viewId){loadingBoard=false;$('refresh').disabled=false}
  }
}
setInterval(()=>{if(!document.hidden&&Date.now()-lastPoll>=15000)reloadOnline()},3000);
function showPosting(){
  const panel=$('submission');
  if(!panel)return;
  if(!ranked.ticket){
    panel.innerHTML='<p class="fine">This was an offline run. Reconnect and start a new run to post online.</p>';return
  }
  if(ranked.published){
    const info=ranked.published;
    panel.innerHTML='<div class="yourRank">'+icon('trophy')+'<span>'+(info.improved?'Posted · Rank #':'Best kept · Rank #')+Number(info.rank)+'</span><strong>'+digits(Number(info.best))+'</strong></div>';
    return
  }
  const tag=record.name==='YOU'?'':record.name;
  panel.innerHTML='<div class="shareForm"><label class="initials">Initials<input id="name" aria-label="Score initials" maxlength="3" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="ABC" value="'+tag+'"></label><button id="post" data-do="post">'+icon('trophy')+'Post score</button></div>'+
    '<p class="fine" id="postNote" role="status">Post your initials and run stats to the public leaderboard.</p>';
  const name=$('name');
  name.onfocus=()=>name.select();
  name.oninput=()=>{
    name.value=name.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,3);
    if(name.value){record.name=name.value;scores.rename(record.id,name.value)}
  };
  name.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();postScore()}};
  if(ranked.pending){name.disabled=true;$('post').disabled=true;$('postNote').textContent='Verifying your run…'}
}
async function postScore(){
  if(mode!=='over'||!ranked.ticket||ranked.pending||ranked.published||!$('name'))return;
  const name=$('name').value;
  if(!/^[A-Z0-9]{1,3}$/.test(name)){
    $('postNote').textContent='Enter 1–3 letters or numbers to post.';$('name').focus();return
  }
  const ticket=ranked;
  const attempt=record;
  ticket.pending=true;$('name').disabled=true;$('post').disabled=true;
  $('postNote').textContent='Verifying your run…';
  try{
    const msg=await requestBoard({action:'post',player:privatePlayer(),id:ticket.ticket.id,name,score:attempt.score,yd:attempt.yd,ticks:ticket.ticks,moves:ticket.moves},15000);
    if(!Number.isInteger(msg.rank)||msg.rank<1)throw Error();
    ticket.published=msg;ownEntry=msg.entry;
    try{localStorage.setItem(boardKey,ownEntry)}catch{}
    if(modal==='over'&&ranked===ticket){sound.play(msg.improved?'winner':'click');showPosting()}
    else if(modal==='scores'&&scoreView==='online')changeBoard('online')
  }catch(e){
    if(modal==='over'&&ranked===ticket&&$('postNote')){
      $('postNote').textContent=e.notice||'Score unconfirmed. Check your connection and try again.';
      $('name').disabled=false;$('post').disabled=false
    }
  }finally{ticket.pending=false}
}
