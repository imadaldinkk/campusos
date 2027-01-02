'use strict';
/* Marks and Insights. Marks live on each course, so your JSON backup includes them. */
const GRADES=[['O',90],['A',80],['B',70],['C',60],['D',50],['E',40]];
const has=v=>v!==''&&v!=null;
const pc=v=>v==null?'–':Math.round(v)+'%';
const comps=()=>db.comps||=[['cla','CLA',0],['exam','Final exam',0],['project','Project',0],['mid','Midterm',1],['end','Endterm',1],['quizzes','Quiz',1],['case','Case study',1],['part','Class participation',1],['assign','Assignments / projects / presentations',1]].map(([id,name,p])=>({id,name,prog:PROGS[p]}));
const scheme=c=>c.scheme||(SBP(c)?{}:{cla:25,exam:75});
const kindsOf=c=>comps().filter(k=>k.prog===(c.prog||PROGS[0])||+scheme(c)[k.id]||(c.marks||[]).some(m=>m.kind===k.id));
function result(c){
  const w=scheme(c),part={};let got=0,used=0,full=true,fail=false;
  for(const {id:k} of kindsOf(c)){
    const all=(c.marks||[]).filter(m=>m.kind===k),done=all.filter(m=>has(m.score)),max=sum(done,m=>+m.max);
    part[k]=max?100*sum(done,m=>+m.score)/max:null;
    if(!+w[k])continue;
    used+=+w[k];
    if(!done.length||done.length<all.length)full=false;
    if(part[k]!=null){got+=part[k]*w[k]/100;if(!SBP(c)&&part[k]<40)fail=true}
  }
  full=full&&used>0;
  const total=full?Math.round(got):null;
  return {w,part,got,used,total,fail,grade:full&&!SBP(c)?(fail?'U':GRADES.find(g=>total>=g[1])?.[0]||'U'):''};
}
function need(c,r){
  const {w,part}=r;
  if(SBP(c)||!+w.exam||part.exam!=null||kindsOf(c).some(k=>k.id!=='exam'&&+w[k.id]&&part[k.id]==null))return '';
  if(r.fail)return 'A component is below 40%, which gives a U until it is cleared.';
  const rows=GRADES.map(([g,t])=>[g,Math.max(40,Math.ceil((t-.5-r.got)*100/w.exam))]).filter(x=>x[1]<=100);
  return rows.length?'Needed in the final: '+rows.map(([g,n])=>`${g} ${n}%`).join(', '):'No passing grade is reachable.';
}
function courseMarks(c){
  const r=result(c),list=c.marks||[];
  const set=(k,v)=>`<input type="number" min="0" step="any" value="${v}" data-set="${k}" data-c="${c.id}" data-f="${c.id+k}">`;
  const rows=kindsOf(c).map(k=>`<div class="comp"><div class="chead"><b>${esc(k.name)}</b><label class="wt">Weight ${set(k.id,r.w[k.id]||0)}%</label><small>${r.part[k.id]==null?'No score':pc(r.part[k.id])+' scored, '+(r.part[k.id]*(+r.w[k.id]||0)/100).toFixed(1)+' weighted'}</small>${add('mk-bulk','Add',c.id+':'+k.id)}</div>${list.filter(m=>m.kind===k.id).map(m=>`<div class="mrow"><span>${esc(m.name)}</span><input type="number" step="any" min="0" max="${+m.max}" value="${esc(m.score)}" data-mk="${m.id}" data-f="${m.id}" aria-label="Score for ${esc(m.name)}"><small>of ${+m.max}</small>${btn('mk-drop','✕',m.id,'ib')}</div>`).join('')}</div>`).join('');
  const t=sum(kindsOf(c),k=>+r.w[k.id]||0);
  return `<details class="card mk" data-c="${c.id}" ${flip.has('m'+c.id)?'open':''}><summary>${esc(c.name)}<small>${r.total!=null?`Weighted ${r.total}/100${r.grade?', grade '+r.grade:''}`:list.length?`${r.got.toFixed(1)} weighted marks so far`:'No marks yet'}</small></summary>
  ${t!==100?`<p class="bad">Weights add to ${t}%, not 100%.</p>`:''}${rows}<label class="wt">Credits ${set('credits',c.credits||3)}</label><p class="ok">${need(c,r)}</p></details>`;
}
function bulk(id){
  const [cid,kind]=id.split(':'),c=db.courses.find(c=>c.id===cid),label=comps().find(k=>k.id===kind).name,d=document.getElementById('dlg');
  d.innerHTML=`<form><h3>${esc(label)}: ${esc(c.name)}</h3><label>Name<input name="title" value="${esc(label)}" required></label><label>How many (numbered 1, 2, 3…)<input name="count" type="number" min="1" max="30" value="1" required></label><label>Maximum marks for each<input name="max" type="number" min="1" step="any" required></label><div class="row end"><button type="button" data-a="close">Cancel</button><button class="pri">Add</button></div></form>`;
  const f=d.querySelector('form');
  f.onsubmit=e=>{e.preventDefault();
    const n=+f.elements.count.value,title=f.elements.title.value.trim(),had=(c.marks||=[]).filter(m=>m.kind===kind).length;
    for(let i=1;i<=n;i++)c.marks.push({id:uid(),kind,name:n>1||had?`${title} ${had+i}`:title,max:+f.elements.max.value,score:''});
    flip.add('m'+c.id);save();render();d.close()};
  d.showModal();
}
VIEWS.Marks=()=>{
  const x=scope(),res=x.courses.map(c=>[c,result(c)]),graded=res.filter(a=>a[1].total!=null),cr=sum(graded,([c])=>+c.credits||3);
  return head('Marks')+termBar(x)+stats([['Weighted average',cr?(sum(graded,([c,r])=>r.total*(+c.credits||3))/cr).toFixed(1):'–'],['Courses complete',`${graded.length} of ${res.length}`]])
  +`<div class="stack" style="margin:0 0 16px">${x.courses.map(courseMarks).join('')}</div>`;
};

