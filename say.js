'use strict';
/* Multi-term filter, course tabs, planned tasks, study-entry steps, mark components. */
const key=c=>(c.prog||PROGS[0])+'|'+(c.term||'');
const termsOf=p=>allTerms().filter(t=>db.courses.some(c=>(c.prog||PROGS[0])===p&&(c.term||'')===t)).reverse();
const picks=()=>db.filter||PROGS.flatMap(p=>termsOf(p).slice(0,1).map(t=>p+'|'+t));
inProg=c=>picks().includes(key(c));
scope=()=>{const courses=db.courses.filter(inProg),ids=new Set(courses.map(c=>c.id));return {courses,logs:db.logs.filter(l=>ids.has(l.cid))}};
let filterOpen=false;
const filterBar=()=>{const on=picks();return `<details class="filter" ${filterOpen?'open':''}><summary>Showing: ${esc(on.map(k=>{const [p,t]=k.split('|');return p.replace('IIM ','')+' '+(t||'No term')}).join(', ')||'nothing')}</summary>${PROGS.map(p=>`<fieldset><legend>${p}</legend>${termsOf(p).map(t=>`<label class="pick"><input type="checkbox" data-filter="${esc(p+'|'+t)}" ${on.includes(p+'|'+t)?'checked':''}>${esc(t||'No term')}</label>`).join('')||'<small>No courses</small>'}</fieldset>`).join('')}${btn('sy-all','Select everything')} ${btn('sy-latest','Latest terms only')}</details>`};
termBar=progBar=filterBar;

/* Planned tasks. A dated class needs no manual date. */
const classDated=(kind,id)=>kind==='sub'?!!find(kind,id).item.ses?.date:kind==='res'&&!find(kind,id).item.plan&&db.courses.flatMap(subs).some(s=>s.ses?.date&&s.res.some(r=>r.id===id));
const plainTools=tools;
tools=(kind,id)=>(['mod','sub','res'].includes(kind)&&!classDated(kind,id)?btn('sy-plan',find(kind,id).item.plan?'Do on '+find(kind,id).item.plan.slice(5).split('-').reverse().join('/'):'Set date',kind+':'+id,'soft'):'')+plainTools(kind,id);
function tasks(){
  const out=[];
  for(const c of db.courses.filter(inProg))for(const m of c.modules){
    const push=(o,kind,done,name,s)=>{const cls=o.ses?.date,due=cls||o.plan;if(due&&due<=ago(0)&&(!cls||due>=ago(7))&&!done)out.push({o,kind,c,m,s,name,due,cls})};
    push(m,'mod',m.subs.length&&m.subs.every(s=>s.done),m.name);
    for(const s of m.subs){push(s,'sub',s.done,s.name,s);for(const r of s.res)push(r,'res',isDone(s,r),r.title,s)}
  }
  return out.sort((a,b)=>b.due.localeCompare(a.due));
}
const taskCard=()=>card('Tasks for today',tasks().map(t=>`<div class="row line sub"><span class="name"><input type="checkbox" data-a="sy-done" data-id="${t.kind}:${t.o.id}" aria-label="Mark done">${esc(t.name)}<small>${esc(t.c.name)}${t.cls?(t.due<ago(0)?', class was '+t.due.slice(5).split('-').reverse().join('/'):', class today'):t.due<ago(0)?', overdue':''}</small></span><span class="acts">${btn('sy-log','Log time',t.kind+':'+t.o.id,'soft')}</span></div>`).join('')||`<p class="quip">${freeLine()}</p>`);

VIEWS.Dashboard=()=>{
  const x=scope(),a=att(x.courses);
  const rows=PROGS.map(p=>{const cs=x.courses.filter(c=>c.prog===p);return cs.length?`<tr><td>${p}</td><td>${progress(cs.flatMap(subs))}%</td><td>${pc(wavg(cs,pctOf))}</td><td>${p===PROGS[1]?d2(cgpaOf()):'–'}</td></tr>`:''}).join('');
  return head('Dashboard',add('add-log','Record study time','','pri'))+filterBar()+hero(x)+`<div class="stack" style="margin:0 0 16px">${taskCard()}</div>`
  +stats([['Studied this week',hrs(weeks(1,x.logs)[0][1])],['Study left',hrs(sum(x.courses,courseEst)-sum(x.courses.flatMap(subs),doneMin))],['Completed',progress(x.courses.flatMap(subs))+'%'],...(a.total?[['Attendance',pc(a.pct)]]:[])])
  +`<div class="grid">${card('Weekly study hours',cols(weeks(8,x.logs)))}${card('Most time pending',mostPending(x.courses))}</div><div class="stack" style="margin:0">${card('By institute',rows&&`<table><tr><th>Institute</th><th>Completed</th><th>Average marks</th><th>CGPA</th></tr>${rows}</table>`)}${card('Recent study',logTable(newest(x.logs).slice(0,4)))}</div>`;
};
const insights=VIEWS.Insights;
VIEWS.Insights=()=>{const {courses,logs}=db,x=scope();db.courses=x.courses;db.logs=x.logs;try{return filterBar()+insights()}finally{db.courses=courses;db.logs=logs}};

