import './style.css';
import {openStore,saveFile,signIn,signOutNow,needsSignIn,isShared,who} from './store.js';

const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today=()=>iso(new Date());
const parse=s=>{const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c||1)};
const add=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return iso(d)};
const isDate=s=>/^\d{4}-\d\d-\d\d$/.test(s||'');
const show=s=>isDate(s)?parse(s).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'';
const money=n=>n==null||n===''?'':'₹'+Number(n).toLocaleString('en-IN');
const count=(n,w,p)=>n+' '+(n===1?w:p||w+'s');
const TABS=[['home','Home'],['tasks','Duties'],['staff','Staff'],['items','Items'],['incubatees','Incubatees'],['attendance','Attendance']];
const ONE={incubatees:'incubatee',reviews:'review',staff:'staff member',tasks:'responsibility',items:'item'};
const MARKS=['Present','On duty','Leave','Absent'];
// key, label, type, options/required
const F={
items:[['name','Item','text',{req:1,w:1}],['person','Taken by','ref',{c:'people',req:1}],['kind','Category','select',{o:['Laptop or computer','Equipment','Stationery','Furniture','Books or files','Other']}],['qty','Quantity','number',{req:1,min:1,d:1}],['taken','Taken on','date',{req:1,now:1}],['use','To be returned?','select',{req:1,o:['Yes, to be returned','No, used up'],d:'Yes, to be returned'}],['due','Return by','date'],['code','Asset or serial number','text'],['returned','Returned on','date'],['remarks','Condition or remarks','area']],
incubatees:[['name','Startup name','text',{req:1}],['founder','Founder','text'],['status','Status','select',{o:['Active','On hold','Graduated','Exited'],d:'Active'}],['joined','Joined on','date'],['mentor','Mentor','text'],['stage','Stage','select',{o:['Idea','Prototype','MVP','Early revenue','Scaling']}],['sector','Sector','text'],['founderType','Founder type','select',{o:['Student','Alumni','Faculty','External']}],['department','Department','text'],['registration','Registration details','text'],['phone','Phone','tel'],['email','Email','email'],['agreementEnds','Agreement ends on','date'],['funding','Funding received (₹)','number'],['jobs','Jobs created','number'],['remarks','Remarks','area']],
reviews:[['incubatee','Startup','ref',{c:'incubatees',req:1}],['date','Review date','date',{req:1,now:1}],['progress','Progress (0 to 100%)','number',{req:1,max:100}],['revenue','Revenue this month (₹)','number'],['reviewedBy','Reviewed by','text'],['milestone','Milestone achieved','area'],['issues','Issues or support needed','area'],['action','Action agreed','area'],['actionOwner','Action owner','text'],['actionDue','Action due on','date'],['actionStatus','Action status','select',{o:['Open','Completed'],d:'Open'}]],
staff:[['name','Name','text',{req:1}],['role','Role','text'],['phone','Phone','tel'],['email','Email','email']],
tasks:[['title','Responsibility','text',{req:1,w:1}],['staff','Person responsible','ref',{c:'people',req:1}],['due','Due on','date'],['status','Status','select',{o:['Not started','In progress','Blocked','Completed'],d:'Not started'}],['priority','Priority','select',{o:['High','Medium','Low'],d:'Medium'}],['assigned','Assigned on','date',{now:1}],['completed','Completed on','date'],['remarks','Remarks','area']]};
const data={incubatees:[],reviews:[],staff:[],tasks:[],items:[],attendance:[],settings:[]},ready={};
const S={tab:'home',month:today().slice(0,7),q:'',filter:'',detail:null,day:today(),group:'staff',who:''};
let db=null,downloads=null,canWrite=true,problem='',late=false,tt;