/* Insights: XmR control chart (limits = mean ± 2.66 × average moving range) */
let spcBy='day';
const addDays=(s,n)=>{const d=new Date(s+'T12:00');d.setDate(d.getDate()+n);return iso(d)};
const minsIn=(a,b)=>sum(db.logs.filter(l=>l.date>=a&&l.date<=b),l=>+l.min);
function series(){
  const first=db.logs.map(l=>l.date).sort()[0];if(!first)return [];
  const week=spcBy==='week',step=week?7:1,out=[];
  let d=week?addDays(first,-((new Date(first+'T12:00').getDay()+6)%7)):first;
  const stop=week?monday():ago(0);
  for(;d<stop;d=addDays(d,step))out.push([d.slice(8)+'/'+d.slice(5,7),minsIn(d,addDays(d,step-1))/60]);
  return out.slice(week?-20:-42);
}
function spc(){
  const s=series(),n=s.length;
  if(n<8)return `<p class="mute">A control chart needs at least 8 complete ${spcBy}s. You have ${n}.</p>`;
  const v=s.map(x=>x[1]),mean=sum(v,x=>x)/n,mr=sum(v.slice(1).map((x,i)=>Math.abs(x-v[i])),x=>x)/(n-1),u=mean+2.66*mr,l=Math.max(0,mean-2.66*mr);
  const top=Math.max(u,...v)*1.1||1,X=i=>36+i*590/(n-1),Y=y=>190-175*y/top;
  let run=0,side=0;const flag=v.map(y=>{const z=Math.sign(y-mean);run=z&&z===side?run+1:1;side=z;return y>u||y<l?'out':run>=8?(z>0?'up':'down'):''});
  const line=(y,t,dash)=>`<line x1="36" x2="626" y1="${Y(y)}" y2="${Y(y)}" stroke-dasharray="${dash}"/><text x="630" y="${Y(y)+4}">${t} ${y.toFixed(1)}</text>`;
  const count=k=>flag.filter(f=>f===k).length;
  const notes=[count('out')&&`${count('out')} point(s) outside the limits: check what was different then.`,count('up')&&'8 or more in a row above average: your routine has improved.',count('down')&&'8 or more in a row below average: your routine has slipped.'].filter(Boolean);
  return `<svg class="spc" viewBox="0 0 690 210" role="img" aria-label="Control chart of study hours">${line(u,'UCL','5 4')}${line(mean,'Avg','')}${line(l,'LCL','5 4')}<polyline style="stroke:var(--acc);stroke-width:2" points="${v.map((y,i)=>X(i)+','+Y(y)).join(' ')}"/>${s.map(([d,y],i)=>`<circle cx="${X(i)}" cy="${Y(y)}" r="4" style="fill:var(${flag[i]?'--bad':'--acc'});stroke:none"><title>${d}: ${y.toFixed(1)} h</title></circle>`).join('')}<text x="36" y="207">${s[0][0]}</text><text x="590" y="207">${s[n-1][0]}</text></svg><p>${notes.join(' ')||'Stable: the ups and downs are normal variation. To raise the average, change the routine, such as adding a fixed study slot.'}</p>`;
}
VIEWS.Insights=()=>{
  const start=monday(),today=(new Date().getDay()+6)%7,names=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const now=names.map((n,i)=>[n,minsIn(addDays(start,i),addDays(start,i))]);
  const done=sum(now,x=>x[1]),before=minsIn(addDays(start,-7),addDays(start,today-7)),goal=+db.goal||15;
  const past=names.map(n=>({n,t:0,c:0}));
  for(let i=1;i<=56;i++){const d=ago(i);if(!db.logs.some(l=>l.date<=d))break;const p=past[(new Date(d+'T12:00').getDay()+6)%7];p.t+=minsIn(d,d);p.c++}
  const days=sum(past,p=>p.c),studied=new Set(db.logs.filter(l=>l.date>=ago(days)&&l.date<ago(0)&&+l.min>0).map(l=>l.date)).size;
  const avg=past.map(p=>[p.n,p.c?Math.round(p.t/p.c):0]),low=[...avg].sort((a,b)=>a[1]-b[1])[0];
  const weekly=days?sum(past,p=>p.t)/days*7:0,left=sum(db.courses.flatMap(subs),s=>subEst(s)-doneMin(s));
  const tips=[`${hrs(Math.max(0,goal*60-done))} to go for this week’s ${goal} h target, about ${hrs(Math.max(0,goal*60-done)/(7-today))} a day including today.`,
    days>=14&&`${low[0]} is your lightest day (${low[1]} min on average). Put one fixed session there.`,
    weekly&&`At your recent pace, the ${hrs(left)} still pending takes about ${Math.ceil(left/weekly)} week(s).`].filter(Boolean);
  return head('Insights')+stats([['This week',hrs(done)],['Same days last week',hrs(before)],['Days studied, last 8 weeks',days?pc(100*studied/days):'–']])
  +`<div class="grid">${card('This week by day',cols(now))}${card('Average by weekday, last 8 weeks (all terms)',cols(avg))}</div><div class="stack" style="margin:0">
  ${card('Study hours control chart',`<p>${['day','week'].map(k=>btn('mk-by',k==='day'?'Daily':'Weekly',k,spcBy===k?'pri':'')).join(' ')}</p>${spc()}`)}
  ${card('What to improve',`<label style="max-width:180px">Weekly target (hours)<input type="number" min="1" value="${goal}" data-goal data-f="goal"></label>${tips.map(t=>`<p>${t}</p>`).join('')}`)}</div>`;
};
/* Keep Settings last in the menu */
const lastView=VIEWS.Settings;delete VIEWS.Settings;VIEWS.Settings=lastView;
ICONS.Marks='M6 3h12v18H6zM9 8h6M9 12h6M9 16h3';ICONS.Insights='M3 17l6-6 4 4 8-8M15 7h6v6';

