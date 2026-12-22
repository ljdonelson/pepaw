/**
 * PePaw's Learning Games: family record keeper
 * (c) 2026 L J Donelson. All rights reserved.
 *
 * Paste this whole file into Extensions > Apps Script for a family's Google Sheet.
 * Then use the "PePaw" menu in the sheet: 1) Set up this family, 2) deploy, 3) Get the setup link.
 */

var SITE = 'https://ljdonelson.github.io/pepaw/';
var TABS = {
  Kids:   ['id','name','avatar','grade','goal','limitSchool','limitWeekend','warn','games','spelling','math','active','updated'],
  Rounds: ['when','date','kidId','kid','game','subject','mode','detail','score','total','percent','seconds','missed','level','id'],
  Time:   ['date','kidId','kid','game','seconds','when','id'],
  Extra:  ['date','kidId','kid','minutes','when','id'],
  Settings: ['setting','value']
};
var TEXT_COLS = { Kids:[1], Rounds:[2], Time:[1], Extra:[1] };   // keep ids and dates as plain text

/* ---------------- sheet menu ---------------- */
function onOpen(){
  SpreadsheetApp.getUi().createMenu('PePaw')
    .addItem('1. Set up this family', 'menuSetup')
    .addItem('2. Get the family setup link', 'menuLink')
    .addSeparator()
    .addItem('Change the grown-up PIN', 'menuPin')
    .addItem('Set weekly email recipients', 'menuEmails')
    .addItem('Turn on weekly emails (Sunday 6 PM)', 'menuTrigger')
    .addItem('Send this week\'s email now', 'weeklyEmail')
    .addToUi();
}
function props(){ return PropertiesService.getScriptProperties(); }
function ss(){ return SpreadsheetApp.getActiveSpreadsheet(); }
function tab(name){
  var sh = ss().getSheetByName(name);
  if(!sh){
    sh = ss().insertSheet(name);
    sh.getRange(1,1,1,TABS[name].length).setValues([TABS[name]]).setFontWeight('bold');
    sh.setFrozenRows(1);
    (TEXT_COLS[name]||[]).forEach(function(c){ sh.getRange(1,c,sh.getMaxRows(),1).setNumberFormat('@'); });
    if(name==='Kids') sh.getRange(1,2,sh.getMaxRows(),1).setNumberFormat('@');
  }
  return sh;
}
function setting(key, val){
  var sh = tab('Settings'), data = sh.getDataRange().getValues();
  for(var i=1;i<data.length;i++){ if(data[i][0]===key){ if(val!==undefined) sh.getRange(i+1,2).setValue(val); return val!==undefined?val:data[i][1]; } }
  if(val!==undefined){ sh.appendRow([key,val]); return val; }
  return '';
}
function menuSetup(){
  var ui = SpreadsheetApp.getUi();
  var n = ui.prompt('Family name', 'What should this family be called? (for example: The Donelson Family)', ui.ButtonSet.OK_CANCEL);
  if(n.getSelectedButton()!==ui.Button.OK) return;
  var p = ui.prompt('Grown-up PIN', 'Choose a PIN of 4 to 8 digits for the grown-up area. Keep it from the children.', ui.ButtonSet.OK_CANCEL);
  if(p.getSelectedButton()!==ui.Button.OK) return;
  var pin = String(p.getResponseText()).trim();
  if(!/^\d{4,8}$/.test(pin)){ ui.alert('The PIN must be 4 to 8 digits. Please run Set up again.'); return; }
  var e = ui.prompt('Weekly email', 'Who should get the weekly progress email? Separate addresses with commas. You can change this later.', ui.ButtonSet.OK_CANCEL);
  Object.keys(TABS).forEach(tab);
  var first = ss().getSheetByName('Sheet1'); if(first && first.getLastRow()===0 && ss().getSheets().length>1) ss().deleteSheet(first);
  setting('familyName', n.getResponseText().trim() || 'Family');
  if(e.getSelectedButton()===ui.Button.OK) setting('emails', e.getResponseText().trim());
  props().setProperty('PIN', pin);
  if(!props().getProperty('CODE')) props().setProperty('CODE', Utilities.getUuid().replace(/-/g,'').slice(0,16));
  ui.alert('Setup is done.\n\nNext: click Deploy > New deployment, choose "Web app", set "Execute as: Me" and "Who has access: Anyone", then click Deploy and allow access.\n\nCopy the Web app URL it shows (it ends with /exec), then use PePaw > 2. Get the family setup link.');
}
function menuLink(){
  var ui = SpreadsheetApp.getUi();
  if(!props().getProperty('CODE')){ ui.alert('Please run PePaw > 1. Set up this family first.'); return; }
  var saved = props().getProperty('URL') || '';
  var r = ui.prompt('Web app address', 'Paste the "Web app" URL shown when you deployed (it ends with /exec).'+(saved?'\n\nLeave blank to use: '+saved:''), ui.ButtonSet.OK_CANCEL);
  if(r.getSelectedButton()!==ui.Button.OK) return;
  var url = String(r.getResponseText()).trim() || saved;
  if(!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url)){ ui.alert('That address should start with https://script.google.com/ and end with /exec. Please copy it from Deploy > Manage deployments.'); return; }
  props().setProperty('URL', url);
  var json = JSON.stringify({n:setting('familyName'), u:url, c:props().getProperty('CODE')});
  var link = SITE + '?join=' + Utilities.base64EncodeWebSafe(Utilities.newBlob(json).getBytes()).replace(/=+$/,'');
  var html = HtmlService.createHtmlOutput('<p style="font-family:sans-serif">Open this link once on each device this family uses. Keep it private, like a house key.</p>'+
    '<textarea style="width:100%;height:110px" onclick="this.select()">'+link+'</textarea>').setWidth(520).setHeight(220);
  ui.showModalDialog(html, 'Family setup link');
}
function menuPin(){
  var ui = SpreadsheetApp.getUi(), p = ui.prompt('New grown-up PIN', 'Enter a new PIN of 4 to 8 digits.', ui.ButtonSet.OK_CANCEL);
  if(p.getSelectedButton()!==ui.Button.OK) return;
  var pin = String(p.getResponseText()).trim();
  if(!/^\d{4,8}$/.test(pin)){ ui.alert('The PIN must be 4 to 8 digits.'); return; }
  props().setProperty('PIN', pin); ui.alert('The PIN was changed.');
}
function menuEmails(){
  var ui = SpreadsheetApp.getUi(), e = ui.prompt('Weekly email', 'Current: '+(setting('emails')||'none')+'\n\nEnter addresses separated by commas.', ui.ButtonSet.OK_CANCEL);
  if(e.getSelectedButton()===ui.Button.OK){ setting('emails', e.getResponseText().trim()); ui.alert('Saved.'); }
}
function menuTrigger(){
  ScriptApp.getProjectTriggers().forEach(function(t){ if(t.getHandlerFunction()==='weeklyEmail') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('weeklyEmail').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(18).create();
  SpreadsheetApp.getUi().alert('Weekly emails are on. They go out each Sunday around 6 PM.');
}

/* ---------------- web app ---------------- */
function doGet(){ return out({ok:true, app:'PePaw'}); }
function doPost(e){
  var lock = LockService.getScriptLock();
  try{
    var b = JSON.parse(e.postData.contents);
    if(!b.code || b.code !== props().getProperty('CODE')) return out({ok:false, error:'Unknown family code'});
    lock.waitLock(20000);
    if(b.a==='state') return out(state(b.date));
    if(b.a==='sync'){ var seen=recentIds(); (b.events||[]).forEach(function(ev){ if(ev.id && seen[ev.id]) return; saveEvent(ev); if(ev.id) seen[ev.id]=1; }); return out(state(b.date)); }
    if(b.a==='admin'){
      if(String(b.pin||'') !== props().getProperty('PIN')) return out({ok:false, error:'Wrong PIN'});
      return out(admin(b));
    }
    return out({ok:false, error:'Unknown action'});
  }catch(err){ return out({ok:false, error:String(err)}); }
  finally{ try{ lock.releaseLock(); }catch(x){} }
}
function out(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function tz(){ return ss().getSpreadsheetTimeZone(); }
function dstr(v){ return (v instanceof Date) ? Utilities.formatDate(v, tz(), 'yyyy-MM-dd') : String(v); }
function rows(name){
  var sh = tab(name), v = sh.getDataRange().getValues(), h = v.shift();
  return v.filter(function(r){ return r.join('')!==''; }).map(function(r){ var o={}; h.forEach(function(k,i){ o[k]=r[i]; }); if(o.date!==undefined) o.date=dstr(o.date); return o; });
}
function kids(){
  return rows('Kids').map(function(r){
    var j=function(s,d){ try{ return s?JSON.parse(s):d; }catch(e){ return d; } };
    var num=function(s){ return s===''||s===null ? null : Number(s); };
    return {id:String(r.id), name:String(r.name), avatar:r.avatar, grade:Number(r.grade), goal:num(r.goal), limitSchool:num(r.limitSchool), limitWeekend:num(r.limitWeekend),
      warn:num(r.warn), games:j(r.games,null), spelling:j(r.spelling,{type:'school'}), math:r.math||null, active:r.active!==false && String(r.active)!=='FALSE'};
  });
}
function state(date){
  var secs={}, extra={};
  rows('Time').forEach(function(r){ if(r.date===date){ secs[r.kidId]=(secs[r.kidId]||0)+Number(r.seconds||0); } });
  rows('Extra').forEach(function(r){ if(r.date===date){ extra[r.kidId]=(extra[r.kidId]||0)+Number(r.minutes||0); } });
  return {ok:true, familyName:setting('familyName'), kids:kids(), today:{date:date, secs:secs, extra:extra}};
}
function recentIds(){
  var seen={};
  ['Rounds','Time','Extra'].forEach(function(n){
    var sh=tab(n), col=TABS[n].indexOf('id')+1, last=sh.getLastRow();
    if(last<2) return;
    var from=Math.max(2,last-1500);
    sh.getRange(from,col,last-from+1,1).getValues().forEach(function(r){ if(r[0]) seen[r[0]]=1; });
  });
  return seen;
}
function saveEvent(ev){
  var when = new Date(ev.ts||Date.now());
  if(ev.t==='time') tab('Time').appendRow([ev.date, ev.kid, ev.name, ev.game, Number(ev.sec)||0, when, ev.id||'']);
  else if(ev.t==='extra') tab('Extra').appendRow([ev.date, ev.kid, ev.name, Number(ev.min)||0, when, ev.id||'']);
  else if(ev.t==='round'){
    var pct = ev.total ? Math.round(100*ev.score/ev.total) : '';
    tab('Rounds').appendRow([when, ev.date, ev.kid, ev.name, ev.game, ev.subject, ev.mode, ev.detail, ev.score, ev.total, pct, Number(ev.sec)||0, ev.missed||'', ev.level||'', ev.id||'']);
  }
}
function admin(b){
  if(b.op==='login') return {ok:true};
  if(b.op==='saveKid'){
    var k=b.kid, sh=tab('Kids'), v=sh.getDataRange().getValues();
    var row=[k.id,k.name,k.avatar,k.grade,k.goal,k.limitSchool==null?'':k.limitSchool,k.limitWeekend==null?'':k.limitWeekend,k.warn,
      k.games?JSON.stringify(k.games):'', JSON.stringify(k.spelling||{type:'school'}), k.math||'', k.active!==false, new Date()];
    for(var i=1;i<v.length;i++){ if(String(v[i][0])===String(k.id)){ sh.getRange(i+1,1,1,row.length).setValues([row]); return {ok:true}; } }
    sh.appendRow(row); return {ok:true};
  }
  if(b.op==='rows'){
    var inR=function(r){ return r.date>=b.from && r.date<=b.to; };
    var rd=rows('Rounds').filter(inR).map(function(r){ return {date:r.date,kid:String(r.kidId),game:r.game,subject:r.subject,mode:r.mode,detail:r.detail,score:Number(r.score),total:Number(r.total),sec:Number(r.seconds),missed:String(r.missed||''),level:r.level}; });
    var tm=rows('Time').filter(inR).map(function(r){ return {date:r.date,kid:String(r.kidId),game:r.game,sec:Number(r.seconds)}; });
    var ex=rows('Extra').filter(inR).map(function(r){ return {date:r.date,kid:String(r.kidId),min:Number(r.minutes)}; });
    return {ok:true, rounds:rd, time:tm, extra:ex, kids:kids()};
  }
  if(b.op==='setPin'){ if(!/^\d{4,8}$/.test(String(b.newPin))) return {ok:false,error:'PIN must be 4 to 8 digits'}; props().setProperty('PIN',String(b.newPin)); return {ok:true}; }
  if(b.op==='settings'){
    if(b.familyName!=null) setting('familyName', b.familyName);
    if(b.emails!=null) setting('emails', b.emails);
    return {ok:true, familyName:setting('familyName'), emails:setting('emails')};
  }
  return {ok:false, error:'Unknown request'};
}

/* ---------------- weekly email ---------------- */
function weeklyEmail(){
  var to = String(setting('emails')||'').trim(); if(!to) return;
  var end = new Date(); end.setHours(12); if(end.getDay()!==6) end.setDate(end.getDate()-((end.getDay()+1)%7));   // last Saturday (or today if Saturday)
  var days=[]; for(var i=6;i>=0;i--){ var d=new Date(end); d.setDate(end.getDate()-i); days.push(d); }
  var from=dstr(days[0]), to2=dstr(days[6]);
  var inR=function(r){ return r.date>=from && r.date<=to2; };
  var T=rows('Time').filter(inR), R=rows('Rounds').filter(inR), E=rows('Extra').filter(inR);
  var fam=setting('familyName')||'Family';
  var html='<div style="font-family:Arial,sans-serif;color:#1b2333"><h2 style="color:#1d3557">PePaw\'s Learning Games: '+fam+'</h2><p>Week of '+Utilities.formatDate(days[0],tz(),'EEEE, MMMM d')+' to '+Utilities.formatDate(days[6],tz(),'EEEE, MMMM d, yyyy')+'</p>';
  kids().filter(function(k){ return k.active; }).forEach(function(k){
    var t=T.filter(function(r){ return String(r.kidId)===k.id; }), rr=R.filter(function(r){ return String(r.kidId)===k.id; }), ee=E.filter(function(r){ return String(r.kidId)===k.id; });
    var total=t.reduce(function(a,r){ return a+Number(r.seconds||0); },0)/60;
    html+='<h3 style="color:#1d3557;margin-bottom:4px">'+(k.avatar||'')+' '+k.name+'</h3>';
    if(total<1){ html+='<p>'+k.name+' did not play this week. A little practice next week would be great!</p>'; return; }
    html+='<table cellpadding="6" style="border-collapse:collapse;font-size:14px"><tr style="background:#1d3557;color:#fff"><th align="left">Day</th><th align="right">Minutes</th><th align="left">Games</th><th align="left">Notes</th></tr>';
    days.forEach(function(d){
      var ds=dstr(d), m=t.filter(function(r){return r.date===ds;}).reduce(function(a,r){return a+Number(r.seconds||0);},0)/60;
      var g={}; rr.filter(function(r){return r.date===ds;}).forEach(function(r){ g[r.game]=1; });
      var x=ee.filter(function(r){return r.date===ds;}).reduce(function(a,r){return a+Number(r.minutes||0);},0);
      var notes=[]; if(k.goal && m>=k.goal) notes.push('Goal met'); if(x) notes.push('+'+x+' min added');
      html+='<tr style="border-bottom:1px solid #ddd"><td>'+Utilities.formatDate(d,tz(),'EEE, MMM d')+'</td><td align="right">'+Math.round(m)+'</td><td>'+Object.keys(g).join(', ')+'</td><td>'+notes.join(', ')+'</td></tr>';
    });
    var sc=rr.reduce(function(a,r){return a+Number(r.score||0);},0), tot=rr.reduce(function(a,r){return a+Number(r.total||0);},0);
    var played=days.filter(function(d){ var ds=dstr(d); return t.some(function(r){ return r.date===ds && Number(r.seconds)>0; }); }).length;
    var miss={}; rr.forEach(function(r){ String(r.missed||'').split(';').forEach(function(m){ m=m.trim(); if(m) miss[m]=(miss[m]||0)+1; }); });
    var top=Object.keys(miss).sort(function(a,b){ return miss[b]-miss[a]; }).slice(0,8);
    html+='</table><p><b>Total:</b> '+Math.round(total)+' minutes on '+played+' day'+(played===1?'':'s')+', '+rr.length+' rounds'+(tot?', '+Math.round(100*sc/tot)+'% correct':'')+'.</p>';
    if(top.length) html+='<p><b>To practice:</b> '+top.join(', ')+'</p>';
  });
  html+='<p style="color:#5b6578;font-size:12px">Sent by the family\'s PePaw\'s Learning Games sheet. To stop these emails, use the PePaw menu in the sheet to change the recipients.</p></div>';
  MailApp.sendEmail({to:to, subject:'PePaw\'s Learning Games: weekly progress for '+fam, htmlBody:html});
}
