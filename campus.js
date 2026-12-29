'use strict';
/* Programmes, sessions and attendance, results, calendar. Each session is a normal submodule, so study logging and estimates just work. */
const PROGS=['IIM Bangalore','IIM Sambalpur'];
let prog='*';
const inProg=c=>prog==='*'||(c.prog||PROGS[0])===prog;
const progBar=()=>`<div class="row" style="justify-content:flex-start;margin-bottom:10px">${['*',...PROGS].map(p=>btn('cp-prog',p==='*'?'Both institutes':p,p,p===prog?'pri':'')).join('')}</div>`;
const CALKEY=KEY+'.cal';
const sesOf=c=>subs(c).filter(s=>s.ses);
function ensure(){
  for(const c of db.courses){
    c.prog||=PROGS[0];c.n??=0;c.len??=60;c.hpc??=2;c.credits??=3;c.key??='';
    let m=c.modules.find(m=>m.ses);
    if(+c.n>(c.made||0)){
      if(!m)c.modules.push(m={id:uid(),name:'Sessions',ses:true,subs:[]});
      for(let k=(c.made||0)+1;k<=+c.n;k++)m.subs.push({id:uid(),name:'Session '+k,done:false,adj:0,res:[],ses:{no:k,date:'',time:'',absent:false,auto:true}});
      c.made=+c.n;
    }
    for(const s of sesOf(c))if(s.ses.auto)s.adj=Math.round(c.len*c.hpc);
  }
}
const beforeCampus=save;
save=function(){ensure();beforeCampus()};

/* Attendance */
function att(courses){
  const all=courses.flatMap(sesOf),today=ago(0);
  const held=all.filter(s=>s.ses.absent||(s.ses.date&&s.ses.date<=today)),miss=held.filter(s=>s.ses.absent).length;
  return {total:all.length,held:held.length,went:held.length-miss,miss,pct:held.length?Math.round(100*(held.length-miss)/held.length):null};
}
const minAtt=()=>db.minAtt??75;
const spare=(a)=>Math.floor(a.total*(100-minAtt())/100)-a.miss;
const sesRow=(c,s)=>`<div class="mrow"><span>${esc(c.name)}, ${esc(s.name)}<br><small>${s.ses.date?esc(s.ses.date+' '+s.ses.time):'No date yet'}, ${subEst(s)} min study${s.done?', studied':''}</small></span><label class="pick"><input type="checkbox" data-a="cp-abs" data-id="${s.id}" ${s.ses.absent?'checked':''}>Absent</label>${btn('cp-plan','Plan',s.id,'soft')}${btn('quick','Log time',s.id,'soft')}</div>`;
VIEWS.Attendance=()=>{
  const x=scope(),a=att(x.courses),list=x.courses.filter(c=>sesOf(c).length);
  return head('Attendance',btn('cp-sync','Sync calendar','','pri'))+termBar(x)+stats([['Attendance',a.pct==null?'–':a.pct+'%'],['Attended',`${a.went} of ${a.held} held`],['Missed',a.miss],['Total sessions',a.total]])
  +`<div class="stack">${list.map(c=>{const t=att([c]),left=spare(t);return `<details class="card mk" data-c="${c.id}" ${flip.has('m'+c.id)?'open':''}><summary>${esc(c.name)}<small class="${left<0?'bad':''}">${t.pct==null?'Not started':t.pct+'% attended'}, ${left<0?-left+' over the absence limit':'can miss '+left+' more'}</small></summary>${bar(t.held,t.total)}${sesOf(c).map(s=>sesRow(c,s)).join('')}</details>`}).join('')||card('No sessions yet','<p>Add or edit a course and enter its number of sessions.</p>')}
  ${card('Settings',`<label>Minimum attendance %<input type="number" min="0" max="100" value="${minAtt()}" data-min></label><label>Calendar link (Apps Script web app URL with ?token=)<input type="url" value="${esc(localStorage.getItem(CALKEY)||'')}" data-cal></label>`)}</div>`;
};
async function calSync(quiet){
  const url=localStorage.getItem(CALKEY);
  if(!url)return quiet||alert('Paste your calendar link at the bottom of the Attendance page first.');
  try{
    const ev=await(await fetch(url)).json();if(!Array.isArray(ev))throw new Error('wrong token or link');
    let n=0;ensure();
    for(const c of db.courses.filter(c=>c.key.trim())){
      const mine=ev.filter(e=>e.title.toLowerCase().includes(c.key.trim().toLowerCase())).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
      const list=sesOf(c),used=new Set(),rest=[];
      const put=(s,e)=>{Object.assign(s.ses,{date:e.date,time:e.time});used.add(s);n++};
      for(const e of mine){const s=list.find(s=>!used.has(s)&&s.ses.date===e.date&&s.ses.time===e.time);s?put(s,e):rest.push(e)}
      for(const e of rest){const no=+(e.title.match(/session\s*(\d+)/i)||[])[1],s=list.find(s=>!used.has(s)&&(!no||s.ses.no===no));if(s)put(s,e)}
    }
    save();render();if(!quiet)alert(n+' sessions dated from your calendar.');
  }catch(e){if(!quiet)alert('Calendar sync failed: '+e.message)}
}

