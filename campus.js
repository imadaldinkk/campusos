'use strict';
/* Programmes, sessions and attendance, results, calendar. Each session is a normal submodule, so study logging and estimates just work. */
const PROGS=['IIM Bangalore','IIM Sambalpur'];
let prog='*';
const inProg=c=>prog==='*'||(c.prog||PROGS[0])===prog;
const progBar=()=>`<div class="row" style="justify-content:flex-start;margin-bottom:10px">${['*',...PROGS].map(p=>btn('cp-prog',p==='*'?'Both institutes':p,p,p===prog?'pri':'')).join('')}</div>`;
const CALKEY=KEY+'.cal';
const SBP=c=>c?.prog===PROGS[1];
const sesOf=c=>SBP(c)?subs(c).filter(s=>s.ses):[];
function ensure(){
  for(const c of db.courses){
    c.prog||=PROGS[0];c.n??=0;c.len??=60;c.hpc??=2;c.credits??=3;c.key??='';
    if(!SBP(c))continue;
    let m=c.modules.find(m=>m.ses);
    if(m&&+c.n<c.made){const used=new Set(db.logs.map(l=>l.sid));m.subs=m.subs.filter(s=>s.ses.no<=+c.n||!s.ses.auto||s.done||s.ses.absent||s.res.length||used.has(s.id)||s.name!=='Session '+s.ses.no);c.made=+c.n}
    if(+c.n>(c.made||0)){
      if(!m)c.modules.push(m={id:uid(),name:'Sessions',ses:true,subs:[]});
      for(let k=(c.made||0)+1;k<=+c.n;k++)m.subs.push({id:uid(),name:'Session '+k,done:false,adj:0,res:[],ses:{no:k,date:'',time:'',absent:false,auto:true}});
      c.made=+c.n;
    }
    for(const s of sesOf(c))if(s.ses.auto)s.adj=sum(s.res,resEst)>0?0:Math.round(c.len*c.hpc);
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
  const was=prog;prog=PROGS[1];const x=scope(),terms=termBar(x).replace(progBar(),'');prog=was;
  const a=att(x.courses),list=x.courses.filter(c=>sesOf(c).length);
  return head('Attendance',btn('cp-sync','Sync calendar','','pri'))+terms+stats([['Attendance',a.pct==null?'–':a.pct+'%'],['Attended',`${a.went} of ${a.held} held`],['Missed',a.miss],['Total sessions',a.total]])
  +`<div class="stack">${list.map(c=>{const t=att([c]),left=spare(t);return `<details class="card mk" data-c="${c.id}" ${flip.has('m'+c.id)?'open':''}><summary>${esc(c.name)}<small class="${left<0?'bad':''}">${t.pct==null?'Not started':t.pct+'% attended'}, ${left<0?-left+' over the absence limit':'can miss '+left+' more'}</small></summary>${bar(t.held,t.total)}${sesOf(c).map(s=>sesRow(c,s)).join('')}</details>`}).join('')||card('No sessions yet','<p>Add an IIM Sambalpur course and enter its number of sessions.</p>')}
  ${card('Settings',`<label>Minimum attendance %<input type="number" min="0" max="100" value="${minAtt()}" data-min></label><label>Calendar link (Apps Script web app URL with ?token=)<input type="url" value="${esc(localStorage.getItem(CALKEY)||'')}" data-cal></label>`)}</div>`;
};
async function calSync(quiet){
  const url=localStorage.getItem(CALKEY);
  if(!url)return quiet||alert('Paste your calendar link at the bottom of the Attendance page first.');
  try{
    const ev=await(await fetch(url)).json();if(!Array.isArray(ev))throw new Error('wrong token or link');
    let n=0;ensure();
    for(const c of db.courses.filter(SBP)){
      const key=(c.key.trim()||c.name).toLowerCase();
      const mine=ev.filter(e=>e.title.replace(/\s*\(\d+\)\s*$/,'').trim().toLowerCase()===key).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
      const list=sesOf(c),used=new Set(),rest=[];
      const put=(s,e)=>{Object.assign(s.ses,{date:e.date,time:e.time});used.add(s);n++};
      for(const e of mine){const no=+(e.title.match(/\((\d+)\)\s*$/)||[])[1];if(no){const s=list.find(s=>s.ses.no===no);if(s)put(s,e);continue}const s=list.find(s=>!used.has(s)&&s.ses.date===e.date&&s.ses.time===e.time);s?put(s,e):rest.push(e)}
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
const markText=c=>has(c.score)?c.score+' / '+(c.outof||100):'–';
const gradeOf=c=>SBP(c)?esc(c.grade||'–'):pctOf(c)==null?'–':GRADES.find(g=>Math.round(pctOf(c))>=g[1])?.[0]||'U';
const inTerm=(cs,t)=>cs.filter(c=>(c.term||'')===t);
const cum=list=>{const k=list.filter(x=>x.gpa!=null),w=sum(k,x=>x.cr);return w?sum(k,x=>x.gpa*x.cr)/w:null};
function semsOf(p){
  const cs=db.courses.filter(c=>c.prog===p);
  return [...new Set(cs.map(c=>c.term||''))].sort((a,b)=>termNo(a)-termNo(b)).map(t=>{const l=inTerm(cs,t),k=p+'|'+t;return {t,k,l,year:Math.ceil(termNo(t)/(p===PROGS[0]?3:2))||1,cr:sum(l,c=>+c.credits||3),gpa:has(db.sg?.[k])?+db.sg[k]:wavg(l,gpOf)}});
}
const cgpaOf=()=>has(db.cg?.[PROGS[1]])?+db.cg[PROGS[1]]:cum(semsOf(PROGS[1]));
const spread=l=>{const m=l.map(pctOf).filter(v=>v!=null);return [pc(wavg(l,pctOf)),m.length?pc(Math.max(...m)):'–',m.length?pc(Math.min(...m)):'–']};
const table=(heads,rows)=>`<table><tr>${heads.map(h=>`<th>${h}</th>`).join('')}</tr>${rows.map(r=>`<tr>${r.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</table>`;
function results(){
  db.sg||={};db.cg||={};
  return PROGS.filter(p=>prog==='*'||p===prog).map(p=>{
    const sems=semsOf(p),cs=sems.flatMap(x=>x.l),rel=p===PROGS[1];if(!cs.length)return '';
    const years=[...new Set(sems.map(x=>x.year))];
    const top=rel?[['CGPA from college',d2(has(db.cg[p])?db.cg[p]:null)],['CGPA calculated',d2(cum(sems))],['Average marks',spread(cs)[0]]]:[['Overall percentage',spread(cs)[0]],['Highest',spread(cs)[1]],['Lowest',spread(cs)[2]]];
    const yearRows=years.map(y=>{const ss=sems.filter(x=>x.year===y);return ['Year '+y,...spread(ss.flatMap(x=>x.l)),...(rel?[d2(cum(ss))]:[])]});
    return card(p+(rel?': relative grading':': percentage, absolute grading'),stats(top)
    +table(['Year','Average','Highest','Lowest',...(rel?['GPA']:[])],yearRows)
    +sems.map(x=>{const sp=spread(x.l);return `<h3 style="margin-top:20px">${esc(x.t||'No term')}</h3><p class="mute">Average ${sp[0]}, highest ${sp[1]}, lowest ${sp[2]}${rel?', SGPA '+d2(x.gpa)+(has(db.sg[x.k])?' (college)':' (calculated)'):''}</p>`
      +table(['Subject','Marks','Percentage','Grade',...(rel?['Grade point']:[]),''],x.l.map(c=>[esc(c.name),esc(markText(c)),pc(pctOf(c)),gradeOf(c),...(rel?[d2(gpOf(c))]:[]),btn('cp-res','Enter marks',c.id,'soft')]))
      +(rel?`<label>SGPA from college<input type="number" min="0" step="0.01" value="${esc(db.sg[x.k])}" data-sg="${esc(x.k)}"></label>`:'')}).join('')
    +(rel?`<label>CGPA from college<input type="number" min="0" step="0.01" value="${esc(db.cg[p])}" data-cg="${p}"></label>`:''));
  }).join('');
}
const marksView=VIEWS.Marks;
VIEWS.Marks=()=>marksView().replace('<div class="stack" style="margin:0 0 16px">',m=>m+results());

/* Dashboard and study log across both institutes */
const dash=VIEWS.Dashboard;
VIEWS.Dashboard=()=>{
  const x=scope(),a=att(x.courses),today=ago(0);
  const next=x.courses.flatMap(c=>sesOf(c).filter(s=>s.ses.date&&(s.ses.date>=today||!s.done)).map(s=>[c,s])).sort((a,b)=>(a[1].ses.date<today)-(b[1].ses.date<today)||a[1].ses.date.localeCompare(b[1].ses.date)).slice(0,5);
  const rows=PROGS.map(p=>{const cs=x.courses.filter(c=>c.prog===p),ids=new Set(cs.map(c=>c.id)),t=att(cs);return cs.length?`<tr><td>${p}</td><td>${p===PROGS[1]?pc(t.pct):'Not tracked'}</td><td>${p===PROGS[1]?t.went+' of '+t.held:'Online'}</td><td>${hrs(sum(x.logs.filter(l=>ids.has(l.cid)),l=>+l.min))} of ${hrs(sum(cs,courseEst))}</td><td>${progress(cs.flatMap(subs))}%</td><td>${pc(wavg(cs,pctOf))}</td><td>${p===PROGS[1]?d2(cgpaOf()):'–'}</td></tr>`:''}).join('');
  const block=(a.total?stats([['Attendance',a.pct==null?'–':a.pct+'%'],['Classes attended',`${a.went} of ${a.held}`],['Sessions not yet studied',x.courses.flatMap(sesOf).filter(s=>!s.done&&s.ses.date&&s.ses.date<=today).length]]):'')
  +`<div class="stack" style="margin:0 0 16px">${card('By institute',`<table><tr><th>Institute</th><th>Attendance</th><th>Classes</th><th>Studied</th><th>Completed</th><th>Average marks</th><th>CGPA</th></tr>${rows}</table>`)}${a.total?card('Next sessions to prepare',next.map(([c,s])=>sesRow(c,s)).join('')):''}</div>`;
  return dash().replace('<div class="stats">',m=>block+m);
};
VIEWS['Study log']=()=>{
  const ids=new Set(db.courses.filter(inProg).map(c=>c.id)),l=db.logs.filter(l=>ids.has(l.cid)),week=monday();
  return head('Study log',add('add-log','Record study time','','pri'))+progBar()+stats([['This week',hrs(sum(l.filter(x=>x.date>=week),x=>+x.min))],['All time',hrs(sum(l,x=>+x.min))],['Entries',l.length]])+card('Entries',logTable(newest(l)));
};

const forSBP=v=>v.prog===PROGS[1];
FIELDS.course=[['name','Course name'],['prog','Institute','select',()=>PROGS.map(p=>[p,p])],['term','Term (Bangalore) or semester (Sambalpur), e.g. Sem 1'],['credits','Credits','number'],...[['n','Number of sessions'],['len','Minutes per session'],['hpc','Study hours needed for each class hour']].map(([k,l])=>[k,l,'number',null,forSBP]),['key','Name in your calendar (blank = course name)','text',null,forSBP]];
/* Study entry: Sambalpur courses have no module step */
NEWLOG[2]=[...NEWLOG[2].slice(0,4),v=>{const c=db.courses.find(c=>c.id===v.cid);if(!SBP(c))return true;v.mid=c.modules.find(m=>m.ses)?.id||'';return false}];
NEWLOG[3]=['picks','Sessions or submodules','picks'];

/* Sambalpur course page: a flat list of sessions */
function sessionPage(c){
  const list=sesOf(c),est=courseEst(c),did=sum(subs(c),doneMin),a=att([c]);
  const tick=(act,id,on,name)=>`<input type="checkbox" data-a="${act}" data-id="${id}" aria-label="${esc(name)} studied" ${on?'checked':''}>`;
  return head(esc(c.name),btn('back',ic('back')+'All courses')+' '+add('cp-addses','Session',c.id,'pri'))
  +stats([['Sessions',list.length],['Estimated study',hrs(est)],['Studied',hrs(spent('cid',c.id))],['Remaining',hrs(est-did)],['Attendance',a.pct==null?'–':a.pct+'%']])+bar(did,est)
  +card('Sessions',list.map(s=>`<div class="sub"><div class="row line"><span class="name">${tick('done',s.id,s.done,s.name)}<span class="${s.done?'did':''}">${esc(s.name)}</span><small>${s.ses.date?esc(s.ses.date)+', ':''}${subEst(s)} min${spent('sid',s.id)?', '+spent('sid',s.id)+' studied':''}${s.ses.absent?', absent':''}</small></span><span class="acts">${tools('sub',s.id).replace('edit-sub','cp-plan')}${btn('cp-plan','Plan',s.id,'soft')}${add('add-res','Material',s.id)}${btn('quick','Log time',s.id,'soft')}</span></div>${s.res.map(r=>`<div class="res row line"><span class="name">${tick('done-res',r.id,isDone(s,r),r.title)}<span>${esc(r.title)}</span><small>${esc(typeOf(r.type).name)}, ${Math.round(resEst(r))} min</small></span><span class="acts">${tools('res',r.id)}</span></div>`).join('')}</div>`).join('')||'<p class="mute">Edit this course and enter its number of sessions.</p>');
}
const coursesView=VIEWS.Courses;
const link=(h,v)=>v?`<a href="${h}:${esc(v)}">${esc(v)}</a>`:'';
function courseExtras(c){
  const marks=`<div class="row"><span>Marks ${esc(markText(c))}, ${pc(pctOf(c))}, grade ${gradeOf(c)}${SBP(c)?', grade point '+d2(gpOf(c)):''}</span>${btn('cp-res','Enter marks',c.id,'soft')}</div>`;
  const profs=(c.profs||[]).map(p=>`<div class="mrow"><span><b>${esc(p.pname||'Professor')}</b>${p.title?', '+esc(p.title):''}<br><small>${[link('mailto',p.email),link('tel',p.phone),esc(p.office),esc(p.notes)].filter(Boolean).join('<br>')}</small></span>${btn('cp-pedit','Edit',p.id,'soft')}${btn('cp-pdel','✕',p.id,'ib')}</div>`).join('');
  return `<div class="stack">${card('Result',marks)}${card('Professors',(profs||'<p class="mute">Optional. Add one or more.</p>')+add('cp-prof','Professor',c.id))}</div>`;
}
function profForm(c,p){
  form(p?'Edit professor':'Add professor',[['pname','Name'],['title','Role or part taught'],['email','Email','email'],['phone','Phone','tel'],['office','Office and hours'],['notes','Anything else']],p||{},v=>{
    if(!Object.values(v).some(Boolean))return false;
    if(p)Object.assign(p,v);else (c.profs||=[]).push({...v,id:uid()});
  });
}
VIEWS.Courses=()=>{const c=db.courses.find(c=>c.id===open);return c?(SBP(c)?sessionPage(c):coursesView())+courseExtras(c):coursesView()};
document.addEventListener('click',e=>{
  const t=e.target.closest('[data-a^="cp-"]');if(!t)return;
  const {a,id}=t.dataset,sub=()=>db.courses.flatMap(subs).find(s=>s.id===id);
  if(a==='cp-prog'){prog=id;term=null}
  if(a==='cp-abs'){sub().ses.absent=t.checked;save()}
  if(a==='cp-sync')return calSync();
  if(a==='cp-addses'){const c=db.courses.find(c=>c.id===id);c.n=(c.made||0)+1;save()}
  if(a==='cp-plan'){const s=sub();return form('Plan '+esc(s.name),[['title','What to study'],['adj','Study minutes (blank = course default)','number'],['day','Class date','date']],{title:s.name.replace(/^Session \d+:?\s*/,''),adj:s.ses.auto?'':s.adj,day:s.ses.date},v=>{s.name='Session '+s.ses.no+(v.title?': '+v.title:'');s.ses.auto=!has(v.adj);if(!s.ses.auto)s.adj=+v.adj;s.ses.date=v.day})}
  if(a==='cp-res'){const c=db.courses.find(c=>c.id===id);return form('Marks: '+esc(c.name),[['adj','Marks obtained','number'],['title','Out of (blank = 100)'],...(SBP(c)?[['key','Grade from college'],['notes','Grade point from college']]:[]),['credits','Credits','number']],{adj:c.score??'',title:c.outof??'',key:c.grade??'',notes:c.gp??'',credits:c.credits},v=>{
    if(has(v.adj)&&!(+v.adj>=0&&+v.adj<=(+v.title||100))){alert('Marks must be between 0 and the total.');return false}
    Object.assign(c,{score:v.adj,outof:v.title,grade:v.key,gp:v.notes,credits:+v.credits})})}
  if(a==='cp-prof')return profForm(db.courses.find(c=>c.id===id));
  if(a==='cp-pedit'||a==='cp-pdel'){const c=db.courses.find(c=>c.profs?.some(p=>p.id===id)),p=c.profs.find(p=>p.id===id);
    if(a==='cp-pedit')return profForm(c,p);
    if(confirm('Delete this professor?')){c.profs=c.profs.filter(x=>x!==p);save()}}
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
