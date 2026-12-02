'use strict';
// Cross-portfolio workflows added after the core model, portfolio and audit
// modules load. They create proposals and audit records; they never mutate
// holdings or silently replace an approved client target.

const RISK_PROFILE_KEY='portfolio-risk-profile-mapping-v1';
const BULK_ACTION_KEY='portfolio-bulk-rebalance-events-v1';
const defaultRiskProfiles=()=>[
 {id:'conservative',label:'Conservative',min:0,max:39,modelId:models.find(m=>(latest(m)?.data.riskProfile||m.riskProfile)==='Conservative')?.id||''},
 {id:'moderate',label:'Moderate',min:40,max:69,modelId:models.find(m=>(latest(m)?.data.riskProfile||m.riskProfile)==='Moderate')?.id||''},
 {id:'aggressive',label:'Aggressive',min:70,max:100,modelId:models.find(m=>(latest(m)?.data.riskProfile||m.riskProfile)==='Aggressive')?.id||''}
];
let riskProfiles;try{riskProfiles=JSON.parse(localStorage.getItem(RISK_PROFILE_KEY))||defaultRiskProfiles()}catch{riskProfiles=defaultRiskProfiles()}
let riskProfileView='profiles';
const bulkEvents=()=>{try{return JSON.parse(localStorage.getItem(BULK_ACTION_KEY)||'[]')}catch{return []}};
const saveBulkEvents=events=>{try{localStorage.setItem(BULK_ACTION_KEY,JSON.stringify(events))}catch{}}

function riskProfilePage(view=riskProfileView){
 leaveModels();clientEditing=false;activeClient=null;reviewHouseholdId=null;riskProfileView=view;
 comparisonState.active=false;$('footer').innerHTML='';
 for(const id of ['navClients','navModels','navAudit','navSecurity','navRisk'])$(id)?.setAttribute('aria-current',id==='navRisk'?'page':'false');
 document.title='Portfolio Console · Risk profiles';
 const modelOptions=profile=>models.filter(m=>latest(m)).map(m=>`<option value="${esc(m.id)}" ${profile.modelId===m.id?'selected':''}>${esc(latest(m).data.name)}</option>`).join('');
 const profiles=riskProfiles.map(profile=>{
  const accounts=clientRecords.filter(c=>c.risk===profile.label),mapped=models.find(m=>m.id===profile.modelId),mappedName=latest(mapped)?.data.name||'Not mapped';
  const aligned=accounts.filter(c=>approved(c).plan.base.modelId===profile.modelId).length;
  return {profile,accounts,mappedName,aligned};
 });
 $('app').innerHTML=`<div class="eyebrow">Suitability governance</div><h1>Risk profiling</h1><p class="muted">Keep the assessed client profile separate from the model assigned to a portfolio, then make the mapping explicit.</p>
 <nav class="model-subnav" aria-label="Risk profiling views"><button data-risk-view="profiles" ${view==='profiles'?'aria-current="page"':''}>Profile overview</button><button data-risk-view="mapping" ${view==='mapping'?'aria-current="page"':''}>Admin mapping</button></nav>
 ${view==='profiles'?`<section class="risk-profile-grid">${profiles.map(({profile,accounts,mappedName,aligned})=>`<article class="card risk-profile-card"><div class="flex between"><span class="risk-score-band">${profile.min}–${profile.max}</span><span class="badge">${accounts.length} portfolios</span></div><h2>${esc(profile.label)}</h2><p>Default model: <strong>${esc(mappedName)}</strong></p><div class="risk-profile-facts"><div><small>Using mapped model</small><strong>${aligned}/${accounts.length}</strong></div><div><small>Households</small><strong>${new Set(accounts.map(c=>c.householdId)).size}</strong></div></div><details><summary>Portfolio assessments</summary>${accounts.length?`<ul>${accounts.map(c=>`<li><button class="link" data-client="${esc(c.id)}">${esc(c.name)}</button><small>${approved(c).plan.base.modelId===profile.modelId?'Mapped model':'Review model assignment'}</small></li>`).join('')}</ul>`:'<p class="muted">No portfolios currently carry this label.</p>'}</details></article>`).join('')}</section><p class="note">The score bands are illustrative placeholders, not a sourced questionnaire scale; in a real firm they and the default models are firm policy. A mapping is a starting point, not proof of suitability; the approved portfolio target remains the source of truth.</p>`:
 `<section class="card"><div class="target-section-heading"><div><span class="section-step">Administration</span><h2>Risk-to-model mapping</h2><p>Set the score band and default model for each assessed profile. Changes are saved in this browser and do not reassign any portfolio.</p></div></div><div class="tablewrap"><table class="risk-mapping-table"><thead><tr><th>Profile</th><th>Score from</th><th>Score to</th><th>Default model</th><th>Portfolios</th></tr></thead><tbody>${profiles.map(({profile,accounts})=>`<tr><th scope="row">${esc(profile.label)}</th><td><input class="target" type="number" min="0" max="100" data-risk-field="min" data-risk-id="${profile.id}" value="${profile.min}"></td><td><input class="target" type="number" min="0" max="100" data-risk-field="max" data-risk-id="${profile.id}" value="${profile.max}"></td><td><select data-risk-field="modelId" data-risk-id="${profile.id}"><option value="">Not mapped</option>${modelOptions(profile)}</select></td><td>${accounts.length}</td></tr>`).join('')}</tbody></table></div><p class="chart-key">Mapping changes are administrative configuration only. They never overwrite a portfolio's assessed risk label, approved model or target.</p></section>`}`;
 scrollWorkspace();
}