const by=(c,id)=>data[c].find(x=>x.id===id);
const byRank=(a,b)=>(Number(a.order)||999)-(Number(b.order)||999)||a.name.localeCompare(b.name);
const pool=c=>c==='people'?[...data.staff.map(p=>({...p,g:'Staff'})),...data.incubatees.map(p=>({...p,g:'Incubatee'}))]:data[c];
const nameOf=(c,id)=>id?(pool(c).find(x=>x.id===id)?.name||'Removed'):'';
const every=()=>Number(by('settings','main')?.reviewDays)||30;
const inMonth=d=>(d||'').startsWith(S.month);
const over=t=>t.status!=='Completed'&&isDate(t.due)&&t.due<today();
const openAct=r=>r.action&&r.actionStatus!=='Completed';
const actOver=r=>openAct(r)&&isDate(r.actionDue)&&r.actionDue<today();
function track(i){
  const rs=data.reviews.filter(r=>r.incubatee===i.id&&isDate(r.date)).sort((a,b)=>b.date.localeCompare(a.date));
  const last=rs[0],base=last?.date||(isDate(i.joined)?i.joined:''),next=base&&i.status==='Active'?add(base,every()):'';
  const alert=i.status!=='Active'?'':!next?'No review yet':next<today()?'Overdue':next<=add(today(),7)?'Due soon':'On track';
  return{rs,last,next,alert,progress:last?.progress??null};
}
const tag=a=>a?`<span class="tag ${a==='Overdue'||a==='Blocked'?'late':a==='Due soon'||a==='No review yet'||a==='High'?'soon':''}">${esc(a)}</span>`:'';
const hours=a=>{if(!a?.in||!a?.out)return null;const m=t=>{const[h,n]=t.split(':');return h*60+ +n};return(m(a.out)-m(a.in))/60};
function sums(id){
  const a=data.attendance.filter(x=>x.person===id&&inMonth(x.date)),n=k=>a.filter(x=>x.status===k).length;
  return{p:n('Present'),d:n('On duty'),l:n('Leave'),a:n('Absent'),h:a.reduce((t,x)=>t+Math.max(0,hours(x)||0),0)};
}
const btn=(act,label,cls='',extra='')=>canWrite?`<button type="button" data-act="${act}" class="${cls}" ${extra}>${label}</button>`:'';
const addBtn=(c,cls='go')=>btn('add','Add '+ONE[c],cls,`data-c="${c}"`);
const editBtn=(c,id)=>btn('edit','Edit','sm',`data-c="${c}" data-id="${esc(id)}"`);
const ICON={items:'<path d="M5 5h14v10H5zM2 19h20M9 19l.500-1.500h5L15 19"/>',home:'<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',tasks:'<path d="M4 6l1.5 1.5L8 5M4 13l1.5 1.5L8 12M4 20l1.5 1.5L8 19M12 6h8M12 13h8M12 20h8"/>',staff:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.500 2 6.500 6M16 4.800a3.500 3.500 0 010 6.400M18 14.500c2.200.8 3.500 2.700 3.500 5.500"/>',incubatees:'<path d="M12 21V11M12 13C12 8 8 6 4 6c0 5 3 7 8 7zM12 11c0-4 3-7 8-7 0 5-3 7-8 7z"/>',attendance:'<path d="M4 6h16v15H4zM4 10h16M8 3v5M16 3v5M9 15l2 2 4-4"/>',add:'<path d="M12 5v14M5 12h14"/>',back:'<path d="M15 5l-7 7 7 7"/>',next:'<path d="M9 5l7 7-7 7"/>',save:'<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',check:'<path d="M5 12.500l4.500 4.500L19 7"/>'};
const icon=n=>`<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
const round=(act,ic,label,extra='')=>`<button type="button" class="round" data-act="${act}" aria-label="${label}" ${extra}>${icon(ic)}</button>`;
const month=()=>`<div class="row month">${round('month','back','Previous month','data-n="-1"')}<b>${parse(S.month+'-01').toLocaleDateString('en-IN',{month:'long',year:'numeric'})}</b>${round('month','next','Next month','data-n="1"')}</div>`;
const tap=(act,c,id,html)=>canWrite||act==='open'?`<button type="button" class="tap" data-act="${act}" data-c="${c}" data-id="${esc(id)}">${html}</button>`:`<div>${html}</div>`;
const tick=(c,x,on)=>canWrite?`<button type="button" class="tick ${on?'on':''}" data-act="${on?'undone':'done'}" data-c="${c}" data-id="${esc(x.id)}" aria-label="${c==='items'?on?'Not returned':'Mark returned':on?'Reopen':'Mark completed'}: ${esc(x.title||x.action||x.name)}"><i>${icon('check')}</i></button>`:`<span class="tick ${on?'on':''}"><i>${icon('check')}</i></span>`;
const seg=(act,now,opts,cls='',extra='')=>`<div class="seg ${cls}" role="group">${opts.map(o=>`<button type="button" data-act="${act}" data-n="${o[0]}" aria-pressed="${now===o[0]}" ${extra}>${o[1]}</button>`).join('')}</div>`;
const pct=v=>Math.min(100,Math.max(0,Number(v)||0));
const usedUp=x=>x.use==='No, used up',back=x=>isDate(x.returned);
const itemState=x=>usedUp(x)?'Used up':back(x)?'Returned':isDate(x.due)&&x.due<today()?'Overdue':'In use';
const inHand=x=>!usedUp(x)&&!back(x);
const itemName=x=>(Number(x.qty)>1?Number(x.qty)+' × ':'')+x.name;
const itemRow=x=>{const st=itemState(x);return`<div class="item ${st==='Returned'?'done':''}">${usedUp(x)?'':tick('items',x,back(x))}${tap('edit','items',x.id,`<b>${esc(itemName(x))}</b><small>${esc([nameOf('people',x.person)||'No person',x.kind,x.code].filter(Boolean).join(' · '))}</small><small>${esc(['Taken '+show(x.taken),back(x)?'returned '+show(x.returned):inHand(x)&&isDate(x.due)?'return by '+show(x.due):''].filter(Boolean).join(' · '))}</small>`)}${tag(st)}</div>`};
const isDone=t=>t.status==='Completed';
const duty=(x,named)=>`<div class="item ${isDone(x)?'done':''}">${tick('tasks',x,isDone(x))}${tap('edit','tasks',x.id,`<b>${esc(x.title)}</b><small>${named?esc(nameOf('people',x.staff)||'No person')+' · ':''}${isDone(x)?'Completed '+show(x.completed):[esc(x.status),isDate(x.due)?'due '+show(x.due):'no due date'].join(' · ')}</small>`)}${over(x)?tag('Overdue'):!isDone(x)&&x.priority==='High'?tag('High'):''}</div>`;
const progress=x=>`<div class="item ${x.alert==='Overdue'?'late':''}">${tap('open','incubatees',x.i.id,`<span class="row sp"><b>${esc(x.i.name)}</b><small>${x.progress==null?'Not reviewed':esc(x.progress)+'%'}</small></span><span class="bar" style="display:block"><i style="width:${pct(x.progress)}%"></i></span>`)}</div>`;

function home(){
  const act=data.incubatees.filter(i=>i.status==='Active').map(i=>({i,...track(i)}));
  const late=act.filter(x=>x.alert==='Overdue'),tasks=data.tasks.filter(over),acts=data.reviews.filter(actOver);
  const soon=[...act.filter(x=>x.alert==='Due soon'||x.alert==='No review yet').map(x=>[x.i.name,x.next?'Review due '+show(x.next):'No joined date or review recorded']),
    ...data.tasks.filter(t=>!isDone(t)&&isDate(t.due)&&t.due>=today()&&t.due<=add(today(),7)).map(t=>[t.title,(nameOf('people',t.staff)||'No person')+', due '+show(t.due)]),
    ...data.incubatees.filter(i=>i.status==='Active'&&isDate(i.agreementEnds)&&i.agreementEnds<=add(today(),30)).map(i=>[i.name,'Agreement '+(i.agreementEnds<today()?'ended ':'ends ')+show(i.agreementEnds)])];
  const all=data.tasks,done=all.filter(isDone).length,p=all.length?done/all.length:0,C=2*Math.PI*44;
  const marked=data.staff.filter(s=>data.attendance.some(a=>a.person===s.id&&a.date===today()&&a.status)).length;
  return`<section class="hero"><svg viewBox="0 0 108 108" role="img" aria-label="${Math.round(p*100)} percent completed"><circle cx="54" cy="54" r="44" fill="none" stroke="#3a352f" stroke-width="11"/>${p?`<circle cx="54" cy="54" r="44" fill="none" stroke="#ff7f63" stroke-width="11" stroke-linecap="round" stroke-dasharray="${C*p} ${C}" transform="rotate(-90 54 54)"/>`:''}<text x="54" y="62" text-anchor="middle" fill="#fff" font-size="23" font-weight="700">${Math.round(p*100)}%</text></svg><div><h2>${all.length?`${done} of ${count(all.length,'responsibility','responsibilities')} completed`:'No responsibilities entered yet'}</h2><p>${all.length?tasks.length?count(tasks.length,'is','are')+' overdue':'Nothing is overdue':'Press + to give the first one.'}</p></div></section>
  <div class="figs"><div><strong>${all.length}</strong><span>Given</span></div><div><strong>${done}</strong><span>Completed</span></div><div><strong>${all.length-done}</strong><span>Pending</span></div><div class="${tasks.length?'hot':''}"><strong>${tasks.length}</strong><span>Overdue</span></div></div>
  ${board()}
  ${late.length||acts.length?`<div class="sec"><h2>Incubatee reviews overdue</h2></div><section class="card">${late.map(x=>`<div class="item"><div><b>${esc(x.i.name)}</b><small>Review was due ${show(x.next)}</small></div>${btn('add','Review','sm',`data-c="reviews" data-ref="${esc(x.i.id)}"`)}</div>`).join('')}${acts.map(r=>`<div class="item">${tick('reviews',r,false)}${tap('edit','reviews',r.id,`<b>${esc(r.action)}</b><small>${esc([nameOf('incubatees',r.incubatee),r.actionOwner,'due '+show(r.actionDue)].filter(Boolean).join(' · '))}</small>`)}</div>`).join('')}</section>`:''}
  ${soon.length?`<div class="sec"><h2>Coming up</h2></div><section class="card">${soon.map(x=>`<div class="item"><div><b>${esc(x[0])}</b><small>${esc(x[1])}</small></div></div>`).join('')}</section>`:''}
  ${act.length?`<div class="sec"><h2>Incubatee progress</h2></div><section class="card">${act.sort((a,b)=>(b.progress??-1)-(a.progress??-1)).map(progress).join('')}</section>`:''}
  ${data.incubatees.length?`<div class="figs"><div><strong>${act.length}</strong><span>Active incubatees</span></div><div><strong>${data.reviews.filter(r=>(r.date||'').startsWith(today().slice(0,7))).length}</strong><span>Reviews this month</span></div><div><strong>${data.incubatees.reduce((t,i)=>t+(Number(i.jobs)||0),0)}</strong><span>Jobs created</span></div><div><strong style="font-size:17px;line-height:30px">${money(data.incubatees.reduce((t,i)=>t+(Number(i.funding)||0),0))}</strong><span>Funding received</span></div></div>`:''}
  ${data.staff.length?`<div class="sec"><h2>Attendance today</h2></div><section class="card"><div class="item"><div><b>${marked} of ${data.staff.length} staff marked</b><small>${show(today())}</small></div>${btn('goto',marked===data.staff.length?'View':'Mark','sm','data-n="attendance"')}</div></section>`:''}
  <div class="sec"><h2>Backup</h2>${who()?'<button type="button" class="sm" data-act="signout">Sign out</button>':''}</div><section class="card"><p class="soft">${isShared()?`Signed in as ${esc(who())}. Records are shared with everyone you have allowed.`:'Records are saved only in this browser. Connect Firebase to share them, and download a backup often.'}</p><div class="row" style="margin-top:12px"><button type="button" class="sm" data-act="backup">Download backup</button><button type="button" class="sm" data-act="restore">Restore backup</button></div></section>`;
}
const peopleNow=()=>[...pool('people').filter(p=>p.g==='Staff'||p.status==='Active'||data.tasks.some(t=>t.staff===p.id))].sort((a,b)=>b.g.localeCompare(a.g)||byRank(a,b));
const order=(a,b)=>(a.due||'9').localeCompare(b.due||'9');
const okPhoto=v=>typeof v==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(v);
const inner=p=>okPhoto(p.photo)?`<img src="${p.photo}" alt="">`:esc((p.name||'?').split(/\s+/).filter(w=>w.length>1&&!/\.$/.test(w)).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'?');
const face=(p,small)=>small||!canWrite?`<span class="face ${small?'s':''}" aria-hidden="true">${inner(p)}</span>`:`<button type="button" class="face" data-act="photo" data-id="${esc(p.id)}" title="${okPhoto(p.photo)?'Change':'Add'} photo" aria-label="${okPhoto(p.photo)?'Change':'Add'} photo of ${esc(p.name)}">${inner(p)}</button>`;
function pick(cb){
  const f=$('#file');f.value='';
  f.onchange=()=>{const x=f.files[0];if(!x)return;const rd=new FileReader(),bad=()=>toast('This picture could not be read. Use a JPG or PNG photo.');
    rd.onerror=bad;rd.onload=()=>{const im=new Image();im.onerror=bad;im.onload=()=>{
      const n=Math.min(im.naturalWidth,im.naturalHeight),c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');
      g.fillStyle='#fff';g.fillRect(0,0,256,256);g.drawImage(im,(im.naturalWidth-n)/2,(im.naturalHeight-n)*.2,n,n,0,0,256,256);
      const u=c.toDataURL('image/jpeg',.85);okPhoto(u)?cb(u):bad()};im.src=rd.result};rd.readAsDataURL(x)};
  f.click();
}
function duties(id){
  const t=data.tasks.filter(x=>x.staff===id),wait=t.filter(x=>!isDone(x)).sort(order),done=t.filter(isDone).sort((a,b)=>(b.completed||'').localeCompare(a.completed||''));
  return{t,wait,done,html:`${wait.length?`<h3>Pending (${wait.length})</h3>`+wait.map(x=>duty(x)).join(''):''}${done.length?`<h3>Completed (${done.length})</h3>`+done.slice(0,5).map(x=>duty(x)).join('')+(done.length>5?`<small>${done.length-5} more under Duties.</small>`:''):''}`};
}
function board(){
  const ps=peopleNow().filter(p=>!S.who||p.g===S.who);
  const lost=data.tasks.filter(t=>!pool('people').some(p=>p.id===t.staff));
  return`<div class="sec"><h2>Who is responsible for what</h2></div>${seg('who',S.who,[['','Everyone'],['Staff','Staff'],['Incubatee','Incubatees']])}
  <div class="grid">${ps.map(p=>{const d=duties(p.id);return`<section class="card"><div class="who">${p.g==='Staff'?face(p):''}<div><h2>${esc(p.name)}</h2><small>${esc(p.g==='Staff'?p.role||'Staff':'Incubatee'+(p.founder?', '+p.founder:''))}</small></div>${d.t.length?`<b>${d.done.length}/${d.t.length}</b>`:''}${canWrite?round('add','add','Add responsibility for '+esc(p.name),`data-c="tasks" data-ref="${esc(p.id)}"`):''}</div>
  ${d.t.length?`<div class="bar"><i style="width:${d.done.length/d.t.length*100}%"></i></div>${d.html}`:'<p style="margin-top:12px"><span class="tag soon">No responsibility entered</span></p>'}${(l=>l.length?`<h3>Office items in use (${l.length})</h3>${esc(l.map(itemName).join(', '))}${l.some(x=>itemState(x)==='Overdue')?' '+tag('Overdue'):''}`:'')(data.items.filter(x=>x.person===p.id&&inHand(x)))}</section>`}).join('')||`<section class="card empty"><p class="soft">No one is listed here yet.</p><div class="row">${S.who==='Incubatee'?'':addBtn('staff')}${S.who==='Staff'?'':addBtn('incubatees')}</div></section>`}
  ${lost.length?`<section class="card"><h2>No person responsible</h2><p class="soft">Open each one and choose a person.</p>${lost.map(x=>duty(x)).join('')}</section>`:''}</div>`;
}
const LIST={
items:{h:'Office items',f:['In use','Overdue','Returned','Used up'],k:x=>[itemState(x),inHand(x)&&'In use'],sort:(a,b)=>inHand(b)-inHand(a)||(b.taken||'').localeCompare(a.taken||''),row:x=>`<section class="card">${itemRow(x)}${x.remarks?`<p style="margin-top:8px"><small>${esc(x.remarks)}</small></p>`:''}</section>`,
 top:()=>{const n=k=>data.items.filter(x=>itemState(x)===k).length,o=n('Overdue');return`<div class="figs" style="margin-bottom:14px"><div><strong>${n('In use')+o}</strong><span>In use</span></div><div class="${o?'hot':''}"><strong>${o}</strong><span>Overdue</span></div><div><strong>${n('Returned')}</strong><span>Returned</span></div><div><strong>${n('Used up')}</strong><span>Used up</span></div></div>`},
 none:'Record each thing taken from the office, such as a laptop or stationery, with the person who took it and the date.'},
incubatees:{h:'Incubatees',f:['Active','On hold','Graduated','Exited'],k:i=>i.status,sort:byRank,
 row:i=>{const t=track(i);return`<section class="card ${t.alert==='Overdue'?'late':''}">${tap('open','incubatees',i.id,`<span class="row sp"><b>${esc(i.name)}</b>${tag(t.alert||i.status)}</span><small>${esc([i.founder,i.stage,t.next&&'next review '+show(t.next)].filter(Boolean).join(' · '))}</small><span class="bar" style="display:block"><i style="width:${pct(t.progress)}%"></i></span><small>${t.progress==null?'Not reviewed yet':esc(t.progress)+'% progress'}</small>`)}</section>`},
 none:'Add each startup you support, with its founder, mentor and joining date.'},
reviews:{h:'Reviews',f:['Open actions','Overdue actions'],k:r=>actOver(r)?['Open actions','Overdue actions']:openAct(r)?['Open actions']:[],sort:(a,b)=>(b.date||'').localeCompare(a.date||''),
 row:r=>review(r,nameOf('incubatees',r.incubatee)),
 none:'Record a review after each meeting: progress, milestone, issues and the action agreed.'},
staff:{h:'Staff',f:[],k:()=>'',sort:byRank,
 row:s=>{const t=data.tasks.filter(x=>x.staff===s.id),o=t.filter(over).length,d=t.filter(isDone).length;return`<section class="card"><div class="who">${face(s)}${tap('edit','staff',s.id,`<b>${esc(s.name)}</b><br><small>${esc(s.role||'Staff')}</small><br><small>${t.length-d} pending · ${d} completed</small>`)}${o?tag('Overdue'):''}${canWrite?round('edit','next','Edit '+esc(s.name),`data-c="staff" data-id="${esc(s.id)}"`):''}</div>${s.phone||s.email?`<p style="margin-top:10px;overflow-wrap:anywhere"><small>${esc([s.phone,s.email].filter(Boolean).join(' · '))}</small></p>`:''}</section>`},
 none:'Add each person first, then enter their responsibilities.'},
tasks:{h:'Responsibilities',f:['Pending','Not started','In progress','Blocked','Overdue','Completed'],k:t=>[t.status,!isDone(t)&&'Pending',over(t)&&'Overdue'],sort:(a,b)=>isDone(a)-isDone(b)||order(a,b),
 row:t=>`<section class="card">${duty(t,1)}${t.remarks?`<p style="margin-top:8px"><small>${esc(t.remarks)}</small></p>`:''}</section>`,
 none:'Enter each responsibility with the person who holds it and a due date. Mark it completed when it is finished.'}};
function review(r,name){
  return`<section class="card">${tap('edit','reviews',r.id,`<span class="row sp"><b>${name?esc(name):show(r.date)}</b><b>${esc(r.progress)}%</b></span>${name?`<small>${show(r.date)}</small>`:''}<span class="bar" style="display:block"><i style="width:${pct(r.progress)}%"></i></span>${[['Milestone',r.milestone],['Needs',r.issues]].filter(x=>x[1]).map(x=>`<p style="margin-top:8px"><small>${x[0]}</small><br>${esc(x[1])}</p>`).join('').replace(/<(\/?)p/g,'<$1span').replace(/<span style="margin-top:8px">/g,'<span style="display:block;margin-top:8px">')}`)}${r.action?`<div class="item ${openAct(r)?'':'done'}" style="margin-top:12px;padding-bottom:0">${tick('reviews',r,!openAct(r))}<div><b>${esc(r.action)}</b><small>${esc([r.actionOwner,isDate(r.actionDue)&&'due '+show(r.actionDue)].filter(Boolean).join(' · '))}</small></div>${actOver(r)?tag('Overdue'):''}</div>`:''}</section>`;
}
function rowsOf(c){
  const L=LIST[c],q=S.q.toLowerCase();
  return data[c].filter(x=>(!S.filter||[].concat(L.k(x)).includes(S.filter))&&(!q||[...F[c].map(f=>f[2]==='ref'?nameOf(f[3].c,x[f[0]]):x[f[0]])].join(' ').toLowerCase().includes(q))).sort(L.sort);
}
function list(c){
  const L=LIST[c],two=c==='incubatees'||c==='reviews'?seg('goto',c,[['incubatees','Incubatees'],['reviews','Reviews']]):'';
  if(!data[c].length)return two+`<div class="card empty"><h2>No ${L.h.toLowerCase()} yet</h2><p class="soft">${L.none}</p><div class="row">${c==='reviews'&&!data.incubatees.length?addBtn('incubatees'):addBtn(c)}</div></div>`;
  const rows=rowsOf(c);
  return two+(L.top?L.top():'')+`<input id="q" type="search" placeholder="Search ${L.h.toLowerCase()}" aria-label="Search" value="${esc(S.q)}" style="border-radius:24px;padding-inline:18px">
  <div class="chips">${L.f.length?['',...L.f].map(o=>`<button type="button" class="sm ${o===S.filter?'go':''}" aria-pressed="${o===S.filter}" data-act="filter" data-n="${o}">${o||'All'}</button>`).join(''):''}</div>
  ${rows.length?`<div class="grid">${rows.map(L.row).join('')}</div>`:'<p class="soft" style="text-align:center;padding:24px">No records match.</p>'}
  ${c==='incubatees'&&canWrite?`<div class="card row sp"><label for="every">Days allowed between reviews</label><input id="every" type="number" min="1" max="365" value="${every()}" style="width:84px;flex:none"></div>`:''}`;
}
function detail(){
  const i=by('incubatees',S.detail),t=track(i),val=f=>f[2]==='date'?show(i[f[0]]):f[0]==='funding'?money(i.funding):i[f[0]];
  return`<section class="card"><div class="row sp"><span class="row">${tag(i.status)}${tag(t.alert)}</span>${editBtn('incubatees',i.id)}</div>${t.next?`<p class="soft">Next review ${show(t.next)}</p>`:''}<dl style="margin-top:14px">${F.incubatees.slice(1).filter(f=>f[0]!=='status'&&val(f)!=null&&val(f)!=='').map(f=>`<div><dt>${f[1].replace(' (₹)','')}</dt><dd>${esc(val(f))}</dd></div>`).join('')||'<p class="soft">No other details recorded.</p>'}</dl></section>
  <div class="sec"><h2>Responsibilities</h2>${canWrite?round('add','add','Add responsibility',`data-c="tasks" data-ref="${esc(i.id)}"`):''}</div><section class="card">${duties(i.id).html||'<p class="soft">No responsibility entered.</p>'}</section>
  <div class="sec"><h2>${count(t.rs.length,'review')}</h2>${btn('add','Add review','sm go',`data-c="reviews" data-ref="${esc(i.id)}"`)}</div>${t.rs.map(r=>review(r)).join('')||'<section class="card"><p class="soft">No reviews recorded yet.</p></section>'}`;
}
function attendance(){
  const people=S.group==='staff'?data.staff:data.incubatees.filter(i=>i.status==='Active'),dis=canWrite?'':'disabled';
  return`${seg('group',S.group,[['staff','Staff'],['incubatees','Incubatees']])}
  <div class="row month">${round('day','back','Previous day','data-n="-1"')}<input id="day" type="date" aria-label="Date" value="${S.day}" max="${today()}">${S.day<today()?round('day','next','Next day','data-n="1"'):''}</div>
  <div class="grid">${people.map(p=>{const a=data.attendance.find(x=>x.person===p.id&&x.date===S.day)||{},h=hours(a),k=(n,l)=>`data-att="${esc(p.id)}" data-k="${n}" ${dis} aria-label="${l} for ${esc(p.name)}"`;
    return`<section class="card" data-p="${esc(p.id)}"><div class="who">${face(p,1)}<div><b>${esc(p.name)}</b><br><small>${esc(a.status||'Not marked')}</small></div>${h==null?'':h<0?tag('Check times'):`<b>${h.toFixed(1)} h</b>`}</div>${seg('mark',a.status||'',MARKS.map(m=>[m,m]),'mark',`data-id="${esc(p.id)}" ${dis}`)}
    ${a.status==='Present'||a.status==='On duty'||a.work||a.in||a.out?`<div class="time"><label>In<input type="time" ${k('in','In time')} value="${esc(a.in)}"></label><label>Out<input type="time" ${k('out','Out time')} value="${esc(a.out)}"></label><label class="w">Work done<input type="text" ${k('work','Work done')} value="${esc(a.work)}"></label></div>`:''}</section>`}).join('')||`<section class="card empty"><p class="soft">No ${S.group==='staff'?'staff':'active incubatees'} recorded yet.</p><div class="row">${addBtn(S.group)}</div></section>`}</div>
  ${people.length?`<div class="sec"><h2>Monthly register</h2></div>${month()}<section class="card">${people.map(p=>{const s=sums(p.id);return`<div class="item"><div><b>${esc(p.name)}</b><small>${s.p} present · ${s.d} on duty · ${s.l} leave · ${s.a} absent</small></div><b>${s.h.toFixed(1)} h</b></div>`}).join('')}</section>`:''}`;
}
function render(){
  late=false;
  const cur=S.tab==='reviews'?'incubatees':S.tab;
  $('#nav').innerHTML=TABS.map(t=>`<a href="#${t[0]}" ${t[0]===cur?'aria-current="page"':''}><span>${icon(t[0])}</span>${t[1]}</a>`).join('');
  const up=['incubatees','reviews','staff','tasks','items','attendance','settings'].every(c=>ready[c]),fab=$('#fab');
  if(S.detail&&!by('incubatees',S.detail))S.detail=null;
  const c=S.tab==='home'?'tasks':S.tab,det=S.detail&&S.tab==='incubatees';
  $('#head').className=S.tab==='home'?'home':'';
  $('#head').innerHTML=(det?`<button type="button" data-act="back" aria-label="Back to incubatees">${icon('back')}</button>`:'')+`<h1>${det?esc(by('incubatees',S.detail).name):S.tab==='home'?'CII&amp;E Monitoring':S.tab==='attendance'?'Attendance':LIST[c].h}</h1>`+(S.tab==='home'?`<span>${parse(today()).toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short'})}</span>`:downloads&&!det&&up&&!problem?`<button type="button" data-act="csv" data-c="${S.tab}" aria-label="Export as CSV">${icon('save')}</button>`:'');
  fab.hidden=!up||!!problem||!canWrite||S.tab==='attendance'||!!det||(S.tab!=='home'&&!data[c].length);
  fab.innerHTML=icon('add');fab.dataset.act='add';fab.dataset.c=c;fab.setAttribute('aria-label','Add '+(ONE[c]||''));
  if(problem){$('#view').innerHTML=`<div class="card empty"><h2>${needsSignIn()?'Sign in to continue':'Records are not available'}</h2><p class="soft">${esc(problem)}</p>${needsSignIn()?'<div class="row"><button type="button" class="go" data-act="signin">Sign in with Google</button></div>':''}</div>`;return}
  if(!up)return;
  const a=document.activeElement,id=a?.id,pos=id==='q'?a.selectionStart:null,sx=$('.chips')?.scrollLeft||0;
  $('#view').innerHTML=S.tab==='home'?home():S.tab==='attendance'?attendance():det?detail():list(S.tab);
  if($('.chips'))$('.chips').scrollLeft=sx;
  if(id&&$('#view').querySelector('#'+CSS.escape(id))){const e=$('#'+CSS.escape(id));e.focus();if(pos!=null)e.setSelectionRange(pos,pos)}
}
let held=false; // no redraw while a finger is down, or its tap would be lost
const busy=()=>held||document.activeElement?.matches?.('[data-att],#every');
const refresh=()=>{if(busy())late=true;else render()};
addEventListener('pointerdown',()=>held=true,true);
for(const n of['pointerup','pointercancel'])addEventListener(n,()=>setTimeout(()=>{held=false;if(late&&!busy())render()},60),true);
document.addEventListener('focusout',()=>setTimeout(()=>{if(late&&!busy())render()},400));

function toast(msg,undo){
  clearTimeout(tt);const t=$('#toast');t.innerHTML=`<span>${esc(msg)}</span>${undo?'<button type="button">Undo</button>':''}`;t.hidden=false;
  if(undo)t.querySelector('button').onclick=()=>{t.hidden=true;undo()};
  tt=setTimeout(()=>t.hidden=true,undo?9000:4500);
}
const chain={};
function save(c,id,body){ // body null deletes; writes to one record run in order
  const k=c+'/'+id,run=async()=>{const r=db.doc(k);return body?r.set(body):r.delete()};
  return chain[k]=(chain[k]||Promise.resolve()).catch(()=>{}).then(run).then(()=>true,e=>{
    toast(e?.code==='invalid_argument'?'Not saved. You may have view-only access.':e?.code==='quota_exceeded'?'Not saved. Storage is full.':'Not saved. Check your connection and try again.');refresh();return false});
}
const body=x=>{const{id,...b}=x;return b};
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);

