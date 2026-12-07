const stages = ['Saved', 'Applied', 'Interviewing', 'Closed'];
const tracks = ['UEFN / Verse', 'Unity C#', 'Other'];
const fields = {
  company:'Company', position:'Position', location:'Location / remote policy',
  track:'Technology focus', status:'Status', posted:'Posting date', link:'Application link',
  requirements:'Key requirements', fit:'Fit notes', resume:'Résumé version used',
  follow:'Follow-up date', closes:'Closing date', availability:'Listing availability', notes:'Notes'
};
const samples = [
  ['Pineforge Games','UEFN Gameplay Developer','Remote',0,0],
  ['Moonlit Arcade','Unity Engineer','Hybrid',1,0],
  ['Signal Forge','Technical Designer','Remote',0,1],
  ['Orbit Lantern','Gameplay Programmer','On-site',1,2]
].map(([company,position,location,track,status],i)=>({id:'example-'+i,company,position,location,track:tracks[track],status:stages[status],availability:'Unknown'}));
const key='questlog.portfolio.v1';
const $=id=>document.getElementById(id);
let data=[];
let vault={};
let revision=0;
let privateStore;
let busy=false;
let sessionTimer;
const hasPrivateConfig=Boolean(questlogPrivateConfig.url || questlogPrivateConfig.publishableKey);
const selected=new Set();
let editing;
const dialog=document.querySelector('dialog');
const form=dialog.querySelector('form');
function node(tag, text, parent) {
  const el=document.createElement(tag);
  if(text!=null) el.textContent=text;
  if(parent) parent.append(el);
  return el;
}
function expired(role) {
  return role.availability==='Expired'||Boolean(role.closes&&new Date(role.closes+'T23:59:59.999')<new Date());
}
function value(role,field) {
  return field==='availability'&&expired(role)?'Expired':role[field]||'Unknown';
}
function table(head,lines) {
  const wrapper=node('div',null,$('output'));wrapper.className='scroll';
  const t=node('table',null,wrapper);
  const header=node('tr',null,node('thead',null,t));
  head.forEach(h=>node('th',h,header));
  const body=node('tbody',null,t);
  for(const cells of lines){
    const tr=node('tr',null,body);
    for(const cell of cells){
      const td=node('td',null,tr);
      if(cell instanceof Node) td.append(cell); else td.textContent=cell;
    }
  }
}
function showVault(){
  $('versions').replaceChildren();
  $('reuse').replaceChildren(new Option('Choose a version',''));
  for(const [version,notes] of Object.entries(vault)){
    const item=node('li',null,$('versions'));
    node('strong',version,item);node('p',notes,item);
    $('reuse').add(new Option(version,version));
  }
}
$('vault').onsubmit=async e=>{
  e.preventDefault();
  const version=e.target.elements.version.value.trim(), notes=e.target.elements.snippet.value.trim();
  if(!version||!notes||busy)return;
  const next={...vault,[version]:notes};
  try {await saveBoard(data,next,'vault');e.target.reset();$('notice').textContent='Résumé version saved.'}
  catch (err) {showSaveError(err,$('notice'));}
};
$('reuse').onchange=e=>{
  const version=e.target.value;
  if(!version)return;
  form.elements.resume.value=version;
  const fit=form.elements.fit;
  fit.value=[fit.value,vault[version]].filter(Boolean).join('\n');
  e.target.value='';
};
showVault();
stages.forEach(s=>$('stage').add(new Option(s)));
function render(){
  const term=$('search').value.trim().toLowerCase();
  const follow=data.filter(r=>r.follow&&r.status!=='Closed').length;
  $('counts').textContent=data.length+' total · '+data.filter(r=>r.status==='Applied').length+' applied · '+data.filter(r=>r.status==='Interviewing').length+' interviewing · '+follow+' scheduled follow-ups';
  const roles=data.filter(r=>(r.status===$('stage').value||$('stage').value==='All stages')&&[r.company,r.position,r.location,r.requirements].join(' ').toLowerCase().includes(term)&&($('focus').value==='All roles'||r.track===$('focus').value)&&(!$('hide').checked||!expired(r)));
  const out=$('output');out.replaceChildren();
  if($('view').value==='Table'){
    table(Object.values(fields),roles.map(r=>Object.keys(fields).map(k=>{
      if(k==='company'){const b=node('button',r.company);b.onclick=()=>edit(r);return b}
      if(k==='link'&&/^https?:\/\//i.test(r.link)){const a=node('a','Open listing ↗');a.href=r.link;a.target='_blank';a.rel='noopener';return a}
      return value(r,k);
    })));
    if(!roles.length)node('p','No matching roles.',out);
  } else if($('view').value==='Compare'){
    node('p','Choose up to three roles to compare.',out);
    const choices=node('div',null,out);choices.className='choices';
    const comparing=roles.filter(r=>selected.has(r.id));
    for(const role of roles){
      const l=node('label',null,choices),c=node('input',null,l);c.type='checkbox';c.checked=selected.has(role.id);c.disabled=!c.checked&&comparing.length>=3;
      l.append(' '+role.position+' · '+role.company);
      c.onchange=()=>{if(c.checked)selected.add(role.id);else selected.delete(role.id);render()};
    }
    if(comparing.length)table(['Details',...comparing.map(r=>r.position)],Object.keys(fields).map(k=>[fields[k],...comparing.map(r=>value(r,k))]));
  } else {
    const board=node('div',null,out);board.className='board';
    for(const stage of stages){
      const lane=node('section',null,board);lane.className='lane';
      const group=roles.filter(r=>r.status===stage);
      node('h3',stage+' · '+group.length,lane);
      for(const role of group){
        const card=node('button',null,lane);card.className='card';card.onclick=()=>edit(role);
        node('small',role.company,card);node('strong',role.position,card);node('small',role.location||'Location unknown',card);
        node('span',role.track,card).className='tag';if(expired(role))node('small','Expired',card);
      }
    }
  }
}
function edit(role={}){
  if (busy || $('pipeline').hidden) return;
  editing=role.id;$('error').textContent='';$('fields').replaceChildren();
  for(const [k,title] of Object.entries(fields)){
    const l=node('label',title,$('fields'));
    const options={status:stages,track:tracks,availability:['Unknown','Open','Expired']}[k];
    const input=node(options?'select':['fit','notes','requirements'].includes(k)?'textarea':'input',null,l);
    if(options) options.forEach(o=>node('option',o,input));
    else if(input.tagName==='INPUT')input.type=['posted','follow','closes'].includes(k)?'date':k==='link'?'url':'text';
    input.name=k;input.required=['company','position'].includes(k);input.value=role[k]??(k==='track'?'Other':options?.[0]??'');
  }
  dialog.showModal();
}
function normalizedLink(link){
  if(!link)return '';
  const u=new URL(link);if(!['http:','https:'].includes(u.protocol))throw Error('Use an HTTP or HTTPS link.');
  u.hash='';for(const k of [...u.searchParams.keys()])if(/^utm_|^ref$|^source$/i.test(k))u.searchParams.delete(k);
  u.searchParams.sort();return u.href.replace(/\/$/,'');
}
const identity=r=>[r.company,r.position,r.location].map(v=>(v||'').trim().toLowerCase().replace(/\s+/g,' ')).join('|');
form.onsubmit=async e=>{
  e.preventDefault();
  if (busy) return;
  const role=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
  if(!role.company||!role.position){$('error').textContent='Enter a company and position.';return}
  try{
    const link=normalizedLink(role.link);
    if(data.some(r=>{
      if (r.id===editing) return false;
      let priorLink='';
      try { priorLink=normalizedLink(r.link); } catch {}
      return link && priorLink ? priorLink===link : identity(r)===identity(role);
    })) throw Error('This listing is already on your board.');
    role.id=editing||crypto.randomUUID();
    const next=[role,...data.filter(r=>r.id!==role.id)];
    await saveBoard(next,vault,'roles');dialog.close();$('notice').textContent='Role saved.';
  }catch(err){showSaveError(err,$('error'));}
};
$('search').oninput=()=>{selected.clear();render()};
$('add').onclick=()=>edit();$('cancel').onclick=()=>dialog.close();
for(const id of ['view','focus','hide','stage'])$(id).onchange=()=>{selected.clear();render()};

function readLocalBoard() {
  let ok=true, roles=[], snippets={};
  try { roles=JSON.parse(localStorage.getItem(key)) ?? samples; }
  catch { ok=false; }
  try { snippets=JSON.parse(localStorage.getItem(key+'.vault')) ?? {}; }
  catch { ok=false; }
  return {roles: cleanRoles(roles), vault: cleanVault(snippets), ok};
}
function cleanRoles(roles) {
  if (!Array.isArray(roles)) return [];
  return roles.filter(role => role && typeof role.id==='string' && role.id &&
    typeof role.company==='string' && role.company && typeof role.position==='string' &&
    role.position && stages.includes(role.status)).map(role=>({
      id:role.id,
      ...Object.fromEntries(Object.keys(fields).filter(field=>typeof role[field]==='string')
        .map(field=>[field,role[field]]))
    }));
}
function cleanVault(snippets) {
  if (!snippets || typeof snippets!=='object' || Array.isArray(snippets)) return {};
  return Object.fromEntries(Object.entries(snippets).filter(([,notes])=>typeof notes==='string'));
}
function setBusy(next) {
  busy=next;
  for (const button of document.querySelectorAll('#account button, #pipeline button, dialog button')) {
    button.disabled=busy;
  }
}
function updateImportButton() {
  const local=readLocalBoard();
  const importedIds=new Set(data.map(role=>role.id));
  $('import-local').hidden=!local.roles.some(role=>!role.id.startsWith('example-') && !importedIds.has(role.id)) &&
    !Object.keys(local.vault).some(version=>!Object.hasOwn(vault,version));
}
function showBoard(next) {
  revision=next.revision;
  data=cleanRoles(next.roles);
  vault=cleanVault(next.vault);
  selected.clear();render();showVault();
  if (hasPrivateConfig) updateImportButton();
}
function lockBoard(message='') {
  clearTimeout(sessionTimer);
  privateStore?.clear();
  if (dialog.open) dialog.close();
  form.reset();
  $('fields').replaceChildren();
  $('error').textContent='';
  $('vault').reset();
  $('search').value='';
  $('notice').textContent='';
  data=[];vault={};revision=0;selected.clear();
  $('output').replaceChildren();
  $('counts').textContent='';
  showVault();
  $('pipeline').hidden=true;
  $('account-actions').hidden=true;
  $('signin').hidden=false;
  $('signin').reset();
  $('account-notice').textContent=message;
}
function showSaveError(error, target) {
  if (privateStore && error.status===401) {
    lockBoard('Your session expired. Please sign in again.');
  } else {
    target.textContent=error.message || 'Could not save your changes.';
  }
}
async function saveBoard(roles,snippets,localKind) {
  if (hasPrivateConfig) {
    setBusy(true);
    try {
      const next=await privateStore.write(revision,roles,snippets);
      if (privateStore.active()) showBoard(next);
    } finally {
      setBusy(false);
    }
  } else {
    try {
      if (localKind==='roles') localStorage.setItem(key,JSON.stringify(roles));
      else localStorage.setItem(key+'.vault',JSON.stringify(snippets));
      showBoard({revision:0,roles,vault:snippets});
    } catch {
      throw new Error('Could not save your changes in this browser.');
    }
  }
}
if (!hasPrivateConfig) {
  const local=readLocalBoard();
  showBoard({revision:0,...local});
  $('pipeline').hidden=false;
  if (!local.ok) $('notice').textContent='Some browser storage could not be read.';
} else {
  $('account').hidden=false;
  $('pipeline-help').textContent='Changes are saved to your private board and available after signing in on another device.';
  try { privateStore=questlogPrivateStore.open(questlogPrivateConfig); }
  catch (err) {
    $('signin').hidden=true;
    $('account-notice').textContent=err.message;
  }
  window.addEventListener('pagehide',()=>lockBoard());
  $('signin').onsubmit=async event=>{
    event.preventDefault();
    if (busy || !privateStore) return;
    const inputs=event.currentTarget.elements;
    const email=inputs.email.value.trim(),password=inputs.password.value;
    inputs.password.value='';
    $('account-notice').textContent='Signing in…';
    setBusy(true);
    try {
      const board=await privateStore.signIn(email,password);
      $('signin').hidden=true;
      $('account-actions').hidden=false;
      $('pipeline').hidden=false;
      $('account-notice').textContent='Signed in. Your private jobs are synced.';
      showBoard(board);
      sessionTimer=setTimeout(()=>lockBoard('Your session expired. Please sign in again.'),
        Math.max(0,privateStore.expiresAt()-Date.now()));
    } catch (error) {
      lockBoard(error.status===400||error.status===401 ? 'Could not sign in. Check your credentials.' : error.message);
    } finally { setBusy(false); }
  };
  $('signout').onclick=async()=>{
    if (busy) return;
    setBusy(true);
    const remoteSignout=privateStore.signOut();
    lockBoard('Signed out.');
    try { await remoteSignout; }
    catch { $('account-notice').textContent='Signed out here. The server could not confirm sign-out.'; }
    finally { setBusy(false); }
  };
  $('refresh-private').onclick=async()=>{
    if (busy) return;
    setBusy(true);
    try {
      const board=await privateStore.read();
      if (privateStore.active()) {
        showBoard(board);
        $('account-notice').textContent='Board refreshed from cloud.';
      }
    } catch (err) { showSaveError(err,$('account-notice')); }
    finally { setBusy(false); }
  };
  $('import-local').onclick=async()=>{
    if (busy) return;
    const local=readLocalBoard();
    const ids=new Set(data.map(role=>role.id));
    const additions=local.roles.filter(role=>{
      if (role.id.startsWith('example-') || ids.has(role.id)) return false;
      ids.add(role.id);
      return true;
    });
    const newSnippets=Object.entries(local.vault).filter(([name])=>!Object.hasOwn(vault,name));
    if (!additions.length && !newSnippets.length) return;
    const message='Copy '+additions.length+' job records and '+newSnippets.length+
      ' résumé notes from this browser into your private cloud board? Existing cloud records and browser data are kept.';
    if (!window.confirm(message)) return;
    try {
      await saveBoard([...data,...additions],{...vault,...Object.fromEntries(newSnippets)});
      if (privateStore.active()) $('account-notice').textContent=
        'Imported '+additions.length+' job records and '+newSnippets.length+' résumé notes.';
    } catch (err) { showSaveError(err,$('account-notice')); }
  };
}