/* Results */
const pctOf=c=>has(c.score)?100*c.score/(+c.outof||100):result(c).total;
const wavg=(l,f)=>{const k=l.filter(c=>f(c)!=null),w=sum(k,c=>+c.credits||3);return w?sum(k,c=>f(c)*(+c.credits||3))/w:null};
const d2=v=>v==null?'–':(+v).toFixed(2);
const gpOf=c=>has(c.gp)?+c.gp:null;
function results(){
  db.sg||={};db.cg||={};
  return PROGS.filter(p=>prog==='*'||p===prog).map(p=>{
    const cs=db.courses.filter(c=>c.prog===p);if(!cs.length)return '';
    const terms=[...new Set(cs.map(c=>c.term||''))].sort((a,b)=>termNo(a)-termNo(b));
    const sems=terms.map(t=>{const l=cs.filter(c=>(c.term||'')===t),k=p+'|'+t,m=l.map(pctOf).filter(v=>v!=null);return {t,k,l,m,year:Math.ceil(termNo(t)/(p===PROGS[0]?3:2))||1,cr:sum(l,c=>+c.credits||3),gpa:has(db.sg[k])?+db.sg[k]:wavg(l,gpOf)}});
    const line=(name,l,gpa,extra='')=>{const m=l.map(pctOf).filter(v=>v!=null);return `<tr><td>${name}</td><td>${pc(wavg(l,pctOf))}</td><td>${m.length?pc(Math.max(...m)):'–'}</td><td>${m.length?pc(Math.min(...m)):'–'}</td><td>${d2(gpa)}</td><td>${extra}</td></tr>`};
    const cum=list=>{const k=list.filter(s=>s.gpa!=null),w=sum(k,s=>s.cr);return w?sum(k,s=>s.gpa*s.cr)/w:null};
    const years=[...new Set(sems.map(s=>s.year))];
    const th=a=>`<tr><th>${a}</th><th>Average</th><th>Highest</th><th>Lowest</th><th>GPA</th><th></th></tr>`;
    return card(p+': results',stats([['CGPA from college',d2(has(db.cg[p])?db.cg[p]:null)],['CGPA calculated',d2(cum(sems))],['Average marks',pc(wavg(cs,pctOf))]])
    +`<table>${th('Year')}${years.map(y=>{const s=sems.filter(s=>s.year===y);return line('Year '+y,s.flatMap(s=>s.l),cum(s))}).join('')}</table>`
    +sems.map(s=>`<h3 style="margin-top:20px">${esc(s.t||'No term')}</h3><table>${th('Subject')}${s.l.map(c=>line(esc(c.name),[c],gpOf(c),btn('cp-res','Enter result',c.id,'soft'))).join('')}${line('<b>Semester</b>',s.l,s.gpa)}</table><label>SGPA from college<input type="number" step="0.01" value="${esc(db.sg[s.k])}" data-sg="${esc(s.k)}"></label>`).join('')
    +`<label>CGPA from college<input type="number" step="0.01" value="${esc(db.cg[p])}" data-cg="${p}"></label>`);
  }).join('');
}
const marksView=VIEWS.Marks;
VIEWS.Marks=()=>marksView().replace('<div class="stack" style="margin:0 0 16px">',m=>m+results());