/* Courses: institute, then term */
let cp=PROGS[0],ct=null;
const coursePage=VIEWS.Courses;
VIEWS.Courses=()=>{
  if(db.courses.some(c=>c.id===open))return coursePage();
  const terms=termsOf(cp),t=terms.includes(ct)?ct:terms[0];
  const tab=(a,v,label,on)=>btn(a,esc(label),esc(v),on?'pri':'');
  return head('Courses',add('add-course','Add course','','pri'))+`<div class="tabs">${PROGS.map(p=>tab('sy-inst',p,p,p===cp)).join('')}</div><div class="tabs">${terms.map(v=>tab('sy-term',v,v||'No term',v===t)).join('')}</div><div class="grid">${db.courses.filter(c=>c.prog===cp&&(c.term||'')===t).map(c=>`<section class="card course"><div class="row line"><h3>${esc(c.name)}</h3>${ring(progress(subs(c)))}</div><small>${progress(subs(c))}% complete, ${hrs(courseEst(c)-sum(subs(c),doneMin))} left</small>${bar(progress(subs(c)),100)}<p class="quip">${courseLine(c)}</p><div class="foot">${btn('view','Open',c.id,'soft')}${plainTools('course',c.id)}</div></section>`).join('')||card('No courses yet','<p>Add a course for this institute.</p>')}</div>`;
};

/* Study entry: institute, term, course. Defaults to the latest Bangalore term. */
NEWLOG.splice(1,0,['inst','Institute','select',v=>{const c=db.courses.find(c=>c.id===v.cid);if(!v.inst&&c){v.inst=c.prog;v.tm=c.term||''}return PROGS.filter(p=>termsOf(p).length).map(p=>[p,p])}],['tm','Term or semester','select',v=>termsOf(v.inst).map(t=>[t,t||'No term'])]);
NEWLOG[3]=['cid','Course','select',v=>db.courses.filter(c=>c.prog===v.inst&&(c.term||'')===v.tm).map(c=>[c.id,c.name])];
const plainAdd=addLogs;
addLogs=({inst,tm,...v})=>plainAdd(v);

const settings=VIEWS.Settings;
VIEWS.Settings=()=>settings()+`<div class="grid" style="margin-top:16px">${PROGS.map(p=>card(p+' mark components',comps().filter(k=>k.prog===p).map(k=>`<div class="row sub"><span>${esc(k.name)}</span><span>${btn('sy-ren','Rename',k.id,'soft')}${btn('sy-del','✕',k.id,'ib')}</span></div>`).join('')+add('sy-add','Component',p))).join('')}</div>`;

