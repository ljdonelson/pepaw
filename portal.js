/* PePaw's Learning Games: shared portal library
   (c) 2026 L J Donelson. All rights reserved.
   Knows the family and the child who is playing, keeps the daily timer,
   records each round, and syncs with the family's Google Sheet. */
(function(){
"use strict";
const PP = {};
window.PePaw = PP;

/* ---------- games in the portal ---------- */
PP.GAMES = [
  {id:"math",     title:"Math Facts",                    icon:"\u2795",          subject:"Math",                 file:"math.html",       grades:[-1,8], desc:"Practice math at your level, from counting to fractions."},
  {id:"spelling", title:"Spelling and Word Meanings",    icon:"\uD83D\uDCDA",    subject:"Reading and Spelling", file:"spelling.html",   grades:[4,8],  desc:"Weekly spelling words, meanings, and word parts."},
  {id:"map",      title:"States and Capitals Map",       icon:"\uD83D\uDDFA\uFE0F", subject:"Social Studies",    file:"map.html",        grades:[3,8],  desc:"Find states, name capitals, and place states on the map."},
  {id:"flash",    title:"States and Capitals Flashcards",icon:"\uD83C\uDCCF",    subject:"Social Studies",       file:"flashcards.html", grades:[3,8],  desc:"Flip cards and quick quizzes on states and capitals."}
];
PP.SUBJECTS = ["Math","Reading and Spelling","Social Studies"];
PP.GRADES = [[-1,"Pre-K"],[0,"Kindergarten"],[1,"1st grade"],[2,"2nd grade"],[3,"3rd grade"],[4,"4th grade"],[5,"5th grade"],[6,"6th grade"],[7,"7th grade"],[8,"8th grade"]];
PP.gradeName = g => (PP.GRADES.find(x=>x[0]===+g)||[0,"Grade "+g])[1];
PP.AVATARS = ["\uD83E\uDD8A","\uD83D\uDC3B","\uD83D\uDC2F","\uD83E\uDD81","\uD83D\uDC38","\uD83D\uDC27","\uD83E\uDD84","\uD83D\uDC36","\uD83D\uDC31","\uD83D\uDC35","\uD83D\uDC22","\uD83E\uDD8B","\uD83D\uDC1D","\uD83D\uDC2C","\uD83E\uDD85","\uD83D\uDE80","\u26BD","\uD83C\uDFC0","\uD83C\uDF38","\u2B50"];
PP.DEFAULT_KID = {goal:15, limitSchool:30, limitWeekend:45, warn:5, games:null, spelling:{type:"school"}, math:null};

/* ---------- small helpers ---------- */
const LS = {
  get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v); }catch(e){ return d; } },
  set(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} },
  del(k){ try{ localStorage.removeItem(k); }catch(e){} }
};
PP.LS = LS;
const pad = n => String(n).padStart(2,"0");
PP.isoDate = d => d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
PP.today = () => PP.isoDate(new Date());
PP.uid = () => Math.random().toString(36).slice(2,8)+Date.now().toString(36).slice(-4);
PP.esc = t => String(t==null?"":t).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const isWeekend = d => d.getDay()===0 || d.getDay()===6;

/* simple text hash for PINs kept on a device (not for real secrets) */
PP.hash = s => { let h=2166136261; s="pepaw:"+s; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } return (h>>>0).toString(36); };

/* ---------- families on this device ---------- */
PP.families = () => LS.get("pp_families",[]);
PP.saveFamilies = f => LS.set("pp_families",f);
PP.family = () => { const id=LS.get("pp_family",null), fs=PP.families(); return fs.find(f=>f.id===id) || fs[0] || null; };
PP.setFamily = id => { LS.set("pp_family",id); LS.del("pp_kid"); };
PP.addFamily = fam => { const fs=PP.families().filter(f=>!(f.url&&f.url===fam.url&&f.code===fam.code)); fs.push(fam); PP.saveFamilies(fs); LS.set("pp_family",fam.id); return fam; };
PP.removeFamily = id => { PP.saveFamilies(PP.families().filter(f=>f.id!==id)); ["cache","queue","local","srv"].forEach(k=>LS.del("pp_"+k+"_"+id)); LS.del("pp_family"); LS.del("pp_kid"); };
PP.isLocal = fam => !(fam && fam.url);

