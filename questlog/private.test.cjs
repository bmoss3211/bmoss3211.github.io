// Run: node --test questlog/private.test.cjs
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const test=require('node:test');
const read=file=>fs.readFileSync(new URL(file,'file://'+__dirname+'/'),'utf8');

const key='questlog.portfolio.v1';
const jobs=[
  {id:'example-0',company:'Sample',position:'Demo',status:'Saved'},
  {id:'test-1',company:'Test Studio',position:'Engineer',status:'Applied',link:'https://example.test/1'},
  {id:'test-2',company:'Test Studio',position:'Engineer',status:'Interviewing',link:'https://example.test/2',notes:'Follow-up'},
];
function launch({configured=true}={}) {
  class El {
    constructor(){this.children=[];this.elements={};this.value='';this.hidden=false;this.disabled=false;}
    append(...items){this.children.push(...items);}
    replaceChildren(...items){this.children=items;this.textContent='';}
    add(item){this.append(item);}
    reset(){}
    close(){this.open=false;}
    showModal(){this.open=true;}
    querySelector(){return form;}
  }
  const form=new El();
  const ids={};
  const element=id=>ids[id]??(ids[id]=new El());
  element('pipeline').hidden=true;
  element('account').hidden=true;
  element('stage').value='All stages';
  element('focus').value='All roles';
  element('view').value='Board';
  element('signin').elements={email:{value:'owner@example.test'},password:{value:'fake-for-test'}};
  const local=new Map([[key,JSON.stringify(jobs)],[key+'.vault',JSON.stringify({Gameplay:'Test résumé note'})]]);
  const events={};
  const document={
    getElementById:element,
    createElement:()=>new El(),
    querySelectorAll:()=>[],
    querySelector:()=>element('dialog')
  };
  let board={revision:0,roles:[],vault:{}};
  const calls=[];
  const fetcher=async(url,options)=>{
    calls.push({url,options});
    const route=new URL(url);
    const body=options.body?JSON.parse(options.body):undefined;
    const bearer=options.headers.Authorization;
    if (route.pathname==='/auth/v1/token') {
      return Response.json({access_token:body.email==='owner@example.test'?'test-owner':'test-other',expires_in:3600});
    }
    if (route.pathname==='/auth/v1/logout') return new Response(null,{status:204});
    if (bearer!=='Bearer test-owner') return Response.json([]);
    if (options.method==='PATCH') {
      if (route.searchParams.get('revision')!=='eq.'+board.revision) return Response.json([]);
      board={revision:board.revision+1,...body};
    }
    return Response.json([board]);
  };
  const context=vm.createContext({
    document,Node:El,Option:El,Response,URL,AbortSignal,
    questlogPrivateConfig:configured?{url:'https://mock.supabase.co',publishableKey:'sb_publishable_fake'}:{url:'',publishableKey:''},
    fetch:fetcher, setTimeout:()=>1, clearTimeout(){},
    window:{confirm:()=>true, addEventListener:(name,callback)=>{events[name]=callback;}},
    localStorage:{getItem:k=>local.get(k),setItem:(k,v)=>local.set(k,v)}
  });
  for (const name of ['private-store.js','tracker.js']) vm.runInContext(read(name),context,{filename:name});
  const signIn=()=>element('signin').onsubmit({preventDefault(){},currentTarget:element('signin')});
  return {element,signIn,calls,local,events,get board(){return board;},
    incrementRevision(){board.revision++;}, replaceBoard(next){board=next;}};
}

test('unconfigured site keeps local board without private requests',()=>{
  const ui=launch({configured:false});
  assert.equal(ui.element('pipeline').hidden,false);
  assert.match(ui.element('counts').textContent,/3 total/);
  assert.equal(ui.calls.length,0);
});

test('owner only: hidden initially, email auth, import, verify cloud and original',async()=>{
  const ui=launch();
  assert.equal(ui.element('pipeline').hidden,true);
  assert.equal(ui.calls.length,0);
  await ui.signIn();
  assert.equal(ui.element('signin').elements.password.value,'');
  assert.equal(ui.element('pipeline').hidden,false);
  assert.equal(ui.element('import-local').hidden,false);
  assert.equal(ui.calls[0].options.headers.Authorization,undefined);
  assert.equal(ui.calls[1].options.headers.Authorization,'Bearer test-owner');
  await ui.element('import-local').onclick();
  assert.deepEqual(ui.board.roles.map(x=>x.id),['test-1','test-2']);
  assert.equal(ui.board.roles[1].status,'Interviewing');
  assert.equal(ui.board.roles[1].notes,'Follow-up');
  assert.equal(ui.board.vault.Gameplay,'Test résumé note');
  assert.equal(ui.element('import-local').hidden,true);
  assert.equal(ui.local.get(key),JSON.stringify(jobs));
  assert.equal(ui.local.size,2);
  await ui.element('signout').onclick();
  assert.equal(ui.element('pipeline').hidden,true);
  assert.equal(ui.element('output').children.length,0);
  assert.equal(ui.element('counts').textContent,'');
  assert.equal(ui.calls.at(-1).url,'https://mock.supabase.co/auth/v1/logout?scope=local');
});
test('non-owner stays locked when database returns no board',async()=>{
  const ui=launch();
  ui.element('signin').elements.email.value='other@example.test';
  await ui.signIn();
  assert.equal(ui.element('pipeline').hidden,true);
  assert.match(ui.element('account-notice').textContent,/does not have access/);
  assert.equal(ui.calls.length,2);
});
test('existing cloud values win, and stale writes do not overwrite',async()=>{
  const ui=launch();
  ui.replaceBoard({revision:2,roles:[{...jobs[1],status:'Closed'}],vault:{Gameplay:'Cloud note'}});
  await ui.signIn();
  ui.incrementRevision();
  await ui.element('import-local').onclick();
  assert.match(ui.element('account-notice').textContent,/changed elsewhere/);
  assert.equal(ui.board.roles.length,1);
  assert.equal(ui.element('import-local').hidden,false);
  await ui.element('refresh-private').onclick();
  await ui.element('import-local').onclick();
  assert.deepEqual(ui.board.roles.map(x=>x.status),['Closed','Interviewing']);
  assert.equal(ui.board.vault.Gameplay,'Cloud note');
  ui.events.pagehide();
  assert.equal(ui.element('pipeline').hidden,true);
  assert.equal(ui.element('output').children.length,0);
});