(function addRiskNavigation(){
 const nav=document.querySelector('header nav');if(!nav||$('navRisk'))return;
 nav.insertAdjacentHTML('beforeend',' <button id="navRisk">Risk profiles</button>');
 $('navRisk').addEventListener('click',()=>riskProfilePage());
})();

for(const name of ['clientNav','modelNav','auditPage','securityMasterPage']){
 const base=globalThis[name];if(typeof base!=='function')continue;
 globalThis[name]=function(...args){$('navRisk')?.setAttribute('aria-current','false');return base.apply(this,args)};
}

function modelBulkAccounts(model){return clientRecords.filter(c=>approved(c).plan.base.modelId===model.id)}
function openBulkRebalance(){
 const model=current(),accounts=modelBulkAccounts(model),held=new Map();
 for(const c of accounts)for(const asset of approved(c).plan.assets.filter(a=>a.included)){
  const security=originalData.securities.find(s=>s.id===asset.securityId);
  if(security&&(security.liquidityCode??0)<2)held.set(security.id,security);
 }
 const tradeable=originalData.securities.filter(s=>(s.liquidityCode??0)<2);
 show(`<div class="target-review-dialog"><span class="section-step">Model bulk action</span><h2>Replace a holding across portfolios</h2><p class="muted">Create account-level draft proposals for portfolios using <strong>${esc(latest(model).data.name)}</strong>. Approved targets and recorded holdings stay unchanged.</p>
  <div class="option-grid"><label class="field">Replace<select id="bulkSource"><option value="">Choose a held security</option>${[...held.values()].map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select></label><label class="field">With<select id="bulkReplacement"><option value="">Choose an alternative</option>${tradeable.map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select></label></div>
  <label class="field">Key recommendation message<textarea id="bulkReason" placeholder="Why this change should apply across the model"></textarea></label>
  <fieldset class="bulk-portfolios"><legend>Portfolios in scope · ${accounts.length} across ${new Set(accounts.map(c=>c.householdId)).size} households</legend>${accounts.map(c=>`<label><input type="checkbox" data-bulk-account="${esc(c.id)}" checked> <span><strong>${esc(c.name)}</strong><small>${esc(c.household)} · ${money(scopeValue(approved(c).plan))}</small></span></label>`).join('')||'<p class="muted">No portfolios currently use this model.</p>'}</fieldset>
  <p id="bulkError" class="errors"></p><div class="actions"><button onclick="closeModal()">Cancel</button><button class="primary" data-bulk-create ${accounts.length?'':'disabled'}>Create draft proposals</button></div></div>`);
}
function createBulkRebalance(){
 const model=current(),source=originalData.securities.find(s=>s.id===$('bulkSource').value),replacement=originalData.securities.find(s=>s.id===$('bulkReplacement').value),reason=$('bulkReason').value.trim();
 const ids=[...document.querySelectorAll('[data-bulk-account]:checked')].map(x=>x.dataset.bulkAccount);
 if(!source||!replacement||source.id===replacement.id||!reason||!ids.length){$('bulkError').textContent='Choose different source and replacement securities, at least one portfolio, and enter the recommendation message.';return}
 const batchId='bulk-'+Date.now(),created=[],skipped=[];
 for(const id of ids){
  const c=clientRecords.find(x=>x.id===id),plan=approved(c).plan,asset=plan.assets.find(a=>a.included&&a.securityId===source.id);
  if(!asset){skipped.push(c.name);continue}
  const security=originalData.securities.find(s=>s.id===asset.securityId),gain=asset.value-(asset.costBasis??asset.value);
  const trades=[{name:source.name,amount:-asset.value,value:asset.value,gain,rate:security.illustrativeTaxRatePercent??0,liquidity:security.liquidity,locked:false,semi:(security.liquidityCode??0)===1,shortTerm:(security.illustrativeTaxRatePercent??0)===SHORT_TERM_RATE,note:security.originalNote||'',reason:'Model-level replacement',excluded:false},
   {name:replacement.name,amount:asset.value,value:0,gain:0,rate:replacement.illustrativeTaxRatePercent??0,liquidity:replacement.liquidity,locked:false,semi:(replacement.liquidityCode??0)===1,shortTerm:false,note:replacement.originalNote||'',reason:'Model-level alternative',excluded:false}];
  const existing=liveScenario(c);if(existing)existing.status='Dismissed';
  scenariosFor(c).unshift({id:'sc-'+Date.now()+'-'+id,type:'rebalance',action:'bulk-replace',label:'Model holding replacement',status:'Draft',created:today(),options:{...planningOptions},request:null,trades,notes:[{tone:'info',text:`Created from ${latest(model).data.name} as one batch across ${ids.length} selected portfolios.`}],keyMessage:reason,batchId});
  created.push(c);
 }
 saveClients();const events=bulkEvents();events.unshift({id:batchId,created:today(),actor:originalData.audit.user,modelId:model.id,modelName:latest(model).data.name,source:source.name,replacement:replacement.name,reason,portfolioIds:created.map(c=>c.id),portfolios:created.map(c=>c.name),households:[...new Set(created.map(c=>c.household))]});saveBulkEvents(events);
 closeModal();notify(`${created.length} draft proposal${created.length===1?'':'s'} created${skipped.length?`; ${skipped.length} had no matching holding`:''}. Holdings are unchanged.`);render();
}

