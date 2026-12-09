// Class sessions: turns a class schedule into timesheet entries. Used by the Timecard page and the Team login page.
import {doc,getDoc,writeBatch,arrayUnion,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
const pad=n=>String(n).padStart(2,'0'),ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
export const DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const t12=s=>{const [h,m]=s.split(':').map(Number);return((h%12)||12)+':'+pad(m)+' '+(h<12?'AM':'PM')};
const fd=s=>new Date(s+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
// One line describing a schedule, for lists
export function describe(s){const days=(s.days||[]).slice().sort().map(d=>DAYS[d]).join(', ');
  const parts=[s.title+':',days?'every '+days:'',t12(s.start)+' to '+t12(s.end)];
  if(days&&s.from&&s.to)parts.push('('+fd(s.from)+' to '+fd(s.to)+')');
  if((s.dates||[]).length)parts.push('plus '+s.dates.length+' one-time '+(s.dates.length===1?'date':'dates'));
  if((s.skip||[]).length)parts.push('skipping '+s.skip.length+(s.skip.length===1?' date':' dates'));
  return parts.filter(Boolean).join(' ')}
// Every session of a schedule that has already ended
export function sessions(s,now=new Date()){const out=[],skip=new Set(s.skip||[]),days=s.days||[],seen=new Set();
  const add=date=>{if(skip.has(date)||seen.has(date))return;seen.add(date);
    const st=new Date(date+'T'+s.start),en=new Date(date+'T'+s.end);if(en>st&&en<=now)out.push({key:s.id+'|'+date,date,start:s.start,end:s.end,title:s.title,task:s.task,minutes:Math.round((en-st)/60000)})};
  if(days.length&&s.from&&s.to)for(let d=new Date(s.from+'T12:00:00'),stop=new Date(s.to+'T12:00:00');d<=stop;d.setDate(d.getDate()+1))if(days.includes(d.getDay()))add(ymd(d));
  (s.dates||[]).forEach(add);return out}
// Adds the sessions this person does not have yet. Each session is only ever added once per person, so
// anything they later edit or delete stays that way. Returns how many were added.
export async function fillClasses(db,p,schedules,now=new Date()){
  const ref=doc(db,'classSync',p.uid),snap=await getDoc(ref),done=new Set(snap.exists()?(snap.data().done||[]):[]),todo=[];
  schedules.forEach(s=>sessions(s,now).forEach(x=>{if(!done.has(x.key))todo.push(x)}));
  for(let i=0;i<todo.length;i+=3){const part=todo.slice(i,i+3),b=writeBatch(db);
    part.forEach(x=>b.set(doc(db,'timeEntries','c_'+p.uid+'_'+x.key.replace(/[^a-zA-Z0-9]/g,'_')),
      {uid:p.uid,first:p.first,last:p.last,email:p.email,task:x.task,note:x.title,date:x.date,start:x.start,end:x.end,minutes:x.minutes,source:'class',created:serverTimestamp()}));
    b.set(ref,{done:arrayUnion(...part.map(x=>x.key)),updated:serverTimestamp()},{merge:true});await b.commit()}
  return todo.length}
