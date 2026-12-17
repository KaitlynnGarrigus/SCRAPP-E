// The member timecard: profile, timer, manual entries, tasks, classes, and class approval. Runs inside the Team login page.
import {updatePassword} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {doc,getDoc,setDoc,addDoc,updateDoc,deleteDoc,collection,getDocs,query,where,orderBy,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {pending,decide,CLASS_TASK} from './class-fill.js';
import {mountClasses} from './class-form.js';
let started=false;
export async function initTimecard({db,auth,user}){
if(started)return;started=true;
const $=s=>document.querySelector(s);
const say=(id,t,ok)=>{const m=$(id);m.textContent=t||'';m.className='msg '+(ok?'ok':'err')};
const show=k=>['profile','app'].forEach(v=>$('#v-'+v).hidden=v!==k);
// ---- helpers
const pad=n=>String(n).padStart(2,'0'),ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),hm=d=>pad(d.getHours())+':'+pad(d.getMinutes());
const t12=s=>{const [h,m]=s.split(':').map(Number);return((h%12)||12)+':'+pad(m)+' '+(h<12?'AM':'PM')};
const fdate=s=>new Date(s+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'});
const dur=m=>Math.floor(m/60)+'h '+pad(m%60)+'m',hms=ms=>{const s=Math.max(0,Math.floor(ms/1000));return pad(Math.floor(s/3600))+':'+pad(Math.floor(s/60)%60)+':'+pad(s%60)};
const slug=n=>n.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
async function addEntry(start,end,task,note,source){
  await addDoc(collection(db,'timeEntries'),{uid:me.uid,first:me.first,last:me.last,email:me.email,task,note,date:ymd(start),start:hm(start),end:hm(end),minutes:Math.max(1,Math.round((end-start)/60000)),source,created:serverTimestamp()})}


// ---- what to show for this member
let me=null;
async function start(){
  const u=user,p=await getDoc(doc(db,'profiles',u.uid));
  if(!p.exists()){show('profile');return}
  me={uid:u.uid,email:u.email.toLowerCase(),first:p.data().first,last:p.data().last};
  $('#who').textContent='Signed in as '+me.first+' '+me.last;show('app');
  $('#md').value=ymd(new Date());await loadClasses();await Promise.all([loadTasks(),loadClock(),loadEntries()])}
$('#prof').onsubmit=async e=>{e.preventDefault();const u=user,b=e.submitter;b.disabled=true;say('#t_pmsg','Saving...',true);
  try{await setDoc(doc(db,'profiles',u.uid),{first:$('#fn').value.trim(),last:$('#ln').value.trim(),email:u.email.toLowerCase(),created:serverTimestamp()});await start()}
  catch(x){say('#t_pmsg','Could not save your name. Check your connection and try again.')}b.disabled=false};
$('#pwf').onsubmit=async e=>{e.preventDefault();
  if($('#np').value!==$('#np2').value){say('#wmsg','The two passwords do not match.');return}
  try{await updatePassword(auth.currentUser,$('#np').value);$('#pwf').reset();say('#wmsg','Password changed.',true)}
  catch(x){say('#wmsg',x.code==='auth/requires-recent-login'?'For security, sign out, sign back in, and then try again.':x.code==='auth/weak-password'?'Use a password with at least 6 characters.':'Could not change the password.')}};

// ---- class times (set by the project lead; added to everyone's timesheet automatically)
let queue=[];
let classUI=null;
async function loadClasses(){
  try{const s=await getDocs(collection(db,'classSchedule'));
    queue=(await pending(db,me.uid,s.docs.map(d=>({id:d.id,...d.data()})))).map(x=>({x,start:x.start,end:x.end}))}
  catch(e){queue=[]/* class times are optional; the rest of the page still works */}
  drawQueue();
  if(!classUI)classUI=mountClasses($('#cls-mount'),{db,uid:me.uid,name:me.first+' '+me.last,admin:false,onChange:loadClasses})}
function drawQueue(){const ul=$('#clsq-list');ul.innerHTML='';$('#clsq').hidden=!queue.length;$('#clsq-all').hidden=queue.length<2;
  const btn=(txt,cls,fn)=>{const b=document.createElement('button');b.type='button';b.className='btn '+cls;b.textContent=txt;b.style.cssText='font-size:.95rem;padding:.4rem 1.1rem';b.onclick=fn;return b};
  queue.forEach(it=>{const li=document.createElement('li'),h=document.createElement('b'),sm=document.createElement('small'),row=document.createElement('div');li.style.display='block';
    h.textContent=fdate(it.x.date)+':  '+it.x.title;sm.textContent='Scheduled '+t12(it.x.start)+' to '+t12(it.x.end);
    row.style.cssText='display:flex;gap:.7rem;flex-wrap:wrap;align-items:flex-end;margin-top:.7rem';
    const mk=(lab,k)=>{const w=document.createElement('label'),i=document.createElement('input');w.style.cssText='margin:0;font-size:.9rem';w.textContent=lab;i.type='time';i.value=it[k];i.required=true;i.style.cssText='width:auto;display:block;margin-top:.2rem';i.oninput=()=>it[k]=i.value;w.append(i);return w};
    row.append(mk('Start','start'),mk('End','end'),btn('Approve','',()=>approve([it])),btn("I wasn't there",'ghost',()=>approve([it],true)));li.append(h,sm,row);ul.append(li)})}
async function approve(items,skip){say('#clsq-msg','');
  if(!skip){const bad=items.find(it=>!it.start||!it.end||!(it.end>it.start));if(bad){say('#clsq-msg','The end time must be after the start time for '+fdate(bad.x.date)+'.');return}}
  try{await decide(db,me,items.map(it=>({x:it.x,start:it.start,end:it.end,skip})));queue=queue.filter(q=>!items.includes(q));drawQueue();
    say('#clsq-msg',skip?'Okay, nothing was added for '+(items.length===1?'that session.':'those sessions.'):'Added '+items.length+(items.length===1?' class session':' class sessions')+' to My time.',true);loadEntries()}
  catch(e){say('#clsq-msg','Could not save. Check your connection and try again.')}}
$('#clsq-all').onclick=()=>approve([...queue]);

// ---- tasks (shared by everyone)
let taskNames=[];
async function loadTasks(keep){
  const s=await getDocs(query(collection(db,'tasks'),orderBy('name'))),names=s.docs.map(d=>d.data().name).filter(n=>n.toLowerCase()!==CLASS_TASK.toLowerCase());taskNames=names;
  ['#ts','#mts'].forEach(id=>{const sel=$(id),cur=keep||sel.value;sel.innerHTML='';sel.append(new Option('Choose a task...',''));names.forEach(n=>sel.append(new Option(n,n)));sel.value=names.includes(cur)?cur:''})}
$('#addtask').onsubmit=async e=>{e.preventDefault();const n=$('#nt').value.trim().replace(/\s+/g,' ');say('#tmsg','');
  if(slug(n)==='class-time'){say('#tmsg','Class Time is added for you when you approve class sessions, so it cannot be picked by hand.');return}
  if(n.length<2||!slug(n)){say('#tmsg','Type a task name of at least 2 characters.');return}
  try{await setDoc(doc(db,'tasks',slug(n)),{name:n,uid:me.uid,created:serverTimestamp()})}catch(x){/* it may already exist */}
  await loadTasks();const found=[...$('#ts').options].find(o=>o.value&&slug(o.value)===slug(n));
  if(found){$('#ts').value=found.value;$('#mts').value=found.value;$('#nt').value='';say('#tmsg','Added and selected: '+found.value,true);saveClockFields()}else say('#tmsg','Could not add that task. Check your connection and try again.')};

// ---- start and stop
let clk=null;const cref=()=>doc(db,'clock',me.uid);
async function loadClock(){const s=await getDoc(cref());clk=s.exists()?s.data():null;if(clk){await loadTasks(clk.task);$('#ts').value=clk.task||'';$('#cn').value=clk.note||''}drawClock()}
const LONG=12*3600e3,DAY=24*3600e3;
const span=ms=>{const h=Math.floor(ms/3600e3),d=Math.floor(h/24);return d?d+(d===1?' day, ':' days, ')+(h%24)+' hours':h+' hours'};
function checkLong(){const long=!!clk&&Date.now()-clk.startMs>LONG;if(long&&$('#long').hidden){const ms=Date.now()-clk.startMs,n=new Date();
    if(ms<=DAY){$('#ld').value=ymd(n);$('#lt').value=hm(n)}else{$('#ld').value='';$('#lt').value=''}say('#t_lmsg','')}
  $('#long').hidden=!long;if(long)$('#longfor').textContent=span(Date.now()-clk.startMs)}
function drawClock(){$('#go').hidden=!!clk;$('#stop').hidden=!clk;$('#since').hidden=!clk;$('#timer').classList.toggle('on',!!clk);
  $('#timer').textContent=clk?hms(Date.now()-clk.startMs):'00:00:00';
  if(clk)$('#since').textContent='Started at '+t12(hm(new Date(clk.startMs)))+' on '+fdate(ymd(new Date(clk.startMs)));checkLong()}
setInterval(()=>{if(clk){$('#timer').textContent=hms(Date.now()-clk.startMs);checkLong()}},1000);
function saveClockFields(){if(clk){clk.task=$('#ts').value;clk.note=$('#cn').value.trim();setDoc(cref(),{task:clk.task,note:clk.note},{merge:true}).catch(()=>{})}}
$('#ts').onchange=$('#cn').onchange=saveClockFields;
$('#go').onclick=async()=>{say('#cmsg','');if(!$('#ts').value){say('#cmsg','Choose a task before you start the timer.');$('#ts').focus();return}const c={startMs:Date.now(),task:$('#ts').value,note:$('#cn').value.trim()};
  try{await setDoc(cref(),c);clk=c;drawClock()}catch(e){say('#cmsg','Could not start the timer. Check your connection and try again.')}};
async function finish(start,end){await addEntry(start,end,$('#ts').value,$('#cn').value.trim(),'timer');await deleteDoc(cref());clk=null;$('#cn').value='';drawClock();loadEntries()}
$('#stop').onclick=async()=>{say('#cmsg','');if(!$('#ts').value){say('#cmsg','Choose a task before you stop the timer. It is still running.');$('#ts').focus();return}const end=new Date(),start=new Date(clk.startMs),mins=Math.max(1,Math.round((end-start)/60000));
  if(end-start>LONG){checkLong();$('#long').scrollIntoView({behavior:'smooth',block:'center'});say('#cmsg','This timer has been running a long time. Tell us when you actually stopped.');return}
  try{await finish(start,end);say('#cmsg','Saved '+dur(mins)+': '+t12(hm(start))+' to '+t12(hm(end))+'.',true)}
  catch(e){say('#cmsg','Could not stop the timer. It is still running. Try again.')}};
$('#lsave').onclick=async()=>{if(!$('#ts').value){say('#t_lmsg','Choose a task in the Task box above first.');return}const start=new Date(clk.startMs),end=new Date($('#ld').value+'T'+$('#lt').value);
  if(!$('#ld').value||!$('#lt').value||isNaN(end)){say('#t_lmsg','Enter the date and time you actually stopped.');return}
  if(!(end>start)||end>new Date()||end-start>DAY){say('#t_lmsg','The stop time must be after the start, not in the future, and within 24 hours of the start.');return}
  try{await finish(start,end);say('#t_lmsg','');say('#cmsg','Saved '+dur(Math.round((end-start)/60000))+': '+t12(hm(start))+' to '+t12(hm(end))+'.',true)}
  catch(e){say('#t_lmsg','Could not save. Check your connection and try again.')}};
$('#ldisc').onclick=async()=>{if(!confirm('Throw away this timer without recording any time?'))return;
  try{await deleteDoc(cref());clk=null;drawClock();say('#cmsg','The timer was thrown away.',true)}catch(e){say('#t_lmsg','Could not throw it away. Try again.')}};

// ---- add time manually (by start and end times, or by how long)
$('#dm').onchange=()=>{const d=$('#dm').checked;$('#m-range').hidden=d;$('#m-dur').hidden=!d;if(d&&!$('#mfin').value)$('#mfin').value=hm(new Date())};
$('#manual').onsubmit=async e=>{e.preventDefault();if(!$('#mts').value){say('#mmsg','Choose a task.');return}const b=e.submitter,day=$('#md').value;let s,n;
  if($('#dm').checked){const mins=(+$('#mh').value||0)*60+(+$('#mm').value||0);
    if(!$('#mfin').value||mins<1||mins>1440){say('#mmsg','Enter the time you finished and how long you worked (up to 24 hours).');return}
    n=new Date(day+'T'+$('#mfin').value);s=new Date(n.getTime()-mins*60000)}
  else{if(!$('#mst').value||!$('#men').value){say('#mmsg','Enter both a start time and an end time.');return}
    s=new Date(day+'T'+$('#mst').value);n=new Date(day+'T'+$('#men').value);
    if(!(n>s)){say('#mmsg','The end time must be after the start time on the same date.');return}}
  b.disabled=true;try{await addEntry(s,n,$('#mts').value,$('#mn').value.trim(),'manual');$('#mn').value='';say('#mmsg','Added: '+t12(hm(s))+' to '+t12(hm(n))+'.',true);loadEntries()}
  catch(x){say('#mmsg','Could not add the entry. Check your connection and try again.')}b.disabled=false};

// ---- my entries
async function loadEntries(){
  const s=await getDocs(query(collection(db,'timeEntries'),where('uid','==',me.uid))),rows=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.date+b.start).localeCompare(a.date+a.start));
  const now=new Date(),mon=new Date(now);mon.setDate(now.getDate()-((now.getDay()+6)%7));const m0=ymd(mon),t0=ymd(now);
  $('#s-today').textContent=dur(rows.filter(r=>r.date===t0).reduce((a,r)=>a+r.minutes,0));$('#s-week').textContent=dur(rows.filter(r=>r.date>=m0).reduce((a,r)=>a+r.minutes,0));
  const ul=$('#ent');ul.innerHTML='';if(!rows.length)ul.innerHTML='<li>No time recorded yet.</li>';
  rows.slice(0,60).forEach(r=>{const li=document.createElement('li'),d=document.createElement('div'),b=document.createElement('b'),sm=document.createElement('small'),x=document.createElement('button');
    b.textContent=fdate(r.date)+':  '+t12(r.start)+' to '+t12(r.end)+'  ('+dur(r.minutes)+')'+(r.edited?'  (edited)':'');
    if(r.source==='class'){const g=document.createElement('span');g.textContent='Class';g.style.cssText='background:#DDF0D8;color:#1E6B2A;border-radius:99px;padding:0 .6rem;font-size:.8rem;margin-left:.5rem';b.append(g)}sm.textContent=[r.task,r.note].filter(Boolean).join(': ')||'No task or note';d.append(b,sm);
    x.className='btn del';x.type='button';x.textContent='Delete';x.onclick=async()=>{if(confirm('Delete this entry?')){await deleteDoc(doc(db,'timeEntries',r.id));loadEntries()}};
    const ed=document.createElement('button');ed.className='btn ghost';ed.type='button';ed.textContent='Edit';ed.style.padding='.2rem 1rem';ed.onclick=()=>openEdit(r);
    const acts=document.createElement('span');acts.style.cssText='display:flex;gap:.5rem;flex-wrap:wrap;justify-content:flex-end';acts.append(ed,x);li.append(d,acts);ul.append(li)})}