/* setup links: index.html?join=... (carries family name, script address, family code) */
PP.decodeJoin = s => { try{ const j=JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g,"+").replace(/_/g,"/"))))); if(j.u&&j.c) return {name:j.n||"Family",url:j.u,code:j.c}; }catch(e){} return null; };
PP.encodeJoin = f => btoa(unescape(encodeURIComponent(JSON.stringify({n:f.name,u:f.url,c:f.code})))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");

/* ---------- local-only families keep everything here ---------- */
const localStore = fam => LS.get("pp_local_"+fam.id,{kids:[],rounds:[],time:[],extra:[],pin:null,emails:""});
const saveLocal = (fam,s) => LS.set("pp_local_"+fam.id,s);

/* ---------- server calls (Google Apps Script web app) ---------- */
PP.call = async (fam, body, opts) => {
  const r = await fetch(fam.url, {method:"POST", body:JSON.stringify(Object.assign({code:fam.code},body)), headers:{"Content-Type":"text/plain;charset=utf-8"}, redirect:"follow", keepalive:!!(opts&&opts.keepalive)});
  const j = await r.json();
  if(!j.ok) throw new Error(j.error||"Request failed");
  return j;
};

/* ---------- family data: kids and today's totals ---------- */
PP.cache = fam => LS.get("pp_cache_"+fam.id,{kids:[],familyName:fam.name,today:{date:"",secs:{},extra:{}}});
function setCache(fam,c){ LS.set("pp_cache_"+fam.id,c); }
function applyState(fam,st){
  const c=PP.cache(fam);
  c.kids=(st.kids||[]).map(k=>Object.assign({},PP.DEFAULT_KID,k));
  if(st.familyName){ c.familyName=st.familyName; }
  if(st.today) c.today=st.today;
  c.updated=Date.now(); setCache(fam,c); return c;
}
PP.kids = fam => {
  fam = fam||PP.family(); if(!fam) return [];
  if(PP.isLocal(fam)) return localStore(fam).kids.filter(k=>k.active!==false).map(k=>Object.assign({},PP.DEFAULT_KID,k));
  return PP.cache(fam).kids.filter(k=>k.active!==false);
};
PP.refresh = async fam => {
  fam = fam||PP.family(); if(!fam||PP.isLocal(fam)) return null;
  await PP.flush(fam);
  const st = await PP.call(fam,{a:"state",date:PP.today()});
  return applyState(fam,st);
};

/* ---------- the child who is playing ---------- */
PP.kid = () => { const fam=PP.family(); if(!fam) return null; const id=LS.get("pp_kid",null); return PP.kids(fam).find(k=>k.id===id)||null; };
PP.setKid = id => LS.set("pp_kid",id);
PP.gamesFor = kid => PP.GAMES.filter(g => kid.games&&kid.games.length ? kid.games.includes(g.id) : (+kid.grade>=g.grades[0] && +kid.grade<=g.grades[1]));

/* ---------- event queue (time and rounds), synced when online ---------- */
const qKey = fam => "pp_queue_"+fam.id;
PP.queue = fam => LS.get(qKey(fam),[]);
let inflight=0;   // events at the front of the queue that are being sent right now
function pushEvent(fam,ev){
  ev.id = ev.id || PP.uid();
  if(PP.isLocal(fam)){
    const s=localStore(fam);
    if(ev.t==="time"){ const last=s.time[s.time.length-1]; if(last&&last.date===ev.date&&last.kid===ev.kid&&last.game===ev.game) last.sec+=ev.sec; else s.time.push(ev); }
    else if(ev.t==="round") s.rounds.push(ev); else if(ev.t==="extra") s.extra.push(ev);
    saveLocal(fam,s); return;
  }
  const q=PP.queue(fam), last=q[q.length-1];
  if(ev.t==="time" && last && q.length>inflight && last.t==="time" && last.date===ev.date && last.kid===ev.kid && last.game===ev.game) last.sec+=ev.sec;
  else q.push(ev);
  LS.set(qKey(fam),q);
}
let flushing=null;
PP.flush = async (fam,opts) => {
  fam=fam||PP.family(); if(!fam||PP.isLocal(fam)) return;
  if(flushing) return flushing;
  const q=PP.queue(fam); if(!q.length) return;
  inflight=q.length;
  flushing=(async()=>{
    try{
      const st=await PP.call(fam,{a:"sync",events:q,date:PP.today()},opts);
      const rest=PP.queue(fam).slice(q.length); LS.set(qKey(fam),rest);
      applyState(fam,st);
    }catch(e){ /* offline: keep the queue for later */ }
    finally{ flushing=null; inflight=0; }
  })();
  return flushing;
};

/* ---------- today's minutes for a child (all devices) ---------- */
PP.secondsToday = (kid,fam) => {
  fam=fam||PP.family(); const d=PP.today(); if(!kid||!fam) return 0;
  if(PP.isLocal(fam)) return localStore(fam).time.filter(e=>e.date===d&&e.kid===kid.id).reduce((a,e)=>a+e.sec,0) + (pend.kid===kid.id?pend.sec:0);
  const c=PP.cache(fam), srv=c.today&&c.today.date===d ? (c.today.secs[kid.id]||0) : 0;
  const unsynced=PP.queue(fam).filter(e=>e.t==="time"&&e.date===d&&e.kid===kid.id).reduce((a,e)=>a+e.sec,0);
  return srv+unsynced+(pend.kid===kid.id?pend.sec:0);
};
PP.extraToday = (kid,fam) => {
  fam=fam||PP.family(); const d=PP.today(); if(!kid||!fam) return 0;
  if(PP.isLocal(fam)) return localStore(fam).extra.filter(e=>e.date===d&&e.kid===kid.id).reduce((a,e)=>a+e.min,0);
  const c=PP.cache(fam); return (c.today&&c.today.date===d ? (c.today.extra[kid.id]||0) : 0) + PP.queue(fam).filter(e=>e.t==="extra"&&e.date===d&&e.kid===kid.id).reduce((a,e)=>a+e.min,0);
};
PP.allowedToday = kid => {
  const base = isWeekend(new Date()) ? kid.limitWeekend : kid.limitSchool;
  if(base==null||base==="") return null;
  return +base + PP.extraToday(kid);
};
/* status: under | goal | warn | over */
PP.status = kid => {
  const min=PP.secondsToday(kid)/60, allowed=PP.allowedToday(kid), warn=+kid.warn||5, goal=+kid.goal||0;
  let st = goal && min>=goal ? "goal" : "under";
  if(allowed!=null){ if(min>=allowed) st="over"; else if(min>=allowed-warn) st="warn"; }
  return {min, allowed, goal, st, left: allowed==null?null:Math.max(0,allowed-min)};
};

/* ---------- active-time timer ---------- */
const IDLE = 60;             // seconds without a tap or key before the timer pauses
let lastAct = Date.now(), gameId = "portal", running=false;
const pend = {kid:null, sec:0, game:"portal"};
let roundSec = 0;            // active seconds since the last recorded round
function activity(){ lastAct=Date.now(); }
["pointerdown","keydown","touchstart","wheel","mousemove"].forEach(ev=>addEventListener(ev,activity,{passive:true}));
function commitPending(){
  const fam=PP.family(); if(!fam||!pend.kid||pend.sec<1){ pend.sec=0; return; }
  pushEvent(fam,{t:"time",date:PP.today(),kid:pend.kid,name:(PP.kid()||{}).name||"",game:pend.game,sec:pend.sec,ts:Date.now()});
  pend.sec=0;
}
function tick(){
  const kid=PP.kid(); if(!kid||!running) return;
  if(pend.kid!==kid.id){ commitPending(); pend.kid=kid.id; }
  pend.game=gameId;
  const active = document.visibilityState==="visible" && (Date.now()-lastAct)/1000 < IDLE && !locked;
  if(active){ pend.sec++; roundSec++; }
  if(pend.sec>=30) commitPending();
  renderBar();
}
let syncTimer=null;
PP.startTimer = game => {
  gameId=game||"portal"; running=true;
  if(!PP._t){ PP._t=setInterval(tick,1000); }
  if(!syncTimer) syncTimer=setInterval(()=>{ commitPending(); PP.flush(); },60000);
};
// Unsent minutes wait on the device and go out when the next page opens; the sheet ignores any event it already has.
addEventListener("pagehide",()=>commitPending());
document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="hidden"){ commitPending(); PP.flush(); } });

