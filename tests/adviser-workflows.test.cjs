const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');

function workspace(){
 const elements=new Map(),storage=new Map();let selectedBulk=[];
 const stub=()=>({innerHTML:'',textContent:'',dataset:{},open:false,value:'',checked:false,
  classList:{add(){},remove(){}},setAttribute(){},getAttribute(){return null},hasAttribute(){return false},
  addEventListener(){},insertAdjacentHTML(){},querySelector(){return null},querySelectorAll(){return []},
  focus(){},append(){},remove(){},click(){},showModal(){},close(){},setSelectionRange(){},validity:{badInput:false}});
 const el=id=>{if(!elements.has(id))elements.set(id,stub());return elements.get(id)};
 const ctx=vm.createContext({
  originalData:JSON.parse(fs.readFileSync(path.join(root,'data/original-mockup.json'),'utf8')),
  financialPlanData:JSON.parse(fs.readFileSync(path.join(root,'data/financial-plans.json'),'utf8')),
  crypto:require('node:crypto').webcrypto,Blob,URL:{createObjectURL:()=>'',revokeObjectURL(){}},
  document:{getElementById:el,addEventListener(){},querySelector(){return null},querySelectorAll(selector){return selector==='[data-bulk-account]:checked'?selectedBulk.map(id=>({dataset:{bulkAccount:id}})):[]},
   createElement:stub,title:'',body:stub()},
  window:{scrollTo(){},addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){}})},
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  location:{hash:''},setTimeout,clearTimeout,console,CSS:{escape:x=>x},
 });
 ctx.globalThis=ctx;
 for(const file of ['taxonomy.js','financial-plan.js','models.js','portfolio-views.js','portfolios.js','comparison-data.js',
  'portfolio-workspace.js','comparison.js','portfolio-review.js','target-plan-preview.js','models-extensions.js',
  'console-extensions.js','planning.js','security-master.js','financial-workspace.js','portfolios-overview.js',
  'household-detail.js','adviser-workflows.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx);
 vm.runInContext('syncClients();activeClient="a5"',ctx);
 const raw=code=>vm.runInContext(code,ctx),run=code=>JSON.parse(vm.runInContext('JSON.stringify('+code+')',ctx));
 return {run,raw,el,selectBulk:ids=>selectedBulk=ids};
}

test('Action-first planning defaults to the model and renders rationale before proposed trades',()=>{
 const {run}=workspace();
 assert.deepEqual(run('PLANNING_ACTIONS.map(x=>x[1])'),['Align with model','Generate fund','Invest fund','SIP','SWP','Book losses','Book gains']);
 assert.equal(run('planningOptions.action'),'align');
 const markup=run('planningArea(client())');
 assert.ok(markup.indexOf('1 · Choose action')<markup.indexOf('Why this proposal'));
 assert.ok(markup.indexOf('Why this proposal')<markup.indexOf('2 · Gap summary'));
 assert.ok(markup.indexOf('2 · Gap summary')<markup.indexOf('Post-trade allocation'));
 assert.match(markup,/Export CSV/);
});

test('Trade waiver, turnover and capital-gain budgets constrain proposals',()=>{
 const {run}=workspace();
 const result=run(`(()=>{activeClient='a1';const p=approved(client()).plan;
  const strict=scenarioForAction(p,{...planningOptions,action:'raise',amount:25,waveoffMode:'amount',waveoffAmount:0,minTurnover:99,longGainBudget:0,shortGainBudget:0});
  const normal=scenarioForAction(p,{...planningOptions,action:'raise',amount:25,waveoffMode:'amount',waveoffAmount:0,minTurnover:0,longGainBudget:100,shortGainBudget:100});
  const realised=strict.trades.filter(t=>t.amount<0&&t.gain>0).reduce((s,t)=>s+t.gain*(-t.amount)/t.value,0);
  return {strict:strict.trades.length,normal:normal.trades.length,realised,notes:strict.notes.map(n=>n.text).join(' '),locked:normal.trades.some(t=>t.locked)}})()`);
 assert.ok(result.strict<=result.normal);
 assert.equal(result.realised,0);
 assert.equal(result.locked,false,'non-tradeable holdings never enter a proposal');
 assert.match(result.notes,/waived|budget/i);
});

test('CSV export carries the persisted recommendation message',()=>{
 const {run}=workspace();
 const csv=run(`(()=>{activeClient='a1';const c=client(),p=approved(c).plan,s=scenarioForAction(p,{...planningOptions,action:'invest',amount:20,waveoffAmount:0,message:'Move deliberately towards the model'}),o=scenarioOutcome(p,s);s.keyMessage='Move deliberately towards the model';return scenarioCsv(c,s,o)})()`);
 assert.match(csv,/Portfolio,Action,Holding,Trade/);
 assert.match(csv,/Move deliberately towards the model/);
});

test('Risk mapping is explicit administration and covers all three profiles',()=>{
 const {run}=workspace();
 assert.deepEqual(run('riskProfiles.map(p=>p.label)'),['Conservative','Moderate','Aggressive']);
 assert.equal(run('riskProfiles.every(p=>p.min<=p.max)'),true);
 assert.match(run('(riskProfilePage("mapping"),$("app").innerHTML)'),/Risk-to-model mapping/);
});

test('A model bulk replacement creates account drafts and one auditable batch',()=>{
 const {run,raw,el,selectBulk}=workspace();
 const setup=run(`(()=>{const c=clientRecords.find(x=>approved(x).plan.assets.some(a=>a.included&&(originalData.securities.find(s=>s.id===a.securityId)?.liquidityCode??0)<2));const p=approved(c).plan,source=p.assets.find(a=>a.included&&(originalData.securities.find(s=>s.id===a.securityId)?.liquidityCode??0)<2).securityId;const replacement=originalData.securities.find(s=>s.id!==source&&(s.liquidityCode??0)<2).id;return {clientId:c.id,modelId:p.base.modelId,source,replacement}})()`);
 raw(`selected=${JSON.stringify(setup.modelId)}`);selectBulk([setup.clientId]);
 el('bulkSource').value=setup.source;el('bulkReplacement').value=setup.replacement;el('bulkReason').value='Replace a concentrated holding across the model cohort';
 raw('createBulkRebalance()');
 assert.equal(run('bulkEvents().length'),1);
 assert.equal(run(`scenariosFor(clientRecords.find(c=>c.id===${JSON.stringify(setup.clientId)}))[0].batchId===bulkEvents()[0].id`),true);
 assert.equal(run('activityEvents().some(e=>e.kind==="bulk")'),true);
});

test('With no feasible trade the default message does not claim the trades reduce drift',()=>{
 const {run}=workspace();
 const msg=run(`(()=>{activeClient='a1';const c=client(),p=approved(c).plan,s=scenarioForAction(p,{...planningOptions,action:'align'}),o=scenarioOutcome(p,s);return o.live.length?null:defaultPlanningMessage(c,s,o)})()`);
 if(msg===null)return;
 assert.match(msg,/no trades are proposed/);
 assert.doesNotMatch(msg,/reduce aggregated drift/);
});

test('Cash & planning hands cash actions to Gap summary & trades instead of a second generator',()=>{
 const {run}=workspace();
 const markup=run('cashArea(client())');
 assert.doesNotMatch(markup,/data-scenario="create-cash"/);
 for(const action of ['raise','invest','sip','swp'])assert.match(markup,new RegExp(`data-cash-action="${action}"`));
});
