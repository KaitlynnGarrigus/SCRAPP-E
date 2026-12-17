// Class sessions: turns a class schedule into timesheet entries that each member approves. Used by the Timecard page and the Team login page.
import {doc,getDoc,writeBatch,arrayUnion,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
const pad=n=>String(n).padStart(2,'0'),ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
export const DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
export const CLASS_TASK='Class Time'; // every class entry uses this task label
// A class is either for everyone, or only for the member who added it
export const applies=(s,uid)=>s.audience!=='me'||s.owner===uid;
const t12=s=>{const [h,m]=s.split(':').map(Number);return((h%12)||12)+':'+pad(m)+' '+(h<12?'AM':'PM')};
const fd=s=>new Date(s+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
// One line describing a class, for lists
export function describe(s){const days=(s.days||[]).slice().sort().map(d=>DAYS[d]).join(', ');
  const parts=[s.title+':',days?'every '+days:'',t12(s.start)+' to '+t12(s.end)];
  if(days&&s.from&&s.to)parts.push('('+fd(s.from)+' to '+fd(s.to)+')');
  if((s.dates||[]).length)parts.push('plus '+s.dates.length+' one-time '+(s.dates.length===1?'date':'dates'));
  if((s.skip||[]).length)parts.push('skipping '+s.skip.length+(s.skip.length===1?' date':' dates'));
  return parts.filter(Boolean).join(' ')}
// Every session of a class that has already ended
export function sessions(s,now=new Date()){const out=[],skip=new Set(s.skip||[]),days=s.days||[],seen=new Set();
  const add=date=>{if(skip.has(date)||seen.has(date))return;seen.add(date);
    const st=new Date(date+'T'+s.start),en=new Date(date+'T'+s.end);if(en>st&&en<=now)out.push({key:s.id+'|'+date,date,start:s.start,end:s.end,title:s.title,minutes:Math.round((en-st)/60000)})};
  if(days.length&&s.from&&s.to)for(let d=new Date(s.from+'T12:00:00'),stop=new Date(s.to+'T12:00:00');d<=stop;d.setDate(d.getDate()+1))if(days.includes(d.getDay()))add(ymd(d));
  (s.dates||[]).forEach(add);return out}
// Sessions that ended and that this person has not approved or turned down yet
export async function pending(db,uid,schedules,now=new Date()){
  const snap=await getDoc(doc(db,'classSync',uid)),done=new Set(snap.exists()?(snap.data().done||[]):[]);
  return schedules.filter(s=>applies(s,uid)).flatMap(s=>sessions(s,now)).filter(x=>!done.has(x.key)).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start))}
// items: [{x: session, start, end, skip}]. Approved ones become entries (labeled Class Time); every item is remembered as decided,
// so it is never offered again and later edits or deletions stay as they are.
export async function decide(db,p,items){
  for(let i=0;i<items.length;i+=3){const part=items.slice(i,i+3),b=writeBatch(db);
    part.forEach(it=>{if(it.skip)return;const x=it.x,st=new Date(x.date+'T'+it.start),en=new Date(x.date+'T'+it.end),changed=it.start!==x.start||it.end!==x.end;
      const e={uid:p.uid,first:p.first,last:p.last,email:p.email,task:CLASS_TASK,note:x.title,date:x.date,start:it.start,end:it.end,minutes:Math.round((en-st)/60000),source:'class',created:serverTimestamp()};
      if(changed){e.edited=true;e.scheduled=x.start+'-'+x.end}
      b.set(doc(db,'timeEntries','c_'+p.uid+'_'+x.key.replace(/[^a-zA-Z0-9]/g,'_')),e)});
    b.set(doc(db,'classSync',p.uid),{done:arrayUnion(...part.map(it=>it.x.key)),updated:serverTimestamp()},{merge:true});await b.commit()}}