const renderBeforeBulkWorkflow=render;
render=function(){
 renderBeforeBulkWorkflow();if(editing||!current()||!latest(current()))return;
 const heading=document.querySelector('#app > .toolbar');if(!heading)return;
 const accounts=modelBulkAccounts(current());
 heading.insertAdjacentHTML('afterend',`<section class="card bulk-action-card"><div><span class="section-step">Model action</span><h2>Rebalance multiple portfolios</h2><p>Replace a holding with an alternative across selected portfolios using this model. Each portfolio receives its own draft proposal and the batch is written to the audit log.</p></div><div><strong>${accounts.length}</strong><small>portfolios · ${new Set(accounts.map(c=>c.householdId)).size} households</small><button data-model-bulk ${accounts.length?'':'disabled'}>Create bulk action →</button></div></section>`);
};

const activityEventsBeforeWorkflows=activityEvents;
activityEvents=function(){
 const events=activityEventsBeforeWorkflows();
 for(const c of clientRecords)for(const scenario of (c.scenarios||[])){
  const plan=approved(c).plan,outcome=forAccount(c,()=>scenarioOutcome(plan,scenario)),label=scenario.label||actionLabel(scenario.action||scenario.type);
  events.push({kind:'rebalance',action:scenario.status==='Approved'?'Trade proposal approved':'Trade proposal saved',object:c.name,objectId:c.id,household:c.household,date:scenario.approvedAt||scenario.created||'—',sortKey:isoOf(scenario.approvedAt||scenario.created)||'',actor:scenario.approver||originalData.audit.user,status:scenario.status,reason:scenario.reason||scenario.keyMessage||'No recommendation message recorded',model:plan.base.name,detail:()=>`<dl class="audit-facts"><div><dt>Action</dt><dd>${esc(label)}</dd></div><div><dt>Model</dt><dd>${esc(plan.base.name)}</dd></div><div><dt>Trades</dt><dd>${outcome.live.length}</dd></div><div><dt>Batch</dt><dd>${esc(scenario.batchId||'Individual')}</dd></div></dl>${tradeTable(scenario,outcome,false)}`});
 }
 for(const event of bulkEvents())events.push({kind:'bulk',action:'Model bulk action created',object:event.modelName,objectId:event.modelId,date:event.created,sortKey:event.created,actor:event.actor,status:'Draft proposals',reason:event.reason,detail:()=>`<dl class="audit-facts"><div><dt>Replacement</dt><dd>${esc(event.source)} → ${esc(event.replacement)}</dd></div><div><dt>Portfolios</dt><dd>${event.portfolios.length}</dd></div><div><dt>Households</dt><dd>${event.households.length}</dd></div></dl><p>${event.portfolios.map(esc).join(', ')}</p>`});
 return events.sort((a,b)=>(b.sortKey||'').localeCompare(a.sortKey||'')||a.object.localeCompare(b.object));
};
ACTION_TYPES.push(['rebalance','Trade proposal'],['bulk','Model bulk action']);
const auditEntryBeforeWorkflows=auditEntry;
auditEntry=function(e,index){
 if(e.kind!=='bulk')return auditEntryBeforeWorkflows(e,index);
 const id='audit-'+index,open=auditOpen.has(id);
 return `<details class="card audit-entry" ${open?'open':''} data-audit="${id}"><summary><span class="audit-when">${esc(e.date)}</span><span class="audit-action">${esc(e.action)}</span><strong>${esc(e.object)}</strong><span class="audit-meta">${esc(e.actor)}</span><span class="state-pill under">${esc(e.status)}</span></summary><p class="audit-reason">${esc(e.reason)}</p>${e.detail()}<p class="audit-open"><button class="quiet" data-open-model="${esc(e.objectId)}">Open model →</button></p></details>`;
};

document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.riskView){riskProfilePage(b.dataset.riskView);return}
 if(b.hasAttribute('data-model-bulk')){openBulkRebalance();return}
 if(b.hasAttribute('data-bulk-create')){createBulkRebalance();return}
});
document.addEventListener('change',e=>{
 const t=e.target;if(t.dataset.riskField===undefined)return;
 const profile=riskProfiles.find(p=>p.id===t.dataset.riskId);if(!profile)return;
 profile[t.dataset.riskField]=['min','max'].includes(t.dataset.riskField)?Math.max(0,Math.min(100,Number(t.value)||0)):t.value;
 try{localStorage.setItem(RISK_PROFILE_KEY,JSON.stringify(riskProfiles))}catch{}
 riskProfilePage('mapping');notify('Risk profile mapping saved. No portfolio was reassigned.');
});
