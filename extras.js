'use strict';
/* Marks and Insights. Marks live on each course, so your JSON backup includes them. */
const KINDS=[['cla','CLA'],['exam','Final exam'],['project','Project']];
const GRADES=[['O',90],['A',80],['B',70],['C',60],['D',50],['E',40]];
const scheme=c=>c.scheme||{cla:25,exam:75,project:0};
const has=v=>v!==''&&v!=null;
const pc=v=>v==null?'–':Math.round(v)+'%';
function result(c){
  const w=scheme(c),part={};let got=0,full=true,fail=false;
  for(const [k] of KINDS){
    const all=(c.marks||[]).filter(m=>m.kind===k),done=all.filter(m=>has(m.score)),max=sum(done,m=>+m.max);
    part[k]=max?100*sum(done,m=>+m.score)/max:null;
    if(!+w[k])continue;
    if(!done.length||done.length<all.length)full=false;
    if(part[k]!=null){got+=part[k]*w[k]/100;if(part[k]<40)fail=true}
  }
  const total=full?Math.round(got):null;
  return {w,part,got,total,grade:full?(fail?'U':GRADES.find(g=>total>=g[1])?.[0]||'U'):'',fail};
}
/* What the final must score for each grade, given CLA and project marks so far */
function need(r){
  const {w,part}=r;
  if(!+w.exam||part.exam!=null)return '';
  if(KINDS.some(([k])=>k!=='exam'&&+w[k]&&part[k]==null))return 'Enter CLA marks to see what you need in the final.';
  if(r.fail)return 'CLA or project is below 40%, which gives a U until it is cleared.';
  const rows=GRADES.map(([g,t])=>[g,Math.max(40,Math.ceil((t-.5-r.got)*100/w.exam))]).filter(x=>x[1]<=100);
  return rows.length?'Needed in the final: '+rows.map(([g,n])=>`${g} ${n}%`).join(', '):'No passing grade is reachable with these marks.';
}
function courseMarks(c){
  const r=result(c),list=c.marks||[];
  const rows=KINDS.map(([k,label])=>{const a=list.filter(m=>m.kind===k);return a.length?`<h3>${label}: ${pc(r.part[k])}</h3>${a.map(m=>`<div class="mrow"><span>${esc(m.name)}</span><input type="number" step="any" min="0" max="${+m.max}" value="${esc(m.score)}" data-mk="${m.id}" data-f="${m.id}" aria-label="Score for ${esc(m.name)}"><small>of ${+m.max}</small>${btn('mk-drop','✕',m.id,'ib')}</div>`).join('')}`:''}).join('');
  const set=(k,label,v)=>`<label>${label}<input type="number" min="0" step="any" value="${v}" data-set="${k}" data-c="${c.id}" data-f="${c.id+k}"></label>`;
  const sum100=sum(KINDS,([k])=>+r.w[k]||0);
  return `<details class="card mk" data-c="${c.id}" ${flip.has('m'+c.id)?'open':''}><summary>${esc(c.name)}<small>${r.grade?`${r.total}/100, grade ${r.grade}`:list.length?`${Math.round(r.got)} of 100 earned so far`:'No marks yet'}</small></summary>
  <div class="ctl">${KINDS.map(([k,l])=>set(k,l+' weight',r.w[k])).join('')}${set('credits','Credits',c.credits||3)}</div>${sum100!==100?`<p class="bad">Weights add to ${sum100}, not 100.</p>`:''}
  ${add('mk-bulk','Add marks',c.id,'pri')}${rows}<p class="ok">${need(r)}</p></details>`;
}
function bulk(c){
  const d=document.getElementById('dlg');
  d.innerHTML=`<form><h3>Add marks: ${esc(c.name)}</h3><label>Component<select name="kind">${KINDS.map(([k,l])=>`<option value="${k}">${l}</option>`).join('')}</select></label>
  <fieldset><legend>One entry per ticked module</legend><label class="pick"><input type="checkbox" name="all">Select all</label>${c.modules.map(m=>`<label class="pick in"><input type="checkbox" name="mod" value="${m.id}">${esc(m.name)}</label>`).join('')}</fieldset>
  <label>Name (used when no module is ticked)<input name="title" placeholder="e.g. Final exam"></label><label>Maximum marks for each<input name="max" type="number" min="1" step="any" required></label>
  <div class="row end"><button type="button" data-a="close">Cancel</button><button class="pri">Add</button></div></form>`;
  const f=d.querySelector('form');
  f.onchange=e=>{if(e.target.name==='all')f.querySelectorAll('[name=mod]').forEach(x=>x.checked=e.target.checked)};
  f.onsubmit=e=>{e.preventDefault();
    const kind=f.elements.kind.value,label=KINDS.find(k=>k[0]===kind)[1],max=+f.elements.max.value,title=f.elements.title.value.trim();
    const mods=[...f.querySelectorAll('[name=mod]:checked')].map(x=>c.modules.find(m=>m.id===x.value));
    for(const m of mods.length?mods:[null])(c.marks||=[]).push({id:uid(),kind,mid:m?.id||'',name:m?`${label}: ${m.name}`:title||label,max,score:''});
    flip.add('m'+c.id);save();render();d.close()};
  d.showModal();
}
VIEWS.Marks=()=>{
  const s=scope(),x={...s,courses:s.courses.filter(c=>c.prog!=='IIM Sambalpur')},res=x.courses.map(c=>[c,result(c)]),graded=res.filter(a=>a[1].grade);
  const cr=sum(graded,([c])=>+c.credits||3);
  const weak=x.courses.flatMap(c=>(c.marks||[]).filter(m=>has(m.score)).map(m=>({c,m,p:100*m.score/m.max}))).sort((a,b)=>a.p-b.p).slice(0,5);
  return head('Marks')+termBar(x)+stats([['Weighted average',cr?(sum(graded,([c,r])=>r.total*(+c.credits||3))/cr).toFixed(1):'–'],['Courses graded',`${graded.length} of ${res.length}`],['Below 40% somewhere',res.filter(a=>a[1].fail).length]])
  +`<div class="stack" style="margin:0 0 16px">${card('Exam analysis',res.length?`<table><tr><th>Course</th><th>CLA</th><th>Final</th><th>Project</th><th>Result</th><th>Studied</th></tr>${res.map(([c,r])=>`<tr><td>${esc(c.name)}</td>${KINDS.map(([k])=>`<td class="${r.part[k]!=null&&r.part[k]<40?'bad':''}">${pc(r.part[k])}</td>`).join('')}<td>${r.grade?r.total+' ('+r.grade+')':'Pending'}</td><td>${hrs(spent('cid',c.id))}</td></tr>`).join('')}</table>`:'')}
  ${card('Weakest scores: revise these first',weak.map(({c,m,p})=>`<div class="row"><span>${esc(c.name)}, ${esc(m.name)}</span><small>${pc(p)}${m.mid?', '+hrs(spent('mid',m.mid))+' studied':''}</small></div>${bar(p,100)}`).join(''))}${x.courses.map(courseMarks).join('')}</div>`;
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
  if(a==='mk-bulk')return bulk(db.courses.find(c=>c.id===id));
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