/* ---------- PePaw cheers ---------- */
let cheerEl=null, cheerTimer=null;
PP.cheer = (msg, ms) => {
  injectStyles();
  if(!cheerEl){
    cheerEl=document.createElement("div"); cheerEl.id="pp-cheer"; cheerEl.setAttribute("role","status");
    cheerEl.innerHTML='<div class="pp-say"></div><img src="pepaw.png" alt="PePaw waving">';
    cheerEl.onclick=()=>cheerEl.classList.remove("pp-up");
    document.body.appendChild(cheerEl);
    // leaving the results screen (tapping any button or link) sends PePaw away too
    document.addEventListener("pointerdown",e=>{ if(cheerEl.classList.contains("pp-up") && !cheerEl.contains(e.target) && e.target.closest("button,a,.choice,.chip")) cheerEl.classList.remove("pp-up"); },true);
  }
  cheerEl.querySelector(".pp-say").textContent=msg;
  clearTimeout(cheerTimer);
  requestAnimationFrame(()=>requestAnimationFrame(()=>cheerEl.classList.add("pp-up")));
  cheerTimer=setTimeout(()=>cheerEl.classList.remove("pp-up"), ms||9000);   // about 9 seconds, or until tapped
};
/* PePaw's messages: five for each kind of result; never the same one twice in a row */
PP.MESSAGES = {
  perfect:["Perfect score, {n}! PePaw is so proud of you!","Every single one right, {n}! You are a superstar!","100 percent, {n}! Give PePaw a high five!","Wow, {n}! Not one miss! Amazing work!","Perfect, {n}! You really know your stuff!"],
  great:["Great job, {n}! PePaw is proud of you!","Fantastic work, {n}! Almost perfect!","Way to go, {n}! You are on fire!","Super job, {n}! Your hard work is paying off!","Outstanding, {n}! Keep shining!"],
  good:["Good job, {n}! Keep it up!","Nice work, {n}! You are getting stronger!","Well done, {n}! A little more practice and you will ace it!","That was good, {n}! PePaw is proud of your effort!","Solid work, {n}! Keep climbing!"],
  tryagain:["Nice try, {n}! Practice makes perfect!","Keep going, {n}! Every try makes you smarter!","Do not give up, {n}! You can do this!","Good effort, {n}! Practice the tricky ones and try again!","Mistakes help us learn, {n}! Give it another try!"],
  study:["Good studying, {n}!","Way to practice, {n}!","Learning new things is great, {n}!","Nice studying, {n}! You are building a strong brain!","Keep learning, {n}! PePaw loves to see it!"],
  goal:["You met today's goal, {n}! \u2B50","Goal reached, {n}! PePaw is proud of you! \u2B50","Daily goal done, {n}! Way to stick with it! \u2B50","You did it, {n}! That is today's goal! \u2B50","Today's goal is complete, {n}! Super job! \u2B50"],
  timeup:["Great work today, {n}! See you next time!","What a great day of learning, {n}! See you next time!","You worked hard today, {n}! Time to rest your brain!","PePaw is proud of you, {n}! Come back next time!","That is all for today, {n}! Go have some fun!"]
};
PP.message = (kind, name) => {
  const list=PP.MESSAGES[kind]||PP.MESSAGES.good, key="pp_lastmsg_"+kind;
  let i=Math.floor(Math.random()*list.length);
  const last=LS.get(key,-1); if(list.length>1 && i===last) i=(i+1)%list.length;
  LS.set(key,i);
  return list[i].replace(/\{n\}/g,name||"");
};
function roundCheer(kid, score, total){
  if(!total) return PP.message("study",kid.name);
  const pct=score/total;
  return PP.message(pct>=1?"perfect":pct>=0.9?"great":pct>=0.7?"good":"tryagain", kid.name);
}
/* cheer once when today's goal is first met */
function goalCheck(){
  const kid=PP.kid(); if(!kid||!kid.goal) return;
  const key="pp_goalcheer_"+kid.id, d=PP.today();
  if(LS.get(key,"")===d) return;
  if(PP.secondsToday(kid)/60>=kid.goal){ LS.set(key,d); setTimeout(()=>PP.cheer(PP.message("goal",kid.name)),400); }
}
PP._goalCheck=goalCheck;

