const API_BASE=(window.MIDTOWN_API_BASE||location.origin).replace(/\/$/,''); const apiURL=p=>API_BASE+p;
const app=document.querySelector('#app');const $=s=>document.querySelector(s);const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const D=['Accessible','Moderate','Challenging','Expert'];let socket=null,reconnect=null,roomClock=null,roomState=null;let mode='home',cas=null,room=null,token='',adminKey=sessionStorage.getItem('adminKey')||'',poller=null,clock=null,signature='',noticeTimer,bank=[];
function notice(s){$('#notice').textContent=s;$('#notice').classList.add('show');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('#notice').classList.remove('show'),4500)}
async function api(path,data,headers={}){const r=await fetch(apiURL(path),{method:data===undefined?'GET':'POST',headers:{'Content-Type':'application/json','X-Session':token,...headers},body:data===undefined?undefined:JSON.stringify(data)});if(!r.ok){let j=await r.json().catch(()=>({error:'Request failed'}));throw Error(j.error)}return r.json()}
const auth=()=>({'X-Admin-Key':adminKey});const btn=(label,action,primary=false,extra='')=>`<button type="button" data-action="${action}" class="${primary?'primary':''}" ${extra}>${label}</button>`;const corner=`<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 1 Q35 25 63 32 Q35 38 32 63 Q29 38 1 32 Q29 25 32 1Z"/><path d="M9 9 Q10 16 17 17 Q10 18 9 25 Q8 18 1 17 Q8 16 9 9Z"/></svg>`;
function frame(inner,cls='',title=false){app.innerHTML=`<section class="frame ${cls}"><div class="orn">${corner.repeat(4)}</div>${title?'<span class="eyebrow">Midtown Presents</span>':''}${inner}</section>`}
let tvWakeLock = null;
let wakeRequestPending = false;
let tvAwake = false;

async function keepTVAwake() {
  if (!tvAwake || document.visibilityState !== 'visible' || !navigator.wakeLock ||
      wakeRequestPending || (tvWakeLock && !tvWakeLock.released)) return;
  wakeRequestPending = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (tvAwake && document.visibilityState === 'visible') tvWakeLock = lock;
    else await lock.release();
  } catch {
    // Browsers may decline when the battery is low or the screen is hidden.
  } finally {
    wakeRequestPending = false;
  }
}

function releaseTVScreen() {
  tvAwake = false;
  const lock = tvWakeLock;
  tvWakeLock = null;
  if (lock && !lock.released) lock.release().catch(() => {});
}