/* Dashboard and study log across both institutes */
const dash=VIEWS.Dashboard;
VIEWS.Dashboard=()=>{
  const x=scope(),a=att(x.courses),today=ago(0);
  const next=x.courses.flatMap(c=>sesOf(c).filter(s=>s.ses.date&&(s.ses.date>=today||!s.done)).map(s=>[c,s])).sort((a,b)=>(a[1].ses.date<today)-(b[1].ses.date<today)||a[1].ses.date.localeCompare(b[1].ses.date)).slice(0,5);
  const rows=PROGS.map(p=>{const cs=x.courses.filter(c=>c.prog===p),ids=new Set(cs.map(c=>c.id)),t=att(cs);return cs.length?`<tr><td>${p}</td><td>${pc(t.pct)}</td><td>${t.went} of ${t.held}</td><td>${hrs(sum(x.logs.filter(l=>ids.has(l.cid)),l=>+l.min))} of ${hrs(sum(cs,courseEst))}</td><td>${progress(cs.flatMap(subs))}%</td></tr>`:''}).join('');
  const block=stats([['Attendance',a.pct==null?'–':a.pct+'%'],['Classes attended',`${a.went} of ${a.held}`],['Sessions not yet studied',x.courses.flatMap(sesOf).filter(s=>!s.done&&s.ses.date&&s.ses.date<=today).length]])
  +`<div class="stack" style="margin:0 0 16px">${card('By institute',`<table><tr><th>Institute</th><th>Attendance</th><th>Classes</th><th>Studied</th><th>Completed</th></tr>${rows}</table>`)}${card('Next sessions to prepare',next.map(([c,s])=>sesRow(c,s)).join(''))}</div>`;
  return dash().replace('<div class="stats">',m=>block+m);
};
VIEWS['Study log']=()=>{
  const ids=new Set(db.courses.filter(inProg).map(c=>c.id)),l=db.logs.filter(l=>ids.has(l.cid)),week=monday();
  return head('Study log',add('add-log','Record study time','','pri'))+progBar()+stats([['This week',hrs(sum(l.filter(x=>x.date>=week),x=>+x.min))],['All time',hrs(sum(l,x=>+x.min))],['Entries',l.length]])+card('Entries',logTable(newest(l)));
};

FIELDS.course=[['name','Course name'],['prog','Institute','select',()=>PROGS.map(p=>[p,p])],['term','Semester or term (e.g. Sem 1)'],['credits','Credits','number'],['n','Number of sessions (0 if none)','number'],['len','Minutes per session','number'],['hpc','Study hours per class hour','number'],['key','Calendar title contains (optional)']];
document.addEventListener('click',e=>{
  const t=e.target.closest('[data-a^="cp-"]');if(!t)return;
  const {a,id}=t.dataset,sub=()=>db.courses.flatMap(subs).find(s=>s.id===id);
  if(a==='cp-prog'){prog=id;term=null}
  if(a==='cp-abs'){sub().ses.absent=t.checked;save()}
  if(a==='cp-sync')return calSync();
  if(a==='cp-plan'){const s=sub();return form('Plan '+esc(s.name),[['title','What to study'],['adj','Study minutes (blank = course default)','number'],['day','Class date','date']],{title:s.name.replace(/^Session \d+:?\s*/,''),adj:s.ses.auto?'':s.adj,day:s.ses.date},v=>{s.name='Session '+s.ses.no+(v.title?': '+v.title:'');s.ses.auto=!has(v.adj);if(!s.ses.auto)s.adj=+v.adj;s.ses.date=v.day})}
  if(a==='cp-res'){const c=db.courses.find(c=>c.id===id);return form('Result: '+esc(c.name),[['adj','Marks obtained','number'],['title','Out of (default 100)'],['notes','Grade point from college'],['credits','Credits','number']],{adj:c.score??'',title:c.outof??'',notes:c.gp??'',credits:c.credits},v=>{Object.assign(c,{score:v.adj,outof:v.title,gp:v.notes,credits:+v.credits})})}
  render();
});
document.addEventListener('change',e=>{
  const t=e.target,d=t.dataset;
  if(d.sg!==undefined)db.sg[d.sg]=t.value;else if(d.cg)db.cg[d.cg]=t.value;else if(d.min!==undefined)db.minAtt=+t.value;
  else if(d.cal!==undefined){localStorage.setItem(CALKEY,t.value.trim());return}else return;
  save();render();
});
ICONS.Attendance='M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4';
{const all={...VIEWS};for(const k in VIEWS)delete VIEWS[k];for(const k of ['Dashboard','Courses','Attendance','Study log','Marks','Analytics','Insights','Settings'])VIEWS[k]=all[k]}
if(canSave)save();render();calSync(true);