/* ---------- record a finished round ---------- */
PP.record = r => {
  const fam=PP.family(), kid=PP.kid(); if(!fam||!kid) return;
  commitPending();
  const g=PP.GAMES.find(x=>x.id===gameId)||{};
  pushEvent(fam,{t:"round",date:PP.today(),ts:Date.now(),kid:kid.id,name:kid.name,game:gameId,subject:g.subject||"",mode:r.mode||"",detail:r.detail||"",score:+r.score||0,total:+r.total||0,sec:roundSec,missed:(r.missed||[]).slice(0,40).join("; "),level:r.level||""});
  roundSec=0;
  PP.flush();
  if(!overPending){ PP.cheer(roundCheer(kid,+r.score||0,+r.total||0)); setTimeout(goalCheck,9600); }
  if(overPending) lockNow();
};

/* ---------- the timer bar shown on every page ---------- */
let bar=null, locked=false, overPending=false, overSince=0;
const fmtMin = m => { m=Math.floor(m); return m<60 ? m+" min" : Math.floor(m/60)+" hr "+(m%60)+" min"; };
PP.fmtMin = fmtMin;
function injectStyles(){
  if(document.getElementById("pp-style")) return;
  const s=document.createElement("style"); s.id="pp-style";
  s.textContent=`
  #pp-bar{position:sticky;top:0;z-index:80;display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:space-between;padding:8px 14px;background:#1d3557;color:#fff;font-family:'Fredoka',system-ui,sans-serif;box-shadow:0 2px 0 rgba(0,0,0,.15)}
  #pp-bar a.pp-home{color:#1d3557;background:#fff;border-radius:999px;padding:6px 14px;font-weight:700;text-decoration:none;font-size:16px;border:2px solid #fff}
  #pp-bar .pp-who{font-weight:600;font-size:17px}
  #pp-timer{display:flex;align-items:center;gap:8px;border-radius:999px;padding:5px 12px;font-weight:700;font-size:16px;background:#fff;color:#1d3557;border:3px solid #1f6fd1}
  #pp-timer .pp-track{width:90px;height:10px;border-radius:999px;background:#dbe7f5;overflow:hidden}
  #pp-timer .pp-fill{height:100%;background:#1f6fd1;width:0}
  #pp-timer.pp-goal{border-color:#1f6fd1}
  #pp-timer.pp-warn{background:#fff1e0;color:#8a3b00;border:3px dashed #e86a10}
  #pp-timer.pp-warn .pp-fill{background:#e86a10}
  #pp-timer.pp-over{background:#ffe3e3;color:#8b0000;border:5px solid #c62828}
  #pp-timer.pp-over .pp-fill{background:#c62828}
  #pp-note{width:100%;text-align:center;font-weight:600;font-size:16px;background:#ffe3e3;color:#8b0000;border-radius:10px;padding:6px;display:none}
  #pp-lock{position:fixed;inset:0;z-index:200;background:rgba(27,35,51,.85);display:flex;align-items:center;justify-content:center;padding:16px;font-family:'Fredoka',system-ui,sans-serif}
  #pp-lock .pp-box{background:#fff;border:5px solid #c62828;border-radius:24px;max-width:460px;width:100%;padding:24px;text-align:center;color:#1b2333}
  #pp-lock h2{color:#8b0000;margin:6px 0 8px;font-size:30px}
  #pp-lock p{font-size:18px}
  .pp-btn{font:inherit;font-size:18px;font-weight:700;padding:10px 18px;border-radius:14px;cursor:pointer;border:3px solid #1d3557;background:#f4b400;color:#1b2333;margin:6px;text-decoration:none;display:inline-block}
  .pp-btn.pp-light{background:#fff}
  .pp-pin{font:inherit;font-size:22px;width:150px;text-align:center;padding:8px;border:3px solid #1d3557;border-radius:12px;letter-spacing:6px}
  @media (max-width:520px){ #pp-timer .pp-track{width:60px} #pp-bar .pp-who{font-size:15px} }
  #pp-cheer{position:fixed;right:10px;bottom:0;z-index:150;display:flex;align-items:flex-end;gap:4px;cursor:pointer;transform:translateY(110%);transition:transform .45s cubic-bezier(.2,1.3,.4,1);font-family:'Fredoka',system-ui,sans-serif;pointer-events:none}
  #pp-cheer.pp-up{transform:translateY(0);pointer-events:auto}
  #pp-cheer img{height:210px;width:auto;display:block;filter:drop-shadow(0 4px 6px rgba(0,0,0,.25))}
  #pp-cheer .pp-say{background:#fff;border:4px solid #1d3557;border-radius:22px;padding:12px 16px;font-size:22px;font-weight:700;color:#1d3557;max-width:240px;margin-bottom:150px;position:relative;box-shadow:0 4px 0 #1d3557}
  #pp-cheer .pp-say:after{content:"";position:absolute;right:-18px;bottom:18px;border:10px solid transparent;border-left:14px solid #1d3557}
  @media (max-width:520px){ #pp-cheer img{height:150px} #pp-cheer .pp-say{font-size:18px;max-width:180px;margin-bottom:100px} }
  @media (prefers-reduced-motion:reduce){ #pp-cheer{transition:none} }`;
  document.head.appendChild(s);
}
function renderBar(){
  const kid=PP.kid(); if(!bar||!kid) return;
  const s=PP.status(kid), t=bar.querySelector("#pp-timer"), note=bar.querySelector("#pp-note");
  t.className = "pp-"+s.st;
  let label, pct;
  if(s.st==="over"){ label="\u23F0 Time is up"; pct=100; }
  else if(s.st==="warn"){ const left=Math.max(1,Math.ceil(s.left)); label="\u26A0\uFE0F "+left+" min left"; pct=100*s.min/s.allowed; }
  else if(s.st==="goal"){ label="\u2B50 "+fmtMin(s.min)+" today, goal met!"; pct=s.allowed?100*s.min/s.allowed:100; }
  else { label="\u23F1\uFE0F "+fmtMin(s.min)+" today"; pct=s.goal?100*s.min/s.goal:0; }
  t.querySelector(".pp-label").textContent=label;
  t.querySelector(".pp-fill").style.width=Math.min(100,pct)+"%";
  t.title = (s.goal?"Daily goal: "+s.goal+" min. ":"")+(s.allowed!=null?"Time allowed today: "+s.allowed+" min.":"No daily limit.");
  if(s.st==="over" && gameId!=="portal" && !locked){
    if(!overPending){ overPending=true; overSince=Date.now(); }
    note.style.display="block"; note.textContent="\u23F0 Time is up for today. Finish this round, then it is time to stop.";
    if(Date.now()-overSince>3*60*1000) lockNow();   // safety: stop after 3 more minutes
  } else if(s.st!=="over"){ overPending=false; note.style.display="none"; }
}
PP.mountBar = (game, opts) => {
  injectStyles();
  const kid=PP.kid();
  gameId=game||"portal";
  if(!kid){ if(game!=="portal") location.replace("index.html"); return null; }
  bar=document.createElement("div"); bar.id="pp-bar";
  bar.innerHTML=`<a class="pp-home" href="index.html">\uD83C\uDFE0 All Games</a><span class="pp-who">${PP.esc(kid.avatar||"\u2B50")} ${PP.esc(kid.name)}</span><span id="pp-timer"><span class="pp-label"></span><span class="pp-track"><span class="pp-fill"></span></span></span><div id="pp-note"></div>`;
  if(opts&&opts.hideHome) bar.querySelector(".pp-home").style.visibility="hidden";
  document.body.insertBefore(bar,document.body.firstChild);
  PP.startTimer(gameId);
  renderBar();
  if(game!=="portal"){
    if(PP.status(kid).st==="over") lockNow();
    PP.refresh().then(()=>{ renderBar(); if(PP.status(kid).st==="over" && roundSec<5) lockNow(); }).catch(()=>{});
  }
  return kid;
};
function lockNow(){
  if(locked) return; locked=true; overPending=false;
  commitPending(); PP.flush();
  const kid=PP.kid(); injectStyles();
  const ov=document.createElement("div"); ov.id="pp-lock";
  ov.innerHTML=`<div class="pp-box"><img src="pepaw.png" alt="PePaw waving" style="height:170px;width:auto;display:block;margin:-6px auto 4px"><h2>\u23F0 Time is up for today</h2>
    <p style="font-size:21px;font-weight:600;color:#1d3557">"${PP.esc(PP.message("timeup",kid?kid.name:""))}"<br><span style="font-size:16px;font-weight:400;color:#5b6578">PePaw</span></p>
    <p>You played ${fmtMin(PP.secondsToday(kid)/60)} today.</p>
    <a class="pp-btn" href="index.html">\uD83C\uDFE0 Back to All Games</a>
    <div style="margin-top:16px;border-top:2px dashed #ccc;padding-top:12px"><div style="font-weight:600;margin-bottom:6px">Grown-up: add 15 minutes</div>
    <input class="pp-pin" type="password" inputmode="numeric" maxlength="8" placeholder="PIN" id="pp-pin"> <button class="pp-btn pp-light" id="pp-add">Add Time</button>
    <div id="pp-pinmsg" style="min-height:22px;margin-top:6px;color:#8b0000"></div></div></div>`;
  document.body.appendChild(ov);
  ov.querySelector("#pp-add").onclick=async()=>{
    const ok=await PP.addExtra(kid, 15, ov.querySelector("#pp-pin").value);
    if(ok){ ov.remove(); locked=false; renderBar(); }
    else ov.querySelector("#pp-pinmsg").textContent="That PIN did not work. Please try again.";
  };
}
PP.lockNow = lockNow;