document.addEventListener('visibilitychange', keepTVAwake);
function reset(){releaseTVScreen();clearInterval(poller);clearInterval(clock);clearInterval(roomClock);clearTimeout(reconnect);if(socket){socket.onclose=null;socket.close();socket=null}poller=clock=roomClock=null;roomState=null;signature='';document.body.classList.remove('player')}
function setupGuide(f,kind){
 const names={casual:'Casual TV',host:'Multiplayer',points:'Points Championship',standing:'Last Player Standing',bracket:'Head-to-head bracket'};
 const descriptions={
 casual:'Play along on the TV without phones or scores. Answers appear automatically. Set the question count to zero to keep playing through the shift.',
 host:'Players join on their phones and compete on a shared leaderboard. Choose whether speed counts and who advances the game after each reveal.',
 points:'Each correct answer earns one point. Tied leaders play sudden-death overtime, then closest estimate wins. Mercy can end play even when a comeback is possible.',
 standing:'A wrong answer costs one life. If everyone would be eliminated, the group gets a fresh question. At the limit, most lives wins. A closest estimate breaks ties.',
 bracket:'One pair plays at a time. Each correct answer earns one point. Winners advance. Ties go to overtime, then estimation. A player who misses the entire match forfeits if their opponent submitted.'
 };
 const tournament=!!f.format,format=tournament?f.format.value:kind;
 const speed=f.scoring?.value==='speed',automatic=f.advance?.value==='auto'||f.autoplay?.checked;
 const details=[],add=(name,value)=>details.push([name,value]);
 const list=k=>Array.from(f[k].selectedOptions,o=>o.value==='All'?'All eligible':o.value).join(', ')||'All eligible';
 const count=f.count.value;
 if(tournament)add('Specialty bank',f.bank.value||'Choose a specialty bank to play');
 else{
   add('Collections',list('collection'));add('Topics',list('topic'));add('Difficulty',f.difficulty.value);
   add('Question order',f.preferUnplayed.checked?'Less-played first':'Random');
 }
 add('Length',format==='bracket'?(f.matchLength?.value||3)+' questions per matchup':count===''?'Enter a count':Number(count)===0?(format==='casual'?'Continuous marathon':'Entire eligible pool'):(tournament?'':'Up to ')+count+(format==='points'?' regulation questions':format==='standing'?' regular questions plus a reserve':' questions'));
 add('Timing',(f.seconds.value||'?')+'s to answer · '+(f.reveal.value||'?')+'s reveal');
 if(format==='casual'){
   add('Breaks',Number(f.intermissionEvery.value)?(f.intermissionSeconds.value||'?')+'s every '+f.intermissionEvery.value+' questions':'Off');
 }else{
   add('Answers',speed||f.policy.value==='immediate'?'First answer locks':'Change until time runs out');
   add('Next question',automatic?'Automatic after reveal':'Host advances after standings');
   if(format==='host')add('Scoring',speed?'Accuracy + speed · up to 1,000 points':'Accuracy only · 1,000 per correct answer');
 }
 if(tournament){
   if(format!=='bracket'){
     const n=Number(count),stops=({balanced:[25,50,75,100],gradual:[40,70,90,100],advanced:[10,30,60,100]})[f.progression.value];
     let used=0;
     if(n>=6){
       const ranges=['Fan','Contender','Specialist','Champion'].map((name,i)=>{
         const end=i===3?n:Math.min(n-3+i,Math.max(used+1,Math.round(n*stops[i]/100)));
         const label=name+' '+(used+1)+(end===used+1?'':'–'+end);used=end;return label;
       });
       add('Question order',ranges.join(' · '));
       add('Full timer estimate',Math.ceil(n*(+f.seconds.value + +f.reveal.value)/60)+' min before pauses and ties');
     }
   }else add('Draw',f.seeding?.value==='manual'?'Host sets seed order in lobby':'Random');
   if(format==='standing')add('Starting lives',(f.lives.value||'Choose lives')+(f.skipMiss?.checked?' · skips cost nothing':' · skips cost a life'));
   if(format==='points'){
     add('Mercy rule',f.mercy.checked?(f.margin?.value||4)+'-point lead after '+(f.minimum?.value||20)+' questions and a completed Champion question':'Off');
     add('Mathematical clinch',f.clinch?.checked?'End when the lead exceeds questions left':'Off');
   }
   add('Audience',f.audience?.checked?'Votes do not count toward scores':'Off');
   add('Ties',(format==='standing'?'Most lives, then ':'Up to '+(f.overtime?.value??3)+' overtime, then ')+(f.attempts?.value||3)+' estimates maximum. Missing guesses rank last. Unresolved ties or no guesses use the pregame random draw.');
   if(format==='bracket')add('Shared tiebreak pool','Fresh questions only. If a role runs out, move to the next tiebreaker.');

 }
 return {title:names[format],description:descriptions[format],details};
}
function updateGuide(form){
 if(!form?.querySelector?.('.game-review'))return;
 const f=form.elements;
 if(f.scoring)f.policy.disabled=f.scoring.value==='speed';
 const {title,description,details}=setupGuide(f,mode);
 form.querySelector('.mode-intro').textContent=description;
 form.querySelector('.game-review').innerHTML='<h3>'+esc(title)+' · Settings</h3><dl>'+details.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>';
}
function tournamentInfo(s){
 const t=s.tournament;
 const title=t.format==='standing'?'Last Player Standing':t.format==='bracket'?'Head-to-head bracket':'Points Championship';
 const rules=t.format==='standing'?`${t.lives} lives · ${t.scheduled} questions. Wrong answers cost a life. Skips ${t.skipMiss?'are free':'cost a life'}. All out together? Replay. Most lives at the limit wins.`:
 t.format==='bracket'?`One match at a time · ${t.matchLength} questions. One point per correct answer. Rejoin by the end of your match. No submissions forfeits against an answering player. Shared tiebreakers skip to the next rule if exhausted.`:
 `${t.scheduled} questions · 1 point per correct answer. ${t.clinch?'An unbeatable lead wins.':''} ${t.mercy?'Mercy at a '+t.margin+'-point lead after '+t.minimum+' questions and a Champion answer.':''}`;
 return `<p><strong>${title} · ${esc(t.bank)}</strong></p>`+(s.phase==='lobby'?`<p>${rules} ${t.format==='standing'?'':'Tied leaders play up to '+t.overtime+' overtime questions.'} Closest estimate wins, up to ${t.attempts} rounds. Missing guesses rank last. A pregame random draw settles remaining ties or all missing. Audience ${t.audience?'on':'off'}. Rejoin on the same device. The timer keeps running.</p>${s.host&&t.seeding==='manual'?'<label>Seed order, one exact nickname per line after all players join<textarea id="seeds"></textarea></label>':''}`:'');
}
function drawBoard(t){
 return `<h3>Stage ${t.stage} · Match ${(t.cursor||0)+1} · ${t.round>t.matchLength?'Tiebreaker':'Question '+t.round+' of '+t.matchLength}</h3>
 ${t.byes.length?'<p>Advance by bye · '+t.byes.map(esc).join(', ')+'</p>':''}
 ${t.matches.map((m,i)=>`<p>${m.sides.map(x=>esc(x.name)+' ('+x.points+')').join(' vs ')} · ${m.winner?esc(m.winner)+' advances':i===t.cursor?'Playing':'Waiting'}</p>`).join('')}
 ${t.completed?.length?'<details><summary>Completed matches</summary>'+t.completed.map(x=>'<p>'+esc(x)+'</p>').join('')+'</details>':''}`;
}
function tournamentSetup(){
  reset();mode='tournament';
  frame(`${btn('← Home','home')}<h2>Tournament</h2>
    <form class="setup" id="championship"><p class="wide mode-intro"></p>
    ${field('Format','<select name="format"><option value="points">Points Championship</option><option value="standing">Last Player Standing</option><option value="bracket">Head-to-head bracket</option></select>')}
    <label class="field" style="display:none" hidden>Starting lives<input type="number" name="lives" value="3" min="1" max="10" disabled></label>
    ${field('Host or admin key',`<input type="password" name="key" required value="${esc(adminKey)}">`)}
    ${btn('Browse specialty banks','browse-cards',true)}
    ${field('Tournament bank','<select required name="bank"><option value="">Load banks first</option></select>')}
    ${field('Length','<select name="preset"><option value="12">Quick Challenge · 12</option><option value="24">Standard · 24</option><option value="40" selected>Full Championship · 40</option><option value="custom">Custom · 6 or more</option></select>')}
    ${field('Scheduled questions','<input name="count" type="number" min="6" max="10000" value="40" required>')}
    ${field('Difficulty progression','<select name="progression"><option value="balanced">Balanced · equal time at each level</option><option value="gradual">Gradual · more familiar questions</option><option value="advanced">Advanced · more specialist questions</option></select>',true)}
    <p class="wide small" id="tier-help">Fan · recognize the basics. Contender · tell similar details apart. Specialist · connect less familiar facts. Champion · reason through deeper clues. See exact question ranges below.</p>
    <label class="field" hidden>Questions per match<input name="matchLength" type="number" min="1" max="15" value="5" disabled required></label>
    <label class="field" hidden>Seeding<select name="seeding" disabled><option value="random">Random</option><option value="manual">Manual in lobby</option></select></label>
    ${field('Answer policy','<select name="policy"><option value="immediate">First answer locks</option><option value="revisable">Revise until close</option></select>')}
    ${field('Question seconds','<input type="number" name="seconds" min="5" max="180" required value="30">')}
    ${field('Reveal seconds','<input type="number" name="reveal" min="3" max="60" required value="10">')}
    <label><input type="checkbox" name="mercy"> Allow an early mercy victory</label>
    <label><input type="checkbox" name="clinch" checked> End when nobody can catch the leader</label>
    ${field('Mercy lead (points)','<input name="margin" type="number" value="4" min="1" max="100" required>')}
    ${field('Earliest mercy question (Champion tier also required)','<input name="minimum" type="number" value="20" min="1" max="40" required>')}
    <label hidden><input name="skipMiss" type="checkbox" disabled> Keep a life on a missed submission</label>
    ${field('Overtime questions before estimates','<input name="overtime" type="number" value="3" min="0" max="10" required>')}
    ${field('Maximum estimate rounds','<input name="attempts" type="number" value="3" min="1" max="6" required>')}
    <label><input type="checkbox" name="audience" checked> Allow audience votes</label>
    <label><input type="checkbox" name="autoplay"> Automatically advance after reveal</label>
    <p class="wide small" id="format-help">Choose a specialty bank above. Your selections are summarized below.</p>
    <section class="wide game-review" aria-live="polite"></section><button class="primary wide">Open tournament lobby</button></form>`,'',true);
  syncFormat($('#championship'));
}
function finale(s,controls){
  const open=s.phase==='question',can=s.me?.eligible&&!s.paused&&!s.me.locked;
  frame(`<h2>Closest estimate wins</h2><p>${esc(s.question.question)}</p>${s.tournament?.active?.length?'<p>'+esc(s.tournament.active.join(' · '))+'</p>':''}
  ${open?(can?`<form id="estimate"><label>Your estimate · ${s.question.units?esc(s.question.units)+" ("+esc(s.question.minimum)+" to "+esc(s.question.maximum)+", "+esc(s.question.precision)+" decimal places)":"up to three decimals"}<input name="estimate" type="number" required step="${10**(-Number(s.question.precision??3))}" ${s.question.units?'min="'+esc(s.question.minimum)+'" max="'+esc(s.question.maximum)+'"':''}></label><button class="primary">Submit</button></form>`:'<p>Waiting for estimates to close</p>'):`<h3>Answer · ${esc(s.question.answer)}</h3><p>${esc(s.question.explanation)}</p>${s.estimates.map(x=>`<p>${esc(x.name)} · ${esc(x.value??'No answer')}${x.distance!=null?' · off by '+esc(x.distance):''}</p>`).join('')}`}
  ${open&&s.me?.choice!=null?'<p>Saved · '+esc(s.me.choice)+'</p>':''}
  ${meter(s.remaining,open?s.seconds:s.revealSeconds)}${controls}`,'lobby',true);
}
function home(){reset();mode='home';history.replaceState({},'',location.pathname);frame(`<div class="brand"><h1><span class="house">Midtown House</span><br><span class="trivia">Trivia</span></h1><div class="rule">✦</div><p class="kicker">A little knowledge goes a long way</p></div><div class="modegrid"><div class="mode tvmode"><span class="kicker" style="color:var(--petrol)">The everyday show</span><strong>Casual TV</strong><span>Continuous trivia. No host or phones required.</span><div class="modeactions">${btn('Start TV','quick-tv',true)}${btn('Settings','setup-casual')}</div></div><button class="mode" data-action="setup-host"><span class="kicker" style="color:var(--petrol)">Special event / Live competition</span><strong>Multiplayer</strong><span>Gather your people and put your knowledge to the test.</span></button><button class="mode tournament-strip" data-action="tournament"><strong>Tournament</strong><span>Points Championship · Last Player Standing · Head-to-head bracket</span></button></div><div class="homefoot">${btn('Join or rejoin','join')}${btn('Question bank','admin')}</div>`,'home',true)}
const opts=(arr,val)=>arr.map(x=>`<option ${x===val?'selected':''}>${esc(x)}</option>`).join('');const field=(label,html,wide=false)=>`<label class="field ${wide?'wide':''}"><span>${label}</span>${html}</label>`;
function setup(kind){reset();mode=kind;const c=kind==='casual',saved=c?tvConfig():{};frame(`<div class="toolbar">${btn('← Home','home')}</div><h2>${c?'Casual TV':'Host a game'}</h2><form class="setup" id="setupform"><p class="wide mode-intro"></p><button type="button" class="primary wide" data-action="browse-cards">✦ Browse collections & topics</button>${field('Collection',multiFilter('collection',saved.collection))}${field('Topic',multiFilter('topic',saved.topic))}${field('Difficulty',`<select name="difficulty">${opts([...new Set(['All',saved.difficulty||'All'])],saved.difficulty)}</select>`)}${field('Number of questions (0 = marathon)',`<input name="count" type="number" min="0" max="10000" value="${saved.count??(c?0:20)}" required>`)}${field('Question time (seconds)',`<input name="seconds" type="number" min="5" max="180" value="${saved.seconds??(c?45:30)}" required>`)}${field('Reveal time (seconds)',`<input name="reveal" type="number" min="3" max="60" value="${saved.reveal??10}" required>`)}${c?field('Questions between breaks (0 = off)',`<input name="intermissionEvery" type="number" min="0" max="1000" value="${saved.intermissionEvery??15}">`)+field('Break length (seconds)',`<input name="intermissionSeconds" type="number" min="5" max="300" value="${saved.intermissionSeconds??60}">`):field('Scoring','<select name="scoring"><option value="accuracy">Accuracy only</option><option value="speed">Accuracy + speed</option></select>')}${c?'':field('After reveal','<select name="advance"><option value="auto">Automatically play next question</option><option value="manual">Wait for host</option></select>')+field('Accuracy-only answers','<select name="policy"><option value="immediate">Lock first answer</option><option value="revisable">Allow changes until answers close</option></select>')}${field('Host / TV key',`<input name="key" type="password" value="${esc(adminKey)}" required>`,true)}<label class="check wide"><input name="preferUnplayed" type="checkbox" ${saved.preferUnplayed===false?'':'checked'}> Prioritize less-played questions</label><p class="small wide" id="availability">Enter your host key for eligible counts. Use the board to pick multiple categories.</p><section class="wide game-review" aria-live="polite"></section><button class="primary wide" type="submit">${c?'Save settings & begin TV':'Create room'}</button></form>`,'',true);updateGuide($('#setupform'));refreshOptions()}
function readLocal(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function writeLocal(key,val){try{localStorage.setItem(key,JSON.stringify(val))}catch{}}
function tvConfig(){return {...{collection:'All',difficulty:'All',count:0,seconds:45,reveal:10,intermissionEvery:15,intermissionSeconds:60,preferUnplayed:true,verifiedOnly:true},...readLocal('midtown-tv-config',{}),verifiedOnly:true}}
async function startTV(cfg){casualStart(await api('/api/casual',cfg,auth()))}
let optionRequest=0;
function multiFilter(key,value){
  const saved=[].concat(value||[]).filter(x=>x!=='All');
  return `<select multiple size="4" name="${key}"><option value="All" ${saved.length?'':'selected'}>All eligible</option>${saved.map(v=>`<option selected>${esc(v)}</option>`).join('')}</select>`;
}
function filters(form){
  const result={difficulty:form.elements.difficulty.value};
  for(const k of ['collection','topic']){
    const values=Array.from(form.elements[k].selectedOptions,x=>x.value).filter(v=>v!=='All');
    result[k]=values.length?values:'All';
  }
  return result;
}
async function refreshOptions(){
  const form=$('#setupform'), seq=++optionRequest;
  if(!form?.elements.key.value)return;
  const selected=filters(form);
  try {
    const result=await api('/api/options',{...selected,verifiedOnly:true,mode:mode==='casual'?'casual':'competitive'},{'X-Admin-Key':form.elements.key.value});
    if(seq!==optionRequest || !form.isConnected)return;
    let stale=false;
    for(const k of ['collection','topic','difficulty']){
      const select=form.elements[k], items=result[k];
      if(!select || !Array.isArray(items))continue;
      const values=[].concat(selected[k]);
      select.innerHTML='<option value="All">All eligible</option>'+items.map(x=>`<option value="${esc(x.name)}">${esc(x.name)} (${x.count})</option>`).join('');
      for(const opt of select.options)opt.selected=values.includes(opt.value);
      if(select.selectedOptions.length!==values.length){select.value='All';stale=true}
    }
    if(stale){notice('Unavailable selection cleared. Check your filters.');return refreshOptions()}
    updateGuide(form);
    const n=result.eligibleCount;
    $('#availability').textContent=n ? n+' eligible questions'+(Number(form.elements.count.value)>n?' · game limited to available questions':'')+' · Use the board to pick multiple categories.' : 'No eligible questions. Clear filters or check mode eligibility in Question bank.';
  }catch(e){if(seq===optionRequest && form.isConnected)notice(e.message)}
}
async function quickTV(){if(!adminKey){setup('casual');return}await startTV(tvConfig())}
function meter(rem,max){return `<div class="meterrow"><div class="meter" role="progressbar" aria-label="Time remaining" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${Math.ceil(rem)}">${Array.from({length:32},(_,i)=>`<i class="${i<Math.ceil(32*rem/max)?'on':''}"></i>`).join('')}</div><span class="time">${Math.ceil(rem)} s</span></div>`}
function updateMeter(rem,max){const m=$('.meter');if(!m)return;m.setAttribute('aria-valuenow',Math.ceil(rem));m.querySelectorAll('i').forEach((x,i)=>x.classList.toggle('on',i<Math.ceil(32*rem/max)));$('.time').textContent=`${Math.ceil(rem)} s`}
function game(q,index,total,phase,remaining,max,controls='',player=false,choice=null,paused=false){const rev=phase==='reveal';const textClass=q.question.length>180?'xlong':q.question.length>110?'long':'';frame(`<header class="playhead"><div class="category">${esc(q.collection)}</div><div class="pagination">${String(index).padStart(2,'0')}${total?' / '+String(total).padStart(2,'0'):''}</div></header><div class="question"><div class="questiontext ${textClass}">${esc(q.question)}</div></div><div class="answers">${q.options.map((a,i)=>{let correct=rev&&i===q.answer,wrong=rev&&!correct,selected=choice===i;let inner=`<span class="letter ${'abcd'[i]}">${'ABCD'[i]}</span><span class="words">${esc(a)}${correct?'<span class="flag">✓ CORRECT</span>':selected?'<span class="flag">✓ SELECTED</span>':''}</span>`;let cl=`answer ${correct?'correct':''} ${wrong?'wrong':''} ${selected?'selected':''}`;return player?`<button class="${cl}" data-action="answer-${i}" ${rev||(!roomState?.spectator&&roomState?.policy!=='revisable'&&choice!==null)||paused?'disabled':''}>${inner}</button>`:`<div class="${cl}">${inner}</div>`}).join('')}</div><div class="reveal-slot">${rev?`<p class="revealtext">${esc(q.explanation||'Correct answer revealed.')}</p>`:''}</div>${meter(remaining,max)}${player?`<div class="statusline">${rev?'Answer revealed':paused?'Game paused':choice!==null?(roomState?.spectator?'Vote saved':'Answer saved'):'Choose one answer'}</div>`:''}${controls}`,'play')}
function mix(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function localQueue(qs,prefer=true){const hist=readLocal('midtown-tv-history',{});return mix(qs).sort((a,b)=>prefer?(hist[a.id]?.count||0)-(hist[b.id]?.count||0)||(hist[a.id]?.last||0)-(hist[b.id]?.last||0):0).map(q=>{const keys=mix([0,1,2,3]);return {...q,options:keys.map(i=>q.options[i]),answer:keys.indexOf(q.answer)}})}
let flushing=false;async function flushExposure(){if(flushing||!adminKey||!navigator.onLine)return;const events=readLocal('midtown-tv-events',[]).slice(0,500);if(!events.length)return;flushing=true;try{await api('/api/exposure',{events},auth());const done=new Set(events.map(x=>x.event));writeLocal('midtown-tv-events',readLocal('midtown-tv-events',[]).filter(x=>!done.has(x.event)))}catch{}finally{flushing=false}}
window.addEventListener('online',flushExposure);setInterval(flushExposure,60000);
function casualStart(payload){if(!payload.questions?.length)throw Error('No questions available.');reset();mode='casualPlay';tvAwake=true;keepTVAwake();cas={...payload,questions:localQueue(payload.questions,payload.config.preferUnplayed),index:0,phase:'question',paused:false,remaining:payload.config.seconds,deadline:Date.now()+payload.config.seconds*1000};casShow(true);flushExposure();clock=setInterval(casTick,150)}
function casShow(exposure=false){const q=cas.questions[cas.index%cas.questions.length],cfg=cas.config,total=cfg.count?Math.min(cfg.count,cas.questions.length):null;const controls=`<div class="toolbar tvcontrols">${btn(cas.paused?'Resume':'Pause','cas-pause')}${btn('Skip','cas-skip')}${btn('Restart','cas-restart')}${btn('Fullscreen','full')}${btn('Exit','home')}${!cfg.verifiedOnly?'<span class="draft-notice">DRAFT PREVIEW</span>':''}</div>`;if(cas.phase==='break'){frame(`<div class="brand"><div class="kicker">A brief intermission</div><h2>Time to compare notes.</h2><div class="rule">✦</div><p>The show resumes shortly.</p></div>${meter(cas.remaining,cfg.intermissionSeconds)}${controls}`,'lobby',true);return}if(exposure){const hist=Object.assign(Object.create(null),readLocal('midtown-tv-history',{})),h=hist[q.id]||{count:0};hist[q.id]={count:h.count+1,last:Date.now()};writeLocal('midtown-tv-history',hist);const events=readLocal('midtown-tv-events',[]);events.push({id:q.id,version:q.version,event:crypto.randomUUID()});writeLocal('midtown-tv-events',events)}game(q,cas.index+1,total,cas.phase,cas.remaining,cas.phase==='question'?cfg.seconds:cfg.reveal,controls)}
function startCasQuestion(){const cfg=cas.config;if(cas.index%cas.questions.length===0&&cas.index){const last=cas.questions.at(-1).id;cas.questions=localQueue(cas.questions,false);if(cas.questions.length>1&&cas.questions[0].id===last)[cas.questions[0],cas.questions[1]]=[cas.questions[1],cas.questions[0]]}cas.phase='question';cas.remaining=cfg.seconds;cas.deadline=Date.now()+cfg.seconds*1000;casShow(true)}
function casNext(){const cfg=cas.config;if(cas.phase==='break'){startCasQuestion();return}if(cas.phase==='question'){cas.phase='reveal';cas.remaining=cfg.reveal;cas.deadline=Date.now()+cfg.reveal*1000;casShow();return}cas.index++;if(cfg.count&&cas.index>=Math.min(cfg.count,cas.questions.length)){clearInterval(clock);releaseTVScreen();flushExposure();frame(`<h2>That’s a wrap.</h2><p>${cas.index} questions played.</p><div class="toolbar">${btn('Play again','cas-restart',true)}${btn('Home','home')}</div>`,'lobby',true);return}if(cfg.intermissionEvery&&cas.index%cfg.intermissionEvery===0){cas.phase='break';cas.remaining=cfg.intermissionSeconds;cas.deadline=Date.now()+cfg.intermissionSeconds*1000;casShow();flushExposure();return}startCasQuestion()}
function casTick(){if(cas.paused)return;cas.remaining=Math.max(0,(cas.deadline-Date.now())/1000);if(cas.remaining<=0)casNext();else updateMeter(cas.remaining,cas.phase==='question'?cas.config.seconds:cas.phase==='break'?cas.config.intermissionSeconds:cas.config.reveal)}
function joinForm(code=''){reset();mode='join';frame(`<div>${btn('← Home','home')}</div><h2>Join the show</h2><form class="setup" id="joinform">${field('Room code',`<input name="code" maxlength="5" value="${esc(code)}" required autocapitalize="characters">`,true)}${field('Nickname','<input name="name" maxlength="24" autocomplete="nickname">',true)}${field('Role','<select name="role"><option value="player">Play for points</option><option value="audience">Vote with the audience</option></select>')}<button class="primary wide" type="submit">Join or rejoin</button></form>`,'',true)}
function connect(code,t,host){reset();room=code;token=t;mode=host?'hostRoom':'playerRoom';if(!host)localStorage.setItem('room:'+code,JSON.stringify({token:t,host}));sessionStorage.setItem('room:'+code,JSON.stringify({token:t,host}));history.replaceState({},'',`${location.pathname}?${host?'host':'join'}=${code}`);if(!host)document.body.classList.add('player');frame('<h2>Connecting to the show…</h2>','lobby',true);openSocket();refresh();poller=setInterval(()=>{if(!socket||socket.readyState!==WebSocket.OPEN||!roomState)refresh()},5000);roomClock=setInterval(()=>{const s=roomState;if(s&&['question','reveal'].includes(s.phase)){const rem=s.paused?s.remaining:Math.max(0,s.remaining-(performance.now()-s.received)/1000);updateMeter(rem,s.phase==='reveal'?s.revealSeconds:s.seconds)}},150)}
function openSocket(){const code=room,t=token;const ws=new WebSocket(apiURL('/api/rooms/'+code+'/socket').replace(/^http/,'ws'));socket=ws;ws.onopen=()=>ws.send(JSON.stringify({type:'auth',token:t}));ws.onmessage=e=>{if(socket!==ws)return;try{acceptState(JSON.parse(e.data))}catch{}};ws.onclose=()=>{if(socket!==ws)return;socket=null;reconnect=setTimeout(openSocket,2000);refresh()};ws.onerror=()=>ws.close()}
let fetching=false, displayedQuestionId=null;function acceptState(s){if(s.code!==room||!['hostRoom','playerRoom'].includes(mode))return;if(roomState&&s.serverNow<roomState.serverNow)return;roomState={...s,received:performance.now()};renderRoom(s)}
async function refresh(){if(fetching)return;fetching=true;const code=room;try{const s=await api('/api/rooms/'+code);if(code===room)acceptState(s)}catch(e){notice(e.message);if(e.message.includes('Room not found')||e.message.includes('Join this room first')){sessionStorage.removeItem('room:'+code);localStorage.removeItem('room:'+code);joinForm(code)}}finally{fetching=false}}
function board(s){if(s.tournament?.matches)return drawBoard(s.tournament);return `<div class="board">${s.players.length?s.players.map((p,i)=>`<div class="rank"><strong>${String(i+1).padStart(2,'0')}</strong><span>${esc(p.name)}</span><strong>${p.lives===undefined?p.score.toLocaleString():p.lives?p.lives+" ♥":"Out"}</strong></div>`).join(''):'<p>No players yet.</p>'}</div>`}
function lobbyNameplate(code, name) {
  // The room code supplies a fresh cast each game, stable on every device.
  let hash = 2166136261;
  for (const character of code + ':' + name) {
    hash = Math.imul(hash ^ character.codePointAt(0), 16777619) >>> 0;
  }
  const avatar = '<i aria-hidden="true" class="tv-avatar tone-' + (hash % 4) +
    ' case-' + ((hash >>> 8) % 3) + ' face-' + ((hash >>> 16) % 4) +
    '"><i class="aerial"></i><i class="screen"><i class="eyes"></i><i class="mouth"></i></i></i>';
  return '<li class="nameplate">' + avatar + '<strong>' + esc(name) + '</strong></li>';
}

function audienceResults(counts){
 const total=counts.reduce((a,b)=>a+b,0);
 return '<div class="statusline">Audience · '+total+' votes'+(total?' · '+counts.map((v,i)=>'ABCD'[i]+' '+Math.round(100*v/total)+'%').join(' · '):'')+'</div>';
}
function renderRoom(s){const host=s.host,phase=s.phase;displayedQuestionId=s.question?.id;const key=JSON.stringify([phase,s.index,s.paused,s.players,s.vote,s.me?.choice,s.joined,s.host?s.submitted:null]);if(signature===key){updateMeter(s.remaining,phase==='reveal'?s.revealSeconds:s.seconds);return}signature=key;
const pause=btn(s.paused?'Resume':'Pause',s.paused?'control-resume':'control-pause');const controls=host?`<div class="toolbar">${pause}${btn(phase==='question'?'Reveal':s.tournament?.result?'Standings':s.autoplay?'Next question':'Leaderboard','control-advance')}${btn('Fullscreen','full')}${btn('End','control-end')}<span class="small">${s.submitted} / ${s.tournament?.finalists??s.joined} answered</span></div>`:'';
if(phase==='lobby'){frame(`${s.tournament?tournamentInfo(s):''}<h2>${host?'Join the show':'You’re in!'}</h2>${host?`<div class="joinlayout"><div class="qr">${midtownQR(new URL(`?join=${s.code}`,location.href).href)}</div><div><p class="kicker">Room code</p><div class="roomcode">${s.code}</div><p>Scan the code or visit this site on your phone.</p></div></div>`:`<div class="roomcode">${s.code}</div><p>${s.spectator?'Audience voter connected.':'Welcome, '+esc(s.me?.name)+'.'} Waiting for the host.</p>`}<p class="kicker">${s.joined} joined</p><ul class="lobby-roster" aria-label="Joined players" tabindex="0">${s.players.map(p=>lobbyNameplate(s.code,p.name)).join('')}</ul><div class="toolbar">${host?btn('Start game','control-start',true)+btn('Fullscreen','full'):''}${btn('Leave','home')}</div>`,'lobby',true);return}
if(phase==='question'||phase==='reveal'){if(s.question.role==='estimate')return finale(s,controls);
if(s.tournament)s.question={...s.question,collection:s.tournament.matches?'Stage '+s.tournament.stage+' · '+(s.tournament.round>s.tournament.matchLength?'Overtime':s.tournament.round+'/'+s.tournament.matchLength):s.question.role==='reserve'?'Replacement':s.question.role==='overtime'?'Overtime '+(s.index-s.total)+' of '+s.tournament.overtime:s.question.tier};
game(s.question,s.index,s.index>s.total?null:s.total,phase,s.remaining,phase==='question'?s.seconds:s.revealSeconds,controls+(s.tournament?.active?.length&&!s.tournament.format?'<p class="small">'+esc(s.tournament.active.join(s.tournament.matches?' vs ':' · '))+'</p>':'')+(s.tournament?.format==='standing'&&s.me?'<p class="small">'+(s.players.find(p=>p.name===s.me.name)?.lives??0)+' lives left</p>':s.tournament?.matches?'<p class="small">'+esc(s.tournament.active.join(' vs ')||(s.tournament.byes.includes(s.me?.name)?'Bye · advancing':'Eliminated · watching'))+'</p>':'')+(s.audienceCounts?audienceResults(s.audienceCounts):phase==='question'&&!host?'<p class="small">'+(s.spectator?'Audience vote · change until closed':s.me?.eligible===false?'Watching this round':s.policy==='revisable'?'Change your answer until closed':'First answer locks')+'</p>':''),!host&&(s.spectator||s.me?.eligible!==false),s.spectator?s.vote:s.me?.choice??null,s.paused);return}
frame(`${s.tournament?.result?`<h2>Champion · ${esc(s.tournament.result.winner)}</h2><p>${esc(s.tournament.result.reason)} · ${s.index} questions played</p>${s.tournament.result.reason.includes('priority')?'<p>Random priority · '+esc(s.tournament.priority.join(' → '))+'</p>':''}`:s.tournament?.format?tournamentInfo(s):s.tournament?'<p>Points Championship · '+esc(s.tournament.bank)+'</p>':''}<h2>${phase==='finished'?'Final standings':'The standings'}</h2>${s.tournament?.note?'<p>'+esc(s.tournament.note)+'</p>':''}${board(s)}<div class="toolbar">${host&&phase==='leaderboard'?btn(s.tournament?.result?'Finish':s.tournament?.matches&&s.tournament.round>=s.tournament.matchLength&&!s.tournament.matches.some(m=>!m.winner)?'Next stage':'Next question','control-advance',true)+btn('End game','control-end'):''}${host&&phase==='finished'?btn('Download response report','report',true):''}${phase==='finished'?btn('Home','home'):''}</div>`,'lobby',true)}
async function download(path,name,headers={}){const r=await fetch(apiURL(path),{headers:{'X-Session':token,...headers}});if(!r.ok)throw Error((await r.json()).error);const a=document.createElement('a');a.href=URL.createObjectURL(await r.blob());a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function adminLogin(){reset();mode='admin';frame(`<div>${btn('← Home','home')}</div><h2>Question bank</h2><form id="adminlogin" class="setup">${field('Admin key',`<input type="password" name="key" value="${esc(adminKey)}" required>`,true)}<button class="primary wide">Open question bank</button></form>`,'',true)}
async function loadBank(){bank=await api('/api/admin/questions',undefined,auth());mode='bank';frame(`<div class="toolbar">${btn('← Home','home')}${btn('Add question','new',true)}${btn('Export CSV','bank-export')}${btn('Export responses','responses')}${btn('Item versions','versions')}${btn('Plan a batch','batch')}${btn('Item statistics','stats')}</div><h2>Question bank</h2><p>${bank.length} items · ${bank.filter(q=>q.status==='active').length} active · ${bank.filter(q=>q.status==='draft').length} draft</p>${bankTools()}`,'',true);selectedIds.clear();page=0;pending=null;listBank()}
function batchForm(){mode='batch';frame(`<div>${btn('← Bank','bank')}</div><h2>Plan a question collection</h2><p>Prepare a research brief to use with a researcher or AI assistant. CSV uploads publish immediately.</p><form class="setup" id="batchform">${field('Collection',`<select name="collection">${opts(bankValues('collection'),'')}</select>`)}${field('Topic or theme','<input name="topic" required placeholder="e.g., history of ordinary objects">')}${field('Item count','<input type="number" name="count" value="20" min="1" max="100" required>')}${field('Difficulty','<select name="difficulty"><option>Balanced</option>'+opts(D,'')+'</select>')}${field('Complexity / reasoning','<select name="demand"><option>Mixed</option><option>Recognition</option><option>Recall</option><option>Inference</option><option>Application</option><option>Synthesis</option></select>')}${field('Additional direction','<textarea name="direction" rows="3" placeholder="What to avoid, tone, audience, source ideas…"></textarea>',true)}<button class="primary wide">Create research brief</button></form><label class="field"><span>Research brief (copy into your research tool)</span><textarea id="batch-output" rows="12" readonly></textarea></label>`,'',true)}
function batchPrompt(d){const stems=bank.map(q=>`${q.id}: ${q.concept||q.question}`).join('\n');return `Develop ${d.count} original multiple-choice items for Midtown House Trivia: ${d.collection}; topic ${d.topic}; difficulty ${d.difficulty}; cognitive demand ${d.demand}. Audience: educated, intellectually curious adults in a bar, not students. ${d.direction||''} Research verifiable facts from authoritative sources; do not copy published question wording. Write questions with four plausible parallel options, one unequivocally correct answer, an interesting brief explanation, a factual source URL and source locator, a concept fingerprint, and distractor rationale. Separate intended difficulty from cognitive demand; difficulty is provisional, not calibrated IRT. No invented sources. Return CSV (UTF-8, quote commas/newlines) with these headers: id,collection,topic,difficulty,question,a,b,c,d,correct,explanation,source,status,concept,cognitive_demand,distractor_rationale,verification_note,version. Set status active; use unique IDs; correct A/B/C/D. For balanced batches use approximately 15% Accessible,40% Moderate,35% Challenging,10% Expert (round to requested total). Avoid repeating these existing concepts/questions, including paraphrases:\n${stems}`}
const selectedIds=new Set(), filterFields=['collection','topic','difficulty','status','mode_eligibility'];
const eligibilityNames={1:'Casual only',2:'Competitive only',3:'Both modes'};
let page=0,pending=null;
const bankValues=k=>[...new Set(bank.map(q=>String(q[k]??'')))].filter(Boolean).sort((a,b)=>a.localeCompare(b));
const dataList=k=>`<datalist id="${k}-values">${opts(bankValues(k),'')}</datalist>`;
const eligibilitySelect=value=>`<select name="mode_eligibility">${Object.entries(eligibilityNames).map(([k,v])=>`<option value="${k}" ${String(value)===k?'selected':''}>${v}</option>`).join('')}</select>`;
function bankTools(){
  const filters=[...filterFields,"tournament_bank","tournament_tier","question_role"].map(k=>{
    const counts=new Map();
    for(const q of bank){const v=String(q[k]??'');counts.set(v,(counts.get(v)||0)+1)}
    return field(k==='mode_eligibility'?'Mode eligibility':k,`<select data-filter="${k}"><option value="">All</option>${bankValues(k).map(v=>`<option value="${esc(v)}">${esc(k==='mode_eligibility'?eligibilityNames[v]:v)} (${counts.get(v)})</option>`).join('')}</select>`);
  }).join('');
  return `<label class="field">Search question or ID<input id="search"></label><div class="setup">${filters}</div>
    <div class="toolbar">${btn('Select all filtered','select-filtered')}${btn('Approve selected for play','approve-selected')+btn('Clear selection','clear-selection')}<span id="selection-count"></span></div>
    <div id="banklist" class="adminlist"></div><div class="toolbar">${btn('Previous','prev-page')}<span id="page-info"></span>${btn('Next','next-page')}</div>
    <form class="toolbar" id="bulkform"><label>Change selected questions <select name="field">${opts(filterFields,'status')}</select></label><label>New value <span id="bulk-value"></span></label><button>Preview bulk edit</button></form>
    <form id="importform" class="toolbar"><label>CSV file <input type="file" name="file" accept=".csv" required></label><label>Import mode <select name="importMode"><option value="retry">Add missing and keep existing</option><option value="insert">Insert only</option><option value="update">Update existing IDs only</option><option value="upsert">Insert or update by ID</option></select></label><label><input type="checkbox" name="reconcile"> Verify renamed IDs by exact question, choices and key (update-only)</label><button>Preview CSV</button></form>
    <p class="small">Uploads publish immediately, including legacy draft rows. Older files default new questions to both modes. For Florida metadata restoration use Update existing IDs only with verified renamed IDs, or supply an explicit existing_id column.</p><div id="preview"></div>`;
}
function bulkValue(){
  const k=$('#bulkform').elements.field.value;
  $('#bulk-value').innerHTML=k==='mode_eligibility'?eligibilitySelect(3):k==='difficulty'||k==='status'?`<select name="value">${opts(k==='difficulty'?D:['active','draft','retired'],'')}</select>`:'<input name="value" required>';
}
function filteredBank(){
  const term=$('#search').value.trim().toLowerCase();
  const filters=[...app.querySelectorAll('[data-filter]')].filter(el=>el.value);
  return bank.filter(q=>(!term||q.id.toLowerCase().includes(term)||q.question.toLowerCase().includes(term))&&filters.every(el=>String(q[el.dataset.filter])===el.value));
}
function listBank(){
  const rows=filteredBank(),size=50;
  page=Math.max(0,Math.min(page,Math.ceil(rows.length/size)-1));
  $('#banklist').innerHTML=rows.slice(page*size,(page+1)*size).map(q=>`<div class="adminrow"><label><input type="checkbox" data-pick="${esc(q.id)}" ${selectedIds.has(q.id)?'checked':''}> <strong>${esc(q.question)}</strong><br><span class="small">${[q.id,q.collection,q.topic,q.difficulty,q.status,q.tournament_bank?[q.tournament_bank,q.tournament_tier,q.question_role].join(' / '):eligibilityNames[q.mode_eligibility]].map(esc).join(' · ')}</span></label><details><summary>Review answer</summary><p>${esc(q.correct)} · ${esc(q[q.correct.toLowerCase()])}</p><p>${esc(q.explanation)}</p><p>${esc(q.source||'No source supplied')}</p></details>${btn('Edit','edit-'+esc(q.id))}</div>`).join('')||'<p>No matching questions.</p>';
  $('#selection-count').textContent=selectedIds.size+' selected';
  $('#page-info').textContent=rows.length?`${page*size+1}–${Math.min(rows.length,(page+1)*size)} of ${rows.length}`:'0 results';
  if(!$('#bulk-value').firstChild)bulkValue();
}
function clearPreview(){previewSequence++;pending=null;if($('#preview'))$('#preview').replaceChildren()}
function resetSelection(){clearPreview();selectedIds.clear();page=0;listBank()}
let previewSequence=0;
async function previewChanges(payload){
  clearPreview();
  const sequence=previewSequence;
  const {counts,errors,proposed,ticket}=await api('/api/admin/import',{...payload,preview:true},auth());
  if(sequence!==previewSequence || !$('#preview'))return;
  pending=errors.length?null:{...payload,ticket};
  $('#preview').innerHTML=`<h3>Preview</h3><p>${counts.new} new · ${counts.updated} updated · ${counts.unchanged} unchanged · ${counts.conflicting||0} conflicting · ${counts.invalid} invalid</p>
    ${errors.map(x=>`<p>Row ${x.row} · ${esc(x.id)} · ${esc(x.error)}</p>`).join('')}
    <details><summary>Proposed changes</summary><pre>${esc(JSON.stringify(proposed,null,2))}</pre></details>
    ${pending&&(counts.new+counts.updated)>0?btn('Apply previewed changes','apply-changes',true):''}`;
}
app.addEventListener('change',e=>{
  if(e.target.closest('#setupform')){
    const f=e.target.form;
    if(e.target.multiple && e.target.selectedOptions.length>1)e.target.options[0].selected=false;
    if(e.target.name==='collection')f.elements.topic.value='All';
    if(['key','collection','topic','difficulty','count'].includes(e.target.name))refreshOptions();
  }
  if(e.target.hasAttribute('data-filter'))resetSelection();
  if(e.target.hasAttribute('data-pick')){clearPreview();const id=e.target.dataset.pick;if(e.target.checked)selectedIds.add(id);else selectedIds.delete(id);listBank()}
  if(e.target.closest('#bulkform')||e.target.closest('#importform'))clearPreview();
  if(e.target.closest('#bulkform') && e.target.name==='field')bulkValue();
});

app.addEventListener('submit',async e=>{
  if(e.target.id!=='bulkform')return;
  e.preventDefault();
  const f=e.target.elements,k=f.field.value;
  if(!selectedIds.size){notice('Select questions first.');return}
  try{await previewChanges({ids:[...selectedIds],patch:{[k]:(f.value||f.mode_eligibility).value}})}catch(err){notice(err.message)}
});
app.addEventListener('click',async e=>{
  const action=e.target.closest('[data-action]')?.dataset.action;
  if(action==='approve-selected' && selectedIds.size){try{await previewChanges({ids:[...selectedIds],patch:{status:'active'}})}catch(err){notice(err.message)}}
  if(action==='select-filtered'){clearPreview();for(const q of filteredBank())selectedIds.add(q.id);listBank()}
  if(action==='clear-selection')resetSelection();
  if(action==='prev-page'||action==='next-page'){page+=action==='next-page'?1:-1;listBank()}
  if(action==='apply-changes' && pending && confirm('Apply exactly the previewed changes to the question bank?')){
    const request=pending;clearPreview();
    try{await api('/api/admin/import',request,auth());await loadBank();notice('Changes saved.')}catch(err){notice(err.message)}
  }
});
function edit(q={}){mode='edit';frame(`<div>${btn('← Bank','bank')}</div><h2>${q.id?'Edit question':'New question'}</h2><form class="editor" id="editform">${field('Question ID',`<input name="id" ${q.id?'readonly':''} value="${esc(q.id)}" placeholder="Auto-generated if empty">`)}${field('Collection',`<input name="collection" required list="collection-values" value="${esc(q.collection)}">${dataList('collection')}`)}${field('Difficulty',`<select name="difficulty">${opts([...new Set([...D,q.difficulty].filter(Boolean))],q.difficulty)}</select>`)}${field('Topic',`<input name="topic" required list="topic-values" value="${esc(q.topic)}">${dataList('topic')}`)}${field('Eligible modes',eligibilitySelect(q.mode_eligibility??3))}${field('Status',`<select name="status">${opts(['active','draft','retired'],q.status||'active')}</select>`)}${field('Tournament access',`<select name="tournament_eligible"><option value="">Ordinary modes</option><option value="1" ${q.tournament_eligible==='1'?'selected':''}>Tournament only (overrides modes)</option></select>`)}
${field('Specialty bank',`<input name="tournament_bank" value="${esc(q.tournament_bank)}">`)}
${field('Tournament tier',`<select name="tournament_tier">${opts(['','Fan','Contender','Specialist','Champion'],q.tournament_tier)}</select>`)}
${field('Question role',`<select name="question_role">${opts(['','regular','overtime','estimate','reserve'],q.question_role)}</select>`)}
${['units','minimum','maximum','precision'].map((k,i)=>field(['Estimate units','Minimum estimate','Maximum estimate','Decimal places (0–3)'][i],`<input name="${k}" value="${esc(q[k])}">`)).join('')}
${field('Item family',`<input name="item_family" value="${esc(q.item_family)}">`)}
${field('Question',`<textarea name="question" required rows="3">${esc(q.question)}</textarea>`,true)}${'abcd'.split('').map(k=>field('Option '+k.toUpperCase(),`<input name="${k}" value="${esc(q[k])}">`)).join('')}${field('Correct letter A-D, or number for estimation (leave all four options empty)',`<input required name="correct" value="${esc(q.correct)}">`)}${field('Source URL / citation',`<input name="source" value="${esc(q.source)}">`)}${field('Explanation',`<textarea name="explanation" rows="3">${esc(q.explanation)}</textarea>`,true)}${field('Concept / fact fingerprint',`<input name="concept" value="${esc(q.concept)}">`)}${field('Cognitive demand',`<select name="cognitive_demand">${opts(['','Recognition','Recall','Inference','Application','Synthesis'],q.cognitive_demand)}</select>`)}${field('Distractor rationale',`<textarea name="distractor_rationale" rows="3">${esc(q.distractor_rationale)}</textarea>`,true)}${field('Verification note (source locator, reviewer, date)',`<textarea name="verification_note" rows="3">${esc(q.verification_note)}</textarea>`,true)}<button class="primary wide">Save item</button></form>`,'',true)}
app.addEventListener('input',e=>{if(e.target.id==='search'){resetSelection()}});
function syncFormat(form,changed){
 const f=form.elements,kind=f.format.value,b=kind==='bracket',pts=kind==='points';
 if(changed==='preset'&&f.preset.value!=='custom')f.count.value=f.preset.value;
 if(changed==='count')f.preset.value='custom';
 if(changed==='format')f.overtime.value=b?1:3;
 f.minimum.max=f.count.value;
 if(['preset','count'].includes(changed))f.minimum.value=Number(f.count.value)<20?6:20;
 for(const [key,disabled] of Object.entries({mercy:!pts,clinch:!pts,margin:!pts||!f.mercy.checked,minimum:!pts||!f.mercy.checked,lives:kind!=='standing',skipMiss:kind!=='standing',progression:b,preset:b,count:b,matchLength:!b,seeding:!b,overtime:kind==='standing'})){
   f[key].disabled=disabled;f[key].closest('label').hidden=disabled;f[key].closest('label').style.display=disabled?'none':'';
 }
 $('#tier-help').style.display=b?'none':'';
 $('#format-help').textContent=b?'Each pairing uses fresh questions. A five-player draw needs four matches.':kind==='standing'?'One reserve is set aside for an all-miss round.':'Mercy needs a completed Champion question. A lead equal to the number left still permits a tie.';
 updateGuide(form);
}
app.addEventListener('change',e=>{if(e.target.form?.id==='championship')syncFormat(e.target.form,e.target.name)});
for(const event of ['change','input'])app.addEventListener(event,e=>{
 if(['setupform','championship'].includes(e.target.form?.id)&&e.target.name!=='key')updateGuide(e.target.form);
});
app.addEventListener('submit',async e=>{e.preventDefault();const f=e.target,d=Object.fromEntries(new FormData(f));try{if(f.id==='championship'){
 adminKey=d.key;delete d.key;sessionStorage.setItem('adminKey',adminKey);
 const r=await api('/api/rooms',{...d,mode:'tournament',mercy:!!d.mercy,clinch:!!d.clinch,autoplay:!!d.autoplay,audience:!!d.audience,skipMiss:!!d.skipMiss},auth());connect(r.code,r.token,true);
}else if(f.id==='estimate'){
 await api('/api/rooms/'+room+'/answer',{id:displayedQuestionId,round:roomState.index,estimate:d.estimate});await refresh();
}else if(f.id==='setupform'){adminKey=d.key;sessionStorage.setItem('adminKey',adminKey);d.autoplay=d.advance!=='manual';delete d.advance;d.preferUnplayed=!!d.preferUnplayed;Object.assign(d,filters(f));d.verifiedOnly=true;delete d.key;for(const k of ['count','seconds','reveal','intermissionEvery','intermissionSeconds'])if(k in d)d[k]=Number(d[k]);if(mode==='casual'){writeLocal('midtown-tv-config',{...d,verifiedOnly:true});await startTV(d)}else{const r=await api('/api/rooms',d,auth());connect(r.code,r.token,true)}}else if(f.id==='joinform'){const code=d.code.trim().toUpperCase();const prior=(sessionStorage.getItem('room:'+code)||localStorage.getItem('room:'+code));if(prior){const x=JSON.parse(prior);connect(code,x.token,x.host)}else{const r=await api('/api/rooms/'+code+'/join',{name:d.name,role:d.role});connect(code,r.token,false)}}else if(f.id==='batchform'){$('#batch-output').value=batchPrompt(d);$('#batch-output').focus();$('#batch-output').select()}else if(f.id==='adminlogin'){adminKey=d.key;sessionStorage.setItem('adminKey',adminKey);await loadBank()}else if(f.id==='editform'){await api('/api/admin/save',d,auth());await loadBank();notice('Question saved.')}else if(f.id==='importform'){await previewChanges({csv:new TextDecoder('utf-8',{fatal:true}).decode(await d.file.arrayBuffer()),mode:d.importMode,reconcile:!!d.reconcile})}}catch(err){notice(err.message)}});
app.addEventListener('click',async e=>{const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action;try{if(a==='tournament')tournamentSetup();
else if(a==='browse-cards')await openCards(b.form);else if(a==='home')home();else if(a==='setup-casual')setup('casual');else if(a==='quick-tv')await quickTV();else if(a==='setup-host')setup('host');else if(a==='join')joinForm();else if(a==='admin')adminLogin();else if(a==='full'){if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}else if(a==='cas-pause'){cas.paused=!cas.paused;if(!cas.paused)cas.deadline=Date.now()+cas.remaining*1000;casShow()}else if(a==='cas-skip'){if(cas.phase!=='break')cas.phase='reveal';casNext()}else if(a==='cas-restart')await startTV(cas.config);else if(a.startsWith('control-')){if(a==='control-end'&&!confirm('End this game?'))return;acceptState(await api('/api/rooms/'+room+'/control',{command:a.slice(8),seedNames:$('#seeds')?.value.split('\n').map(x=>x.trim()).filter(Boolean),round:roomState.index,phase:roomState.phase}))}else if(a.startsWith('answer-')){await api('/api/rooms/'+room+(roomState.spectator?'/vote':'/answer'),{id:displayedQuestionId,round:roomState?.index,choice:Number(a.slice(7))});await refresh()}else if(a==='report')await download('/api/rooms/'+room+'/report',`midtown-${room}-responses.csv`);else if(a==='bank')await loadBank();else if(a==='new')edit();else if(a.startsWith('edit-'))edit(bank.find(q=>q.id===a.slice(5)));else if(a==='bank-export')await download('/api/admin/export','midtown-question-bank.csv',auth());else if(a==='versions')await download('/api/admin/versions','midtown-item-versions.csv',auth());else if(a==='batch')batchForm();else if(a==='responses')await download('/api/admin/responses','midtown-responses.csv',auth());else if(a==='stats'){let rows=await api('/api/admin/stats',undefined,auth());frame(`<div>${btn('← Bank','bank')}</div><h2>Item statistics</h2><p>Descriptive statistics only; not calibrated IRT parameters.</p><div class="adminlist">${rows.map(r=>`<div class="adminrow"><span>${esc(r.question)}<br><span class="small">${r.exposures} exposures · ${r.responses} responses · ${r.omissions} omissions · ${r.proportion_correct===null?'—':Math.round(r.proportion_correct*100)+'% correct'} · ${r.mean_ms===null?'—':(r.mean_ms/1000).toFixed(1)+'s mean'} · A/B/C/D (canonical): ${Object.values(r.distractors||{}).join(' / ')}</span></span></div>`).join('')}</div>`,'',true)}}catch(err){notice(err.message)}});
const params=new URLSearchParams(location.search),code=params.get('join')||params.get('host');if(code){const prior=(sessionStorage.getItem('room:'+code)||localStorage.getItem('room:'+code));if(prior){const x=JSON.parse(prior);connect(code,x.token,x.host)}else joinForm(code)}else home();
