// The "Add a class" form and the list of classes. Shared by the Timecard page (members) and the Team login page (admin).
import {collection,addDoc,updateDoc,deleteDoc,doc,getDocs,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {describe,applies} from './class-fill.js';
const CSS=`.cf label{display:block;font-weight:700;margin:1.1rem 0 .3rem}.cf input[type=text],.cf input[type=date],.cf input[type=time]{width:100%;padding:.6rem .9rem;border:2px solid var(--line);border-radius:12px;background:#fff;font-weight:400;margin-top:.3rem;display:block}
.cf .cfrow{display:grid;grid-template-columns:1fr 1fr;gap:1rem}.cf .cfdays,.cf .cfaud{display:flex;gap:1rem;flex-wrap:wrap}.cf .cfdays label,.cf .cfaud label{display:inline-flex;gap:.35rem;align-items:center;font-weight:600;margin:.2rem 0 0}.cf .cfdays input,.cf .cfaud input{width:auto;margin:0;display:inline-block}
.cf .cfadd{display:flex;gap:.6rem}.cf .cfadd input{flex:1;margin-top:0}.cf .hint{color:var(--muted);font-size:.92rem;margin:.4rem 0 0}.cf .card{max-width:640px}
.cf .cfl{list-style:none;padding:0;margin:.6rem 0 0}.cf .cfl li{display:flex;justify-content:space-between;gap:1rem;align-items:flex-start;padding:.8rem 0;border-bottom:1px solid var(--line)}.cf .cfl small{display:block;line-height:1.4;color:var(--muted)}
.cf .chipx{padding:.1rem .8rem;font-size:.9rem;margin:.4rem .4rem 0 0}@media(max-width:600px){.cf .cfrow{grid-template-columns:1fr}}`;
export function mountClasses(root,o){
  if(!document.getElementById('cf-css')){const s=document.createElement('style');s.id='cf-css';s.textContent=CSS;document.head.append(s)}
  const rid=Math.random().toString(36).slice(2,7),days=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  root.innerHTML=`<div class="cf"><form class="card" data-f>
    <h2>Add a class</h2>
    <p class="hint" style="margin-top:0">Add each class you have to attend as part of the project, and you can add as many as you need. After each session ends you will be asked to approve it before it goes into your timesheet, and you can change the times if they were different. All class time is labeled "Class Time". Sessions that already ended are offered to you right away, so choose the start date carefully.</p>
    <p class="note" data-edit hidden>Editing: <b data-edt></b> <button class="btn ghost" data-cancel type="button">Cancel editing</button></p>
    <label>Class name<input type="text" data-n maxlength="80" placeholder="Senior Design II (Lecture)" required></label>
    <label style="margin-bottom:0">Who is this class for?</label>
    <div class="cfaud"><label><input type="radio" name="aud${rid}" value="all"> Everyone on the team</label><label><input type="radio" name="aud${rid}" value="me"> Only me</label></div>
    <div class="cfrow"><label>Starts at<input type="time" data-s required></label><label>Ends at<input type="time" data-e required></label></div>
    <label style="margin-bottom:0">Repeats every</label>
    <div class="cfdays">${days.map((d,i)=>`<label><input type="checkbox" data-d value="${i}"> ${d}</label>`).join('')}</div>
    <div class="cfrow"><label>Classes run from<input type="date" data-from></label><label>Classes run until<input type="date" data-to></label></div>
    <p class="hint">The repeating days apply between these two dates.</p>
    <label>One-time dates (optional)</label><div class="cfadd"><input type="date" data-xd aria-label="One-time date"><button class="btn ghost" type="button" data-xa>Add date</button></div><div data-xl></div>
    <label>Dates with no class, such as holidays (optional)</label><div class="cfadd"><input type="date" data-kd aria-label="Date with no class"><button class="btn ghost" type="button" data-ka>Add date</button></div><div data-kl></div>
    <p class="msg" data-msg role="alert"></p><button class="btn" data-save>Save class</button>
  </form>
  <div class="card"><h2>Classes</h2><ul class="cfl" data-l></ul></div></div>`;
  const q=s=>root.querySelector(s),qa=s=>[...root.querySelectorAll(s)];
  let extra=[],skip=[],editId=null;
  const aud=()=>q(`input[name="aud${rid}"]:checked`).value,setAud=v=>q(`input[name="aud${rid}"][value="${v}"]`).checked=true;
  const defAud=o.admin?'all':'me';setAud(defAud);
  const msg=(t,ok)=>{const m=q('[data-msg]');m.textContent=t||'';m.className='msg '+(ok?'ok':'err')};
  function chips(box,arr){const b=q(box);b.innerHTML='';[...arr].sort().forEach(d=>{const x=document.createElement('button');x.type='button';x.className='btn ghost chipx';
    x.textContent=new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})+'  \u2715';x.setAttribute('aria-label','Remove '+d);x.onclick=()=>{arr.splice(arr.indexOf(d),1);chips(box,arr)};b.append(x)})}
  q('[data-xa]').onclick=()=>{const v=q('[data-xd]').value;if(v&&!extra.includes(v)){extra.push(v);chips('[data-xl]',extra)}q('[data-xd]').value=''};
  q('[data-ka]').onclick=()=>{const v=q('[data-kd]').value;if(v&&!skip.includes(v)){skip.push(v);chips('[data-kl]',skip)}q('[data-kd]').value=''};
  function reset(){editId=null;q('[data-f]').reset();setAud(defAud);extra=[];skip=[];chips('[data-xl]',extra);chips('[data-kl]',skip);q('[data-edit]').hidden=true;q('[data-save]').textContent='Save class'}
  q('[data-cancel]').onclick=()=>{reset();msg('')};
  function edit(id,s){editId=id;q('[data-n]').value=s.title;setAud(s.audience==='me'?'me':'all');q('[data-s]').value=s.start;q('[data-e]').value=s.end;q('[data-from]').value=s.from||'';q('[data-to]').value=s.to||'';
    qa('[data-d]').forEach(x=>x.checked=(s.days||[]).includes(+x.value));extra=[...(s.dates||[])];skip=[...(s.skip||[])];chips('[data-xl]',extra);chips('[data-kl]',skip);
    q('[data-edt]').textContent=s.title;q('[data-edit]').hidden=false;q('[data-save]').textContent='Save changes';msg('');q('[data-f]').scrollIntoView({behavior:'smooth',block:'start'})}
  // Say plainly why a save was refused
  const explain=err=>err&&err.code==='permission-denied'
    ?'The database refused this save, so this account is not allowed to add classes yet. Publish the latest Firestore rules (the classSchedule section), and make sure your email is on the team roster.'
    :err&&(err.code==='unavailable'||err.code==='deadline-exceeded')?'Could not reach the database. Check your connection and try again.'
    :'Could not save ('+((err&&(err.code||err.message))||'unknown error')+').';
  q('[data-f]').onsubmit=async e=>{e.preventDefault();const d=qa('[data-d]').filter(x=>x.checked).map(x=>+x.value),f=q('[data-from]').value,t=q('[data-to]').value;
    if(!(q('[data-e]').value>q('[data-s]').value))return msg('The class must end after it starts.');
    if(!d.length&&!extra.length)return msg('Choose the days the class repeats, or add at least one one-time date.');
    if(d.length&&(!f||!t||f>t))return msg('Enter the dates the classes run from and until (the end must not be before the start).');
    const data={title:q('[data-n]').value.trim(),task:'Class Time',audience:aud(),start:q('[data-s]').value,end:q('[data-e]').value,days:d,from:d.length?f:'',to:d.length?t:'',dates:extra,skip};
    try{if(editId)await updateDoc(doc(o.db,'classSchedule',editId),data);else await addDoc(collection(o.db,'classSchedule'),{...data,owner:o.uid,ownerName:o.name,created:serverTimestamp()})}
    catch(err){return msg(explain(err))}
    reset();msg('Saved. You will be asked to approve any sessions that already ended.',true);await load();try{o.onChange&&await o.onChange()}catch(e){}};
  async function load(){const ul=q('[data-l]');ul.innerHTML='';
    try{const s=await getDocs(collection(o.db,'classSchedule')),rows=s.docs.map(d=>({id:d.id,...d.data()})).filter(x=>o.admin||applies(x,o.uid)).sort((a,b)=>a.title.localeCompare(b.title));
      if(!rows.length)ul.innerHTML='<li>No classes yet.</li>';
      rows.forEach(x=>{const li=document.createElement('li'),t=document.createElement('div');t.innerHTML='<b></b><small></small><small></small>';
        t.children[0].textContent=x.title;t.children[1].textContent=describe(x).replace(x.title+': ','');
        t.children[2].textContent=x.audience==='me'?'Only '+(x.owner===o.uid?'me':(x.ownerName||'one member')):'Everyone on the team';li.append(t);
        if(o.admin||x.owner===o.uid){const a=document.createElement('span');a.style.cssText='display:flex;gap:.5rem;flex-wrap:wrap';
          const ed=document.createElement('button');ed.className='btn ghost';ed.type='button';ed.textContent='Edit';ed.onclick=()=>edit(x.id,x);
          const del=document.createElement('button');del.className='btn del';del.type='button';del.textContent='Delete';
          del.onclick=async()=>{if(confirm('Delete the class "'+x.title+'"? Entries already added to timesheets stay.')){try{await deleteDoc(doc(o.db,'classSchedule',x.id));await load();o.onChange&&o.onChange()}catch(e){alert(e&&e.code==='permission-denied'?'The database refused this. You can only delete classes you added, and the Firestore rules must be up to date.':'Could not delete it.')}}};
          a.append(ed,del);li.append(a)}
        ul.append(li)})}
    catch(e){ul.innerHTML='<li>Could not load the classes.</li>'}}
  load();return{reload:load}}