document.addEventListener('click',e=>{
  const t=e.target.closest('[data-a^="mk-"]');if(!t)return;
  const {a,id}=t.dataset;
  if(a==='mk-bulk')return bulk(id);
  if(a==='mk-by')spcBy=id;
  if(a==='mk-drop'&&confirm('Delete this mark?')){for(const c of db.courses)if(c.marks)c.marks=c.marks.filter(m=>m.id!==id);save()}
  render();
});
document.addEventListener('toggle',e=>{const k=e.target.dataset?.c;if(k)e.target.open?flip.add('m'+k):flip.delete('m'+k)},true);
document.addEventListener('change',e=>{
  const t=e.target,d=t.dataset;
  if(d.mk){const m=db.courses.flatMap(c=>c.marks||[]).find(m=>m.id===d.mk);
    if(has(t.value)&&(+t.value<0||+t.value>m.max)){alert('Enter a score from 0 to '+m.max+'.');t.value=m.score;return}
    m.score=has(t.value)?+t.value:''}
  else if(d.set){const c=db.courses.find(c=>c.id===d.c);if(d.set==='credits')c.credits=+t.value;else c.scheme={...scheme(c),[d.set]:+t.value}}
  else if(d.goal!==undefined)db.goal=+t.value;
  else return;
  save();setTimeout(()=>{const f=document.activeElement?.dataset?.f;render();if(f)document.querySelector(`[data-f="${f}"]`)?.focus()});
});