/* ---------- grown-up PIN and extra time ---------- */
PP.checkPin = async pin => {
  const fam=PP.family(); if(!fam||!pin) return false;
  if(PP.isLocal(fam)){ const s=localStore(fam); return !!s.pin && s.pin===PP.hash(pin); }
  try{ await PP.call(fam,{a:"admin",op:"login",pin}); LS.set("pp_pinok_"+fam.id,PP.hash(pin)); return true; }
  catch(e){ return LS.get("pp_pinok_"+fam.id,null)===PP.hash(pin) && /fetch|network|Failed/i.test(String(e)); }
};
PP.addExtra = async (kid, min, pin) => {
  const fam=PP.family(); if(!kid||!fam) return false;
  if(!(await PP.checkPin(pin))) return false;
  pushEvent(fam,{t:"extra",date:PP.today(),kid:kid.id,name:kid.name,min:+min,ts:Date.now()});
  if(!PP.isLocal(fam)) await PP.flush(fam);
  return true;
};

/* ---------- grown-up data access (used by the portal page) ---------- */
PP.admin = async (op, data, pin) => {
  const fam=PP.family();
  if(PP.isLocal(fam)){
    const s=localStore(fam);
    if(op==="saveKid"){ const k=data.kid; const i=s.kids.findIndex(x=>x.id===k.id); if(i>=0) s.kids[i]=k; else s.kids.push(k); saveLocal(fam,s); return {ok:true}; }
    if(op==="rows"){ const f=data.from,t=data.to, inR=e=>e.date>=f&&e.date<=t; return {ok:true,rounds:s.rounds.filter(inR),time:s.time.filter(inR),extra:s.extra.filter(inR),kids:s.kids}; }
    if(op==="setPin"){ s.pin=PP.hash(data.newPin); saveLocal(fam,s); return {ok:true}; }
    if(op==="settings"){ if(data&&data.familyName!=null){ fam.name=data.familyName; PP.saveFamilies(PP.families().map(f=>f.id===fam.id?fam:f)); } return {ok:true,familyName:fam.name,emails:""}; }
    return {ok:true};
  }
  await PP.flush(fam);
  const r=await PP.call(fam,Object.assign({a:"admin",op,pin},data||{}));
  if(op==="saveKid"||op==="settings") await PP.refresh(fam).catch(()=>{});
  return r;
};
PP.createLocalFamily = (name,pin) => {
  const fam={id:PP.uid(),name:name||"My Family",url:"",code:""};
  PP.addFamily(fam);
  saveLocal(fam,{kids:[],rounds:[],time:[],extra:[],pin:PP.hash(pin),emails:""});
  return fam;
};