function form(c,id,ref){
  const x=id?by(c,id):{},d=$('#dlg');if(!x)return;
  if((c==='tasks'||c==='items')&&!pool('people').length){toast('Add a staff member or incubatee first.');return}
  if(c==='reviews'&&!data.incubatees.length){toast('Add an incubatee first.');return}
  d.innerHTML=`<form novalidate><h2>${id?'Edit':'Add'} ${ONE[c]}</h2>${c==='staff'?'<div class="row" style="margin-top:16px"><span class="face" id="pv"></span><button type="button" id="pb">Choose photo</button><button type="button" id="px">Remove photo</button></div>':''}<div class="f">${F[c].map(([k,l,t,o={}])=>{
    const v=x[k]??(id?'':(k==='incubatee'||k==='staff'||k==='person')&&ref?ref:o.now?today():o.d??''),at=`id="f-${k}" name="${k}" ${o.req?'required':''}`;
    const opts=t==='ref'?[...pool(o.c)].sort((a,b)=>(b.g||'').localeCompare(a.g||'')||byRank(a,b)).map(p=>[p.id,p.g?p.name+' ('+p.g.toLowerCase()+')':p.name]):(o.o||[]).map(p=>[p,p]);
    if(t==='ref'&&v&&!opts.some(p=>p[0]===v))opts.push([v,'Removed']);
    return`<label class="${t==='area'||o.w?'w':''}">${l}${o.req?' *':''}${t==='area'?`<textarea ${at}>${esc(v)}</textarea>`:t==='select'||t==='ref'?`<select ${at}><option value="">Choose</option>${opts.map(p=>`<option value="${esc(p[0])}" ${p[0]===v?'selected':''}>${esc(p[1])}</option>`).join('')}</select>`:`<input ${at} type="${t}" value="${esc(v)}" ${t==='number'?`min="${o.min??0}" step="any" ${o.max?`max="${o.max}"`:''}`:''}>`}</label>`}).join('')}</div>
    <div class="row end"><button class="go">Save</button><button type="button" data-x>Cancel</button>${id?'<button type="button" data-del style="color:var(--brick)">Delete</button>':''}</div></form>`;
  const f=d.querySelector('form');let photo=x.photo||'';
  if(c==='staff'){const pv=()=>{$('#pv').innerHTML=inner({name:f.elements.name.value,photo});$('#px').hidden=!photo};pv();$('#pb').onclick=()=>pick(u=>{photo=u;pv()});$('#px').onclick=()=>{photo='';pv()}}
  if(c==='items'&&!id)f.elements.kind.onchange=()=>f.elements.use.value=f.elements.kind.value==='Stationery'?'No, used up':'Yes, to be returned';
  d.querySelector('[data-x]').onclick=()=>d.close();
  if(id)d.querySelector('[data-del]').onclick=async()=>{d.close();const old=body(x);if(S.detail===id)S.detail=null;if(await save(c,id,null))toast('Deleted '+(x.name||x.title||'review')+'.',()=>save(c,id,old))};
  f.onsubmit=async e=>{e.preventDefault();if(!f.checkValidity()){f.reportValidity();return}
    const b=id?body(x):{};for(const[k,,t]of F[c]){const v=f.elements[k].value.trim();b[k]=t==='number'?(v===''?null:Number(v)):v}
    if(c==='staff')b.photo=photo;
    if(c==='items'&&usedUp(b))b.due=b.returned='';
    if(c==='tasks'){if(b.status==='Completed'&&!b.completed)b.completed=today();if(b.status!=='Completed')b.completed=''}
    if(c==='incubatees'||c==='staff'){if(data[c].some(p=>p.id!==id&&p.name.toLowerCase()===b.name.toLowerCase())){f.elements.name.setCustomValidity('This name is already recorded.');f.reportValidity();f.elements.name.oninput=()=>f.elements.name.setCustomValidity('');return}}
    const go=f.querySelector('.go');go.disabled=true;go.textContent='Saving';
    if(await save(c,id||newId(),b)){d.close();toast('Saved.')}else{go.disabled=false;go.textContent='Save'}};
  d.showModal();
}
async function csv(c){
  let heads,rows;
  if(c==='attendance'){heads=['Date','Name','Group','Attendance','In','Out','Hours','Work done'];rows=data.attendance.filter(a=>inMonth(a.date)&&a.group===S.group).sort((a,b)=>a.date.localeCompare(b.date)).map(a=>[a.date,nameOf(a.group,a.person),a.group==='staff'?'Staff':'Incubatee',a.status,a.in,a.out,hours(a)?.toFixed(1)??'',a.work])}
  else{heads=F[c].map(f=>f[1]);rows=rowsOf(c).map(x=>F[c].map(f=>f[2]==='ref'?nameOf(f[3].c,x[f[0]]):x[f[0]]))}
  if(!rows.length){toast('There is nothing to export yet.');return}
  const cell=v=>{v=String(v??'');if(/^[=+\-@]/.test(v))v="'"+v;return'"'+v.replace(/"/g,'""')+'"'};
  try{await downloads.save({filename:`CIIE ${c} ${c==='attendance'?S.month:today()}.csv`,data:'\ufeff'+[heads,...rows].map(r=>r.map(cell).join(',')).join('\r\n')})}catch(e){if(e?.code!=='declined'&&e?.code!=='dismissed')toast('The file was not saved.')}
}
function attend(p,mark){ // mark: a status button, pressed again to clear it
  const a=data.attendance.find(x=>x.person===p&&x.date===S.day)||{},box=[...document.querySelectorAll('[data-p]')].find(x=>x.dataset.p===p),g=k=>box?.querySelector(`[data-k=${k}]`)?.value.trim()??a[k]??'';
  const b={date:S.day,person:p,group:S.group,status:mark?(a.status===mark?'':mark):a.status||'',in:g('in'),out:g('out'),work:g('work')};
  if(mark&&(!b.status||mark==='Leave'||mark==='Absent'))b.in=b.out='';
  if(!mark&&!b.status&&(b.in||b.out))b.status='Present';
  save('attendance',S.day+'_'+p,b.status||b.work?b:null);
}

// ---- backup ----
function backup(){
  const out={app:'CII&E Monitoring',saved:new Date().toISOString(),data:{}};
  for(const c of Object.keys(data))out.data[c]=Object.fromEntries(data[c].map(x=>[x.id,body(x)]));
  saveFile({filename:`CIIE Monitoring backup ${today()}.json`,data:JSON.stringify(out,null,1)});
}
$('#restore').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  let list;
  try{const j=JSON.parse(await file.text());list=Object.keys(data).flatMap(c=>Object.entries(j.data[c]||{}).filter(([id,b])=>/^[\w.~:@+-]+$/.test(id)&&b&&typeof b==='object').map(([id,b])=>[c,id,b]))}
  catch{toast('This is not a CII&E Monitoring backup file.');return}
  const d=$('#dlg');
  d.innerHTML=`<form><h2>Restore ${count(list.length,'record')}?</h2><p class="soft" style="margin:10px 0 18px">Records with the same identity are replaced. Other records stay as they are.</p><div class="row end"><button class="go">Restore</button><button type="button">Cancel</button></div></form>`;
  d.querySelector('[type=button]').onclick=()=>d.close();
  d.querySelector('form').onsubmit=async ev=>{ev.preventDefault();d.querySelector('.go').disabled=true;let ok=0;for(const[c,id,b]of list)if(await save(c,id,b))ok++;d.close();toast(`${ok} of ${count(list.length,'record')} restored.`)};
  d.showModal();
};
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const{act,c,id,ref,n}=b.dataset;
  if(act==='signin')signIn().catch(e=>toast('Sign-in did not finish. '+(e?.code||'')));
  if(act==='signout')signOutNow();
  if(act==='backup')backup();
  if(act==='restore')$('#restore').click();
  if(act==='add')form(c,null,ref);
  if(act==='edit')form(c,id);
  if(act==='open'){S.detail=id;S.tab='incubatees';if(location.hash!=='#incubatees')history.replaceState(null,'','#incubatees');render();scrollTo(0,0)}
  if(act==='photo')pick(u=>{const x=by('staff',id);if(!x)return;const old=body(x);save('staff',id,{...old,photo:u}).then(ok=>ok&&toast('Photo saved.',()=>save('staff',id,old)))});
  if(act==='who'){S.who=n;render()}
  if(act==='filter'){S.filter=n;render()}
  if(act==='group'){S.group=n;render()}
  if(act==='goto')location.hash=n;
  if(act==='day'){const d=add(S.day,Number(n));if(d<=today()){S.day=d;S.month=d.slice(0,7);render()}}
  if(act==='mark')attend(id,n);
  if(act==='back'){S.detail=null;render()}
  if(act==='month'){const d=parse(S.month+'-01');d.setMonth(d.getMonth()+Number(n));S.month=iso(d).slice(0,7);render()}
  if(act==='csv')csv(c);
  if(c==='items'&&(act==='done'||act==='undone')){const x=by(c,id);if(!x)return;const old=body(x),on=act==='done';save(c,id,{...old,returned:on?today():''}).then(ok=>ok&&toast(on?'Marked returned.':'Marked as in use.',()=>save(c,id,old)));return}
  if(act==='undone'){const x=by(c,id);if(!x)return;const old=body(x);save(c,id,c==='tasks'?{...old,status:'In progress',completed:''}:{...old,actionStatus:'Open'}).then(ok=>ok&&toast('Reopened.',()=>save(c,id,old)))}
  if(act==='done'){const x=by(c,id);if(!x)return;const old=body(x);save(c,id,c==='tasks'?{...old,status:'Completed',completed:today()}:{...old,actionStatus:'Completed'}).then(ok=>ok&&toast('Marked completed.',()=>save(c,id,old)))}
});
document.addEventListener('input',e=>{if(e.target.id==='q'){S.q=e.target.value;render()}});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='day'&&isDate(t.value)){if(t.value>today()){t.value=S.day;return}S.day=t.value;S.month=t.value.slice(0,7);render()}
  if(t.id==='every'){const v=Math.round(Number(t.value));if(v>=1&&v<=365)save('settings','main',{reviewDays:v});else t.value=every()}
  if(t.dataset.att)attend(t.dataset.att);
});
const route=()=>{const h=location.hash.slice(1);const t=h==='reviews'||TABS.some(x=>x[0]===h)?h:'home';if(t!==S.tab||S.detail){S.q='';S.filter='';S.detail=null}S.tab=t;render()};
addEventListener('hashchange',()=>{route();scrollTo(0,0)});
(async()=>{
  route();
  downloads={save:saveFile};
  try{db=await openStore(message=>{problem=message;render()})}catch(e){console.error(e);problem='The database could not be opened. '+(e?.message||'');render();return}
  if(!db)return; // the sign-in screen is showing
  for(const c of Object.keys(data)){
    let q=db.collection(c);if(c==='attendance')q=q.orderBy('date','desc');
    q.limit(1000).onSnapshot(s=>{data[c]=s.docs.map(x=>({...x.data(),id:x.id}));if(c==='staff')data[c].sort(byRank);ready[c]=true;refresh()},()=>{problem='The connection to the records was lost. Reload the page to try again.';render()});
  }
})();