// ---- edit one of my entries
let editing=null;
function openEdit(r){editing=r;$('#ed').value=r.date;$('#es').value=r.start;$('#ee').value=r.end;$('#en').checked=r.end<=r.start;
  const sel=$('#et'),l=[...taskNames];if(r.task&&!l.includes(r.task))l.push(r.task);sel.innerHTML='';
  if(r.source==='class'){sel.append(new Option(CLASS_TASK,CLASS_TASK));sel.value=CLASS_TASK}else{sel.append(new Option('Choose a task...',''));l.forEach(n=>sel.append(new Option(n,n)));sel.value=r.task||''}
  $('#eno').value=r.note||'';say('#emsg','');$('#editdlg').showModal()}
$('#ecancel').onclick=()=>$('#editdlg').close();
$('#editf').onsubmit=async e=>{e.preventDefault();
  if(!$('#et').value){say('#emsg','Choose a task.');return}
  const s=new Date($('#ed').value+'T'+$('#es').value);let n=new Date($('#ed').value+'T'+$('#ee').value);if($('#en').checked)n=new Date(n.getTime()+DAY);
  if(!(n>s)){say('#emsg','The end time must be after the start time. If the work ended the next day, tick the box for that.');return}
  if(n-s>DAY){say('#emsg','An entry can be at most 24 hours.');return}
  try{await updateDoc(doc(db,'timeEntries',editing.id),{date:ymd(s),start:hm(s),end:hm(n),minutes:Math.max(1,Math.round((n-s)/60000)),task:$('#et').value,note:$('#eno').value.trim(),edited:true,editedAt:serverTimestamp()});
    $('#editdlg').close();loadEntries()}
  catch(x){say('#emsg','Could not save. Check your connection and try again.')}};

await start();
}