/* ---------- voice: choose the clearest voice on this device ---------- */
const NOVELTY=/Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Ralph|Fred|Kathy|Grandma|Grandpa|Eddy|Flo|Reed|Rocko|Sandy|Shelley/i;
PP.SPEEDS = {slow:0.8, normal:1, fast:1.15};
PP.voiceList = () => {
  if(!("speechSynthesis" in window)) return [];
  return speechSynthesis.getVoices().filter(v=>/^en/i.test(v.lang) && !NOVELTY.test(v.name));
};
function voiceScore(v){
  const n=v.name, us=/en[-_]US/i.test(v.lang);
  let s = us ? 20 : 5;
  if(/Google US English/i.test(n)) s+=100;
  else if(/Premium/i.test(n)) s+=95;
  else if(/Natural/i.test(n)) s+=90;
  else if(/Enhanced/i.test(n)) s+=85;
  else if(/Google/i.test(n)) s+=60;
  else if(/Ava|Zoe|Allison|Evan|Nathan|Jenny|Aria|Guy|Michelle/i.test(n)) s+=50;
  else if(/Samantha/i.test(n)) s+=30;
  return s;
}
PP.voice = () => {
  const vs=PP.voiceList(), saved=LS.get("pp_voice",null);
  return (saved && vs.find(v=>v.name===saved)) || vs.slice().sort((a,b)=>voiceScore(b)-voiceScore(a))[0] || null;
};
PP.speed = () => PP.SPEEDS[LS.get("pp_speed","normal")] || 1;
let speakTimer=null;
/* wait (briefly) for the browser's voice list, which Chrome loads a moment after the page opens */
function withVoices(cb){
  if(PP.voiceList().length) return cb();
  let done=false; const go=()=>{ if(done) return; done=true; cb(); };
  try{ speechSynthesis.addEventListener("voiceschanged",go,{once:true}); }catch(e){}
  setTimeout(go,2000);
}
/* speak one or more phrases in order, with a pause between them */
PP.speak = (parts, rate, gap) => {
  if(!("speechSynthesis" in window)) return;
  parts = Array.isArray(parts) ? parts : [parts];
  clearTimeout(speakTimer);
  const busy = speechSynthesis.speaking || speechSynthesis.pending;
  if(busy) speechSynthesis.cancel();
  withVoices(()=>{
    const v=PP.voice(), r=(rate||0.9)*PP.speed();
    let i=0;
    const next=()=>{
      if(i>=parts.length) return;
      const u=new SpeechSynthesisUtterance(parts[i++]);
      u.rate=r; u.lang=(v&&v.lang)||"en-US"; try{ if(v) u.voice=v; }catch(e){}
      u.onend=()=>{ speakTimer=setTimeout(next, gap||700); };
      speechSynthesis.speak(u);
    };
    if(busy) speakTimer=setTimeout(next,80);   // Chrome can drop speech started right after cancel()
    else next();                               // speak at once, so tablets allow it
  });
};
PP.stopSpeaking = () => { clearTimeout(speakTimer); if("speechSynthesis" in window) speechSynthesis.cancel(); };
if("speechSynthesis" in window){
  speechSynthesis.getVoices();   // start loading the voice list right away
  // tablets only allow speech after a tap: unlock it on the first tap
  addEventListener("pointerdown",function unlock(){ try{ const u=new SpeechSynthesisUtterance(" "); u.volume=0; speechSynthesis.speak(u); }catch(e){} removeEventListener("pointerdown",unlock); },{once:true});
}
})();