document.addEventListener('click',e=>{
  const t=e.target.closest('[data-a^="sy-"]');if(!t)return;
  const {a,id}=t.dataset,[kind,iid]=(id||'').split(':');
  if(a==='sy-all')db.filter=[...new Set(db.courses.map(key))];
  if(a==='sy-latest')delete db.filter;
  if(a==='sy-inst'){cp=id;ct=null}
  if(a==='sy-term')ct=id;
  if(a==='sy-plan'){const o=find(kind,iid).item;return form('Plan a date',[['day','Study on (leave blank to remove)','date']],{day:o.plan||ago(0)},v=>{o.plan=v.day})}
  if(a==='sy-done'){const o=find(kind,iid).item;if(kind==='mod')o.subs.forEach(s=>setSub(s,true));else if(kind==='sub')setSub(o,true);else setRes(db.courses.flatMap(subs).find(s=>s.res.includes(o)),o,true)}
  if(a==='sy-log'){const x=tasks().find(x=>x.o.id===iid),ss=x.s?[x.s]:x.m.subs;return edit('log',null,null,{cid:x.c.id,mid:x.m.id,picks:x.kind==='res'?[iid]:ss.flatMap(s=>units(s).filter(u=>u===s||!isDone(s,u))).map(u=>u.id)})}
  if(a==='sy-add'){const n=prompt('Component name');if(n?.trim())comps().push({id:uid(),name:n.trim(),prog:id})}
  if(a==='sy-ren'){const k=comps().find(k=>k.id===id),n=prompt('New name',k.name);if(n?.trim())k.name=n.trim()}
  if(a==='sy-del'){if(db.courses.some(c=>(c.marks||[]).some(m=>m.kind===id)))return alert('This component has marks. Delete those first.');if(confirm('Delete this component?'))db.comps=comps().filter(k=>k.id!==id)}
  save();render();
});
document.addEventListener('change',e=>{const k=e.target.dataset.filter;if(!k)return;db.filter=e.target.checked?[...picks(),k]:picks().filter(x=>x!==k);filterOpen=true;save();render()});
document.addEventListener('toggle',e=>{if(e.target.classList?.contains('filter'))filterOpen=e.target.open},true);
/* Moods: the same line all day, based on real numbers */
const oneOf=(a,n=0)=>a[(new Date().getDate()+n)%a.length];
const todayMin=()=>sum(scope().logs.filter(l=>l.date===ago(0)),l=>+l.min);
const freeLine=()=>todayMin()?oneOf([`Yaayy, ${hrs(todayMin())} in the bag and nothing due. Go watch something, bro 🍿`,`Plate cleared. You have official permission to be useless for a while 😌`,`Done and dusted. Call home, grab chai, flex a little ☕`])
  :oneOf([`Nothing due today. Go watch something, bro 🍿`,`A free day in the wild! Nap, stroll or snack. Choose wisely 😎`,`Zero tasks. Suspicious… but enjoy it. Or steal 20 minutes from future-you’s pile 👀`]);
const courseLine=c=>{const p=progress(subs(c));return p===100?'Finished. Take a bow 🏆':p>=60?'Downhill from here. Don’t brake now 🚴':p>=25?'Proper momentum. Future you is clapping 👏':p?'Engine’s started. One more sitting and it shows 🔑':oneOf(['Still shrink-wrapped. One video breaks the seal 📦','0% is just a very dramatic opening scene 🎬','It won’t bite. Give it 15 minutes 🐢'],c.name.length)};
const marksLine=c=>{const r=result(c),scored=kindsOf(c).filter(k=>r.part[k.id]!=null),w=sum(scored,k=>+r.w[k.id]||0),p=w?100*r.got/w:null;
  return p==null?'Blank canvas. Add a score and let’s see 🎨':p>=80?'Okay topper, save some marks for the others 😎':p>=65?'Solid. One sharp exam and this gets spicy 🌶️':p>=50?'In the game. Fix the weakest component first and watch it climb 🧗':'Rough scene, not the last one. Pick one topic tonight; comebacks start small 💪'};
const plainMarks=courseMarks;
courseMarks=c=>plainMarks(c).replace('</summary>',`<span class="quip">${marksLine(c)}</span></summary>`);
const studyLine=()=>{const t=todayMin(),last=newest(scope().logs)[0]?.date,next=tasks()[0];
  return t>=120?`${hrs(t)} today?! Hydrate, legend. The books need a break from you 🫡`:t?`${hrs(t)} down today. One more short round and you sleep like a winner 🌙`:next?`“${esc(next.name)}” is waiting. Give it 25 minutes, then reward yourself 🍫`:last&&last<ago(3)?'Your books filed a missing person report. Say hi for 15 minutes? 📚':'Fresh day. A tiny session now beats a heroic one at 2 am ⏰'};
const attLine=()=>{const p=att(scope().courses).pct;return p==null?'No classes counted yet. Clean slate 🧼':p>=90?'Front-bench energy. Professors know your face 🙌':p>=minAtt()?'Safe zone. Bunk math is allowed, just do it carefully 🧮':'Attendance needs some love. Show up to the next one; it adds up 🚶'};
for(const [name,line] of [['Dashboard',studyLine],['Study log',studyLine],['Insights',studyLine],['Analytics',studyLine],['Attendance',attLine]]){
  const view=VIEWS[name];VIEWS[name]=()=>view().replace(/<div class="head">.*?<\/div><\/div>/,m=>m+`<p class="quip banner">${line()}</p>`)}
render();
