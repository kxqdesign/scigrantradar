'use strict';
const IS_EN=typeof SITE_LANG!=='undefined'&&SITE_LANG==='en';
const LANG=IS_EN?'en':'zh';
const KEY='china-research-radar-v1';
const EN_PREFS_KEY='scigrantradar-en-prefs-v1';
const EN_REGIONS=['uk','germany','europe','singapore','north-america','apac-global'];
const EN_REGION_LABELS={uk:'United Kingdom',germany:'Germany',europe:'Europe & EU',singapore:'Singapore','north-america':'North America','apac-global':'Asia-Pacific & Global'};
const DEFAULT_EN_PREFERENCES={regions:[...EN_REGIONS],discipline:[],category:[],audience:[],status:[],layout:'timeline'};
const STATUS={open:IS_EN?'Open':'开放中',upcoming:IS_EN?'Upcoming':'待开放',verify:IS_EN?'To Verify':'待核实',closed:IS_EN?'Closed':'已截止'};
const DISCIPLINE={natural:IS_EN?'Natural Sciences & Engineering':'自然科学',social:IS_EN?'Social Sciences & Humanities':'社会科学（含人文）'};
const REGION={'国内':IS_EN?'China':'中国','国际':IS_EN?'International':'境外'};
const LEVEL={national:IS_EN?'China National':'全国性',hmt:IS_EN?'HK, Macao & Taiwan':'港澳台',province:IS_EN?'Provincial / Municipal':'省级 / 直辖市',city:IS_EN?'City-level':'市级',joint:IS_EN?'Cross-regional':'跨地区联合',overseas:IS_EN?'International':'境外'};
// Each type's colour key and its icon in the sprite at the top of index.html.
const TYPE={'科研基金':['fund','fund'],'青年人才':['talent','talent'],'博士后':['postdoc','postdoc'],'交流合作':['exchange','out'],'国际资助':['international','international'],'专家机会':['expert','expert'],'指南征集':['call','call']};
const glyph=name=>'<svg class="glyph" aria-hidden="true"><use href="#i-'+name+'"/></svg>';
const PRIORITY={open:0,upcoming:1,verify:2,closed:3};
const HINT_KEY='scigrantradar-setup-hint-dismissed';
let hintDismissed=false;try{hintDismissed=localStorage.getItem(HINT_KEY)==='1'}catch{}
let today=shanghaiToday(),stored=[],data=[],saved=[],checks={},preferences=null,enPreferences=null,guidesBySeries={},layout='timeline',timer,view='national',previousView='national',explore={province:'',city:''},country='';
function normalizeEnPreferences(value){
  if(!value||typeof value!=='object')return null;
  // North America used to be part of Asia-Pacific & Global: anyone who kept that destination keeps seeing it.
  const chosen=Array.isArray(value.regions)?(!value.regionsVersion&&value.regions.includes('apac-global')?[...value.regions,'north-america']:value.regions):null;
  const regions=chosen?EN_REGIONS.filter(r=>chosen.includes(r)):[...EN_REGIONS];
  const p={regionsVersion:2,regions,layout:['timeline','list','cards','year'].includes(value.layout)?value.layout:'timeline'};
  for(const key of ['discipline','category','audience','status'])p[key]=preferenceValues(key,value[key]);
  return p;
}
try{const state=JSON.parse(localStorage.getItem(KEY)||'{}');saved=Array.isArray(state.saved)?state.saved.filter(id=>typeof id==='string'):[];checks=state.checks&&typeof state.checks==='object'?state.checks:{};preferences=normalizePreferences(state.preferences)}catch{}
try{enPreferences=normalizeEnPreferences(JSON.parse(localStorage.getItem(EN_PREFS_KEY)||'null'))}catch{}
if(IS_EN){view=enPreferences?'home':'all';previousView=view;if(enPreferences)layout=enPreferences.layout}
else if(preferences){view='home';layout=preferences.layout}
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const _t=(k,...a)=>typeof t==='function'?t(k,...a):k;
const _cat=c=>IS_EN&&typeof labelCategory==='function'?labelCategory(c,'en'):c;
const _aud=a=>IS_EN&&typeof labelAudience==='function'?labelAudience(a,'en'):a;
const _scope=d=>IS_EN&&typeof labelScope==='function'?labelScope(d,'en'):scopeLabel(d);
const _phase=p=>IS_EN&&typeof labelPhase==='function'?labelPhase(p,'en'):PHASE[p];
// Phases depend on the date, so a page left open past midnight is rescheduled from the stored records.
function reschedule(){today=shanghaiToday();data=stored.map(d=>withSchedule(d,today))}
function persist(){
  try{
    localStorage.setItem(KEY,JSON.stringify({saved,checks,preferences,preferencesVersion:4}));
    if(IS_EN&&enPreferences)localStorage.setItem(EN_PREFS_KEY,JSON.stringify(enPreferences));
  }catch{toast(_t('storageWarning'))}
}
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('visible');clearTimeout(timer);timer=setTimeout(()=>$('#toast').classList.remove('visible'),2500)}

function card(d,line){
  const scopeText=_scope(d)+(IS_EN?'':(d.id.startsWith('csc-')?' · 赴国外':d.id==='yssp-2027'?' · 国际合作':''));
  const discText=d.disciplines.map(v=>DISCIPLINE[v]).join(' / ');
  const isSaved=saved.includes(d.id);
  const saveAria=(isSaved?_t('unsave'):_t('save'))+(IS_EN?': ':'：')+d.name;
  const guideHref=!IS_EN&&typeof seriesKey==='function'?guidesBySeries[seriesKey(d)]||'':'';
  return `<article class="card${line===undefined?'':' is-node'}" data-type="${(TYPE[d.category]||['fund'])[0]}" id="${esc(d.id)}" data-opportunity="${esc(d.id)}"><div class="card-top"><div class="card-labels"><span class="tag type-tag">${glyph((TYPE[d.category]||['fund','fund'])[1])}${esc(_cat(d.category))}</span><span class="tag region">${esc(scopeText)}</span><span class="tag discipline">${esc(discText)}</span></div><button class="save-button" data-save="${esc(d.id)}" aria-label="${esc(saveAria)}" aria-pressed="${isSaved}">${isSaved?'★':'☆'}</button></div><div class="card-title"><h5>${esc(d.name)}</h5><p class="org">${esc(d.org)}<span class="scope-label">${esc(_scope(d))}</span><span class="timeline-only timeline-context">${esc(_scope(d))} · ${esc(discText)}</span></p>${line?`<p class="node-line">${line}</p>`:''}</div><p class="card-summary">${esc(d.summary)}</p><div class="card-meta">${d.audience.map(a=>`<span>${esc(_aud(a))}</span>`).join('')}</div><div class="status-row phase-${d.phase}"><span class="status-badge status-${d.phase}">${esc(_phase(d.phase))}</span><span class="date-text">${statusLine(d,today)}</span></div><p class="prep-row">${esc(_t('prepRowPrefix'))}<strong>${esc(d.prep)}</strong></p><details><summary aria-label="${esc(_t('viewDetailsAria',d.name))}"><span class="card-summary-label">${esc(_t('cardSummaryLabel'))}</span><span class="list-only">${esc(_t('detailsShort'))}</span></summary><div class="details-content"><p class="list-summary">${esc(d.summary)}</p><dl><dt class="list-only">${esc(_t('dtAudience'))}</dt><dd class="list-only">${d.audience.map(a=>esc(_aud(a))).join(' · ')}</dd><dt class="list-only">${esc(_t('dtPrep'))}</dt><dd class="list-only">${esc(d.prep)}</dd><dt>${esc(_t('dtFields'))}</dt><dd>${esc(d.fields)}</dd><dt>${esc(_t('dtGeography'))}</dt><dd>${esc(d.geographyNote||_t('dtGeographyFallback'))}</dd><dt>${esc(_t('dtEligibility'))}</dt><dd>${esc(d.eligibility)}</dd><dt>${esc(_t('dtSupport'))}</dt><dd>${esc(d.support)}</dd><dt>${esc(_t('dtTimeNote'))}</dt><dd>${esc(d.timeNote||d.dateLabel)}</dd><dt>${esc(_t('dtNext'))}</dt><dd>${esc(d.next)}</dd></dl><div class="sources">${d.sources.map(s=>`<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ${glyph('out')}<span class="sr-only">${esc(_t('newTabSr'))}</span></a>`).join('')}</div><p class="share-row"><button type="button" class="text-button" data-share="${esc(d.id)}">${esc(_t('shareButton'))}</button><a class="grant-detail-link" href="${grantPath(d.id)}">${esc(_t('detailLink'))}</a>${guideHref?`<a class="grant-detail-link" href="${esc(guideHref)}">${esc(_t('guideLink'))}</a>`:''}${icsEvents(d,today,LANG).length?`<button type="button" class="text-button" data-ics="${esc(d.id)}">${esc(_t('addToCalendar'))}</button>`:''}<a class="grant-detail-link" href="${esc(reportUrl(d,LANG))}" target="_blank" rel="noopener noreferrer">${esc(_t('reportCorrection'))}<span class="sr-only">${esc(_t('newTabSr'))}</span></a></p>${d.sourceNote?`<p class="verified">${esc(_t('sourceNotePrefix')+d.sourceNote)}</p>`:''}<p class="verified">${esc(_t('verifiedRow',d.verified))}</p></div></details></article>`;
}
const ALL_FILTERS={
  discipline:{label:IS_EN?'Discipline':'学科',all:IS_EN?'All disciplines':'全部学科',options:()=>Object.entries(DISCIPLINE)},
  level:{label:IS_EN?'Scope':'机会范围',all:IS_EN?'All scopes':'全部范围',options:()=>Object.entries(LEVEL)},
  category:{label:IS_EN?'Type':'机会类型',all:IS_EN?'All types':'全部类型',options:()=>Object.keys(TYPE).map(v=>[v,_cat(v)])},
  audience:{label:IS_EN?'Career stage':'职业阶段',all:IS_EN?'All stages':'全部阶段',options:()=>PREFERENCE_VALUES.audience.map(v=>[v,_aud(v)])},
  status:{label:IS_EN?'Status':'申报状态',all:IS_EN?'All statuses':'全部状态',options:()=>Object.entries(STATUS)}
};
const FILTERS=IS_EN?Object.fromEntries(Object.entries(ALL_FILTERS).filter(([k])=>k!=='level')):ALL_FILTERS;
function filters(){return {q:$('#search').value.trim().toLowerCase(),level:[],...Object.fromEntries(Object.keys(FILTERS).map(key=>[key,Array.from(document.querySelectorAll('input[data-filter="'+key+'"]:checked')).map(el=>el.value)]))}}
function setFilter(key,values){document.querySelectorAll('input[data-filter="'+key+'"]').forEach(el=>el.checked=values.includes(el.value))}
function filterMenuMarkup(key,spec,pref=false){
  const prefix=pref?'pref':'filter',attribute=pref?'data-pref-filter':'data-filter';
  return '<details class="filter-menu" '+(pref?'data-pref-menu':'data-menu')+'="'+key+'"><summary><span class="filter-name">'+esc(spec.label)+'</span><span class="filter-value">'+esc(spec.all)+'</span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></summary><div class="filter-popover"><div class="filter-popover-heading"><strong>'+esc(_t('multiSelect',spec.label))+'</strong><button type="button" '+(pref?'data-pref-reset':'data-filter-reset')+'="'+key+'" aria-label="'+esc(_t('clearFacet',pref,spec.label))+'">'+esc(_t('any'))+'</button></div><div class="filter-options" role="group" aria-label="'+esc(_t('filterOptionsAria',pref,spec.label))+'">'+spec.options().map(([value,label],i)=>'<label for="'+prefix+'-'+key+'-'+i+'"><input id="'+prefix+'-'+key+'-'+i+'" type="checkbox" '+attribute+'="'+key+'" value="'+esc(value)+'"><span>'+esc(label)+'</span>'+(!pref?'<span class="option-count" data-filter-count="'+key+'" data-value="'+esc(value)+'" aria-hidden="true"></span>':'')+'</label>').join('')+'</div></div></details>';
}
function buildFilterMenus(){
  const previous=filters();
  $('#filter-menus').innerHTML=Object.entries(FILTERS).map(([key,spec])=>filterMenuMarkup(key,spec)).join('');
  Object.keys(FILTERS).forEach(key=>setFilter(key,previous[key]||[]));
}
function sourceLabel(p){const scope=p.level||[];return !scope.length?'国内与境外':scope.every(v=>v==='overseas')?'境外':scope.includes('overseas')?'国内与境外':'国内'}
function disciplineLabel(p){return p.discipline.length===1?DISCIPLINE[p.discipline[0]]:_t('allDisciplines')}
function activePrefs(){return IS_EN?enPreferences:preferences}
function defaultPrefs(){return IS_EN?DEFAULT_EN_PREFERENCES:DEFAULT_PREFERENCES}
function usingDefaults(f){
  const p=activePrefs()||defaultPrefs();
  return !f.q&&Object.keys(FILTERS).every(key=>JSON.stringify([...(f[key]||[])].sort())===JSON.stringify([...(p[key]||[])].sort()));
}
function enInView(d,target,prefs){
  if(target==='saved')return true;
  if(target==='all')return true;
  if(EN_REGIONS.includes(target))return enDestKey(d)===target;
  if(target==='home'){
    if(!prefs||!prefs.regions.length)return false;
    return prefs.regions.includes(enDestKey(d));
  }
  return true;
}
function scopeRows(target=view){
  if(IS_EN)return data.filter(d=>enInView(d,target,enPreferences)&&(target!=='saved'||saved.includes(d.id)));
  return data.filter(d=>inView(d,target,preferences,explore)&&(target!=='saved'||saved.includes(d.id)));
}
function applyDefaults(){
  const p=activePrefs()||defaultPrefs();
  $('#filters').reset();$('#sort').value='priority';
  Object.keys(FILTERS).forEach(key=>setFilter(key,p[key]||[]));
  layout=p.layout;
}
function syncSidebar(){
  if(IS_EN){
    const regs=enPreferences?enPreferences.regions:[];
    $('#home-location-label').textContent=enPreferences?(regs.length===EN_REGIONS.length?'All destinations':regs.map(r=>EN_REGION_LABELS[r]).join(' · ')||'None'):_t('unsetArea');
    $('#edit-preferences').textContent=enPreferences?_t('change'):_t('setup');
    $('#home-preference-summary').textContent=enPreferences?(disciplineLabel(enPreferences)+(enPreferences.audience.length?' · '+enPreferences.audience.map(_aud).join(', '):'')):_t('unsetPrompt');
    document.querySelectorAll('[data-view]').forEach(b=>{const active=b.dataset.view===view;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});
    document.querySelectorAll('[data-count]').forEach(el=>{
      const target=el.dataset.count,current=filters(),f=target==='home'?(view==='home'?current:enPreferences||{}):current;
      el.textContent=!enPreferences&&target==='home'?'—':scopeRows(target).filter(d=>matches(d,f)).length;
    });
    $('#saved-count').textContent=saved.filter(id=>data.some(d=>d.id===id)).length;
    return;
  }
  $('#home-location-label').textContent=preferences?areaLabel(preferences):'尚未设置';
  $('#edit-preferences').textContent=preferences?'更改':'设置';
  $('#home-preference-summary').textContent=preferences?disciplineLabel(preferences)+' · '+sourceLabel(preferences):'设置你的关注方向';
  document.querySelectorAll('[data-view]').forEach(b=>{const active=b.dataset.view===view;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});
  document.querySelectorAll('[data-count]').forEach(el=>{const target=el.dataset.count,current=filters(),f=target==='home'?(view==='home'?current:preferences||{}):{...current,level:[]};el.textContent=!preferences&&['home','local'].includes(target)?'—':scopeRows(target).filter(d=>matches(d,f)).length});
  $('#saved-count').textContent=saved.filter(id=>data.some(d=>d.id===id)).length;
}
function syncControls(f,base){
  const sep=IS_EN?', ':'、';
  const chips=f.q?[['q',f.q,_t('searchChip',f.q),f.q]]:[];
  Object.entries(FILTERS).forEach(([key,spec])=>{
    const labels=new Map(spec.options());
    const selected=f[key]||[],menu=document.querySelector('[data-menu="'+key+'"]');
    if(!menu)return;
    const text=!selected.length?spec.all:selected.length===1?labels.get(selected[0]):_t('selectedCount',selected.length);
    menu.querySelector('.filter-value').textContent=text;
    menu.querySelector('summary').title=selected.map(v=>labels.get(v)).join(sep)||spec.all;
    menu.classList.toggle('has-selection',selected.length>0);
    selected.forEach(value=>chips.push([key,value,spec.label+(IS_EN?': ':'：')+labels.get(value),labels.get(value)]));
  });
  document.querySelectorAll('[data-filter-count]').forEach(el=>{const key=el.dataset.filterCount;el.textContent=base.filter(d=>matches(d,{...f,[key]:[el.dataset.value]})).length});
  $('#active-filters').hidden=!chips.length;$('#active-filters').innerHTML=chips.map(([key,value,label,display])=>'<button type="button" data-clear="'+key+'" data-value="'+esc(value)+'" aria-label="'+esc(_t('removeFilter',label))+'">'+esc(display)+'<span aria-hidden="true">×</span></button>').join('');
  document.querySelectorAll('[data-layout]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.layout===layout)));
  $('#cards').classList.toggle('list-layout',!['cards','year'].includes(layout));$('#cards').classList.toggle('timeline-layout',layout==='timeline');$('#cards').classList.toggle('year-layout',layout==='year');$('#sort').closest('label').hidden=['timeline','year'].includes(layout);
}
function titles(){
  if(IS_EN){
    if(view==='home'){
      const p=enPreferences||DEFAULT_EN_PREFERENCES,f=filters();
      const regs=p.regions.length===EN_REGIONS.length?'All destinations':p.regions.map(r=>EN_REGION_LABELS[r]).join(' + ');
      return ['For You',[regs,f.discipline.length===1?DISCIPLINE[f.discipline[0]]:'All disciplines'].filter(Boolean).join(' · ')];
    }
    if(view==='all')return ['International Research Grants & Fellowships','Weekly-verified research grants, postdoctoral fellowships & exchange calls across the UK, Europe, Singapore, North America & Asia-Pacific'];
    if(view==='uk')return ['United Kingdom Grants & Fellowships','Royal Society, UKRI, Wellcome, Leverhulme, British Academy & UK medical academy calls'];
    if(view==='germany')return ['Germany Grants & Fellowships','Humboldt Foundation, DFG, Max Planck, Helmholtz, Fraunhofer, Leibniz & DLR-DAAD calls'];
    if(view==='europe')return ['Europe & EU Research Funding','ERC, MSCA, EMBO, EMBL, CERN, ESA & national European research council programmes'];
    if(view==='singapore')return ['Singapore Grants & Fellowships','National Research Foundation (NRF), A*STAR & MOE research grants and fellowships'];
    if(view==='north-america')return ['North America Grants & Fellowships','NSF, Sloan, Damon Runyon, Life Sciences Research Foundation, Simons & Canada Postdoctoral Research Awards'];
    if(view==='apac-global')return ['Asia-Pacific & Global Fellowships','Japan (JSPS), Hong Kong (HKPFS, RGC), Taiwan (Academia Sinica), HFSP, Branco Weiss & global calls'];
    return ['Saved Opportunities','Your bookmarked opportunities across all destinations'];
  }
  if(view==='home'){
    const p=preferences||DEFAULT_PREFERENCES,f=filters();
    const area=sourceLabel(f)==='境外'?'':p.province?areaLabel(p):'全国性';
    const labels=[f.discipline.length===1?DISCIPLINE[f.discipline[0]]:'全部学科'];
    return ['与我相关',[area,sourceLabel(f),...labels].filter(Boolean).join(' · ')];
  }
  if(view==='national')return ['全国性机会','全国性项目与港澳台机会 · 具体资格见项目详情'];
  if(view==='local')return ['省市机会',areaLabel(preferences)+' · 省级、市级与跨地区联合'];
  if(view==='overseas')return ['境外机会','境外资助与学术交流 · 按国家浏览'];
  if(view==='explore')return ['探索其他地区',explore.province?areaLabel(explore)+' · 临时浏览':Object.keys(AREAS).join('、')];
  return ['我的收藏','已收藏的机会，不受常用地区限制'];
}
function renderDates(rows){
  const next=nextDates(rows,today);
  const other=e=>e.kind==='closing'?countdown(e.date,today,'closing'):e.d.closing?closeLabel(e.d,today):e.d.capped?(IS_EN?'Closes when full':'满额即止'):'';
  $('.next-dates').hidden=!next.length;
  $('#date-cards').innerHTML=next.map(e=>'<a class="date-card" href="#'+esc(e.d.id)+'" data-jump="'+esc(e.d.id)+'"><time datetime="'+e.date+'"><strong>'+(IS_EN?EN_MONTHS_SHORT[Number(e.date.slice(5,7))-1]+' '+Number(e.date.slice(8,10)):e.date.slice(5).replace('-',' / '))+'</strong><span>'+e.date.slice(0,4)+'</span></time><div><h3>'+esc(e.d.name)+'</h3><small><span>'+[e.kind==='opening'?_t('dateKindOpening'):_t('dateKindClosing'),esc(other(e))].filter(Boolean).join(' · ')+'</span> <span>· '+esc(_cat(e.d.category))+'</span></small></div><span class="date-arrow" aria-hidden="true">'+glyph('out')+'</span></a>').join('');
}
// Year planner: the type layers drive the ordinary type filter, counted per programme as the planner shows them.
let yearPrepareOnly=false;
function yearOptions(layerRows,f){
  const items=rhythmItems(layerRows,today).items;
  return {prepareOnly:yearPrepareOnly,layers:Object.keys(TYPE).map(v=>({value:v,label:_cat(v),type:TYPE[v][0],count:items.filter(it=>it.d.category===v).length,on:f.category.includes(v)})).filter(l=>l.count||l.on)};
}
function render(){
  if(today!==shanghaiToday())reschedule();
  syncSidebar();document.body.dataset.mode=view;
  $('#preferences-page').hidden=view!=='settings';$('#browse-page').hidden=view==='settings';
  if(view==='settings')return;
  const base=scopeRows(),f=filters(),sort=$('#sort').value;
  let rows,inScope=()=>true;
  if(IS_EN){
    $('#country-row').hidden=true;$('#filter-toggle').hidden=false;
    rows=base.filter(d=>matches(d,f));
  }else{
    const overseas=view==='overseas',tabs=overseas?countryTabs(base):[];
    if(!overseas||country&&country!=='其他'&&!tabs.includes(country))country='';
    inScope=d=>inCountry(d,country,tabs);
    rows=base.filter(d=>matches(d,f)&&inScope(d));
    renderCountryRow(base.filter(d=>matches(d,f)),tabs,overseas);
  }
  rows.sort((a,b)=>(sort==='category'?_cat(a.category).localeCompare(_cat(b.category),IS_EN?'en':'zh-CN'):0)||PRIORITY[a.status]-PRIORITY[b.status]||(a.nextDate||'9999').localeCompare(b.nextDate||'9999'));
  const expanded=new Set(Array.from(document.querySelectorAll('.card details[open]')).map(el=>el.closest('.card').id));
  const historyOpen=$('.timeline-history')?.open;
  const openSeries=new Set(Array.from(document.querySelectorAll('.rhythm-series[open]')).map(el=>el.dataset.series));
  $('#cards').innerHTML=rows.length?(layout==='timeline'?renderTimeline(rows,today):layout==='year'?renderRhythm(rows,today,undefined,yearOptions(base.filter(d=>matches(d,{...f,category:[]})&&inScope(d)),f)):groupCards(rows)):'';
  document.querySelectorAll('.rhythm-series').forEach(el=>{if(openSeries.has(el.dataset.series))el.open=true});
  const savedDates=view==='saved'?rows.flatMap(d=>icsEvents(d,today,LANG)).length:0;
  if(savedDates)$('#cards').insertAdjacentHTML('afterbegin','<p class="saved-export"><button type="button" class="text-button" data-ics="saved">'+esc(_t('exportSaved',savedDates))+'</button><span>'+esc(_t('exportSavedNote'))+'</span></p>');
  if(historyOpen!==undefined&&$('.timeline-history'))$('.timeline-history').open=historyOpen;
  expanded.forEach(id=>{const el=document.getElementById(id);if(el)el.querySelector('details').open=true});
  const [heading,description]=titles();$('#view-heading').textContent=heading;$('#view-description').textContent=description;
  $('#list-title').textContent=IS_EN?'Opportunity Directory':'机会库';$('#result-count').textContent=_t('resultCount',heading,rows.length);
  $('#empty').hidden=rows.length>0||!data.length;
  if($('#explore-panel')){$('#explore-panel').hidden=view!=='explore';$('#explore-set-home').disabled=!explore.province}
  $('#location-prompt').hidden=IS_EN||!(view==='local'&&!preferences?.province);
  $('#setup-hint').hidden=!!activePrefs()||hintDismissed||(!IS_EN&&view==='local');
  $('#scope-context').textContent=view==='home'?(usingDefaults(f)?_t('scopeDefault'):_t('scopeTemp')):view==='explore'?_t('scopeOtherRegions'):heading;
  $('#restore-defaults').hidden=view!=='home'||!activePrefs()||usingDefaults(f);
  $('#stat-total').textContent=rows.length;
  $('#stat-open').textContent=rows.filter(d=>d.status==='open').length;
  $('#stat-upcoming').textContent=rows.filter(d=>d.status==='upcoming').length;
  $('#stat-closed').textContent=rows.filter(d=>d.status==='closed').length;
  const unverified=rows.filter(d=>d.status==='verify').length;
  $('#stat-unverified').textContent=unverified;
  if(IS_EN){
    $('#coverage-note').hidden=true;
  }else{
    const localArea=view==='explore'?explore:preferences;
    const noCityCoverage=['home','local','explore'].includes(view)&&localArea?.city&&!data.some(d=>d.scope==='city'&&matchesArea(d,localArea));
    $('#coverage-note').hidden=!noCityCoverage;$('#coverage-note').textContent=noCityCoverage?localArea.city+'市级项目正在补充；当前已展示地域条件覆盖该市的省级与跨地区项目。':'';
  }
  syncControls(f,base);renderDates(rows);
}
// The overseas page swaps the filter menus for one row of destination countries.
function renderCountryRow(rows,tabs,show){
  $('#country-row').hidden=!show;$('#filter-toggle').hidden=show;
  if(!show)return;
  $('#filter-fold').hidden=true;$('#filter-toggle').setAttribute('aria-expanded','false');
  const options=[['','全部'],...tabs.map(c=>[c,c]),...(rows.some(d=>inCountry(d,'其他',tabs))||country==='其他'?[['其他','其他']]:[])];
  $('#country-row').innerHTML=options.map(([value,label])=>'<button type="button" data-country="'+esc(value)+'" aria-pressed="'+(country===value)+'">'+esc(label)+'<span>'+rows.filter(d=>inCountry(d,value,tabs)).length+'</span></button>').join('');
}
function renderEnDestRow(rows,tabs,show){
  $('#country-row').hidden=!show;$('#filter-toggle').hidden=false;
  if(!show)return;
  const options=['',...tabs];
  $('#country-row').innerHTML=options.map(value=>'<button type="button" data-country="'+esc(value)+'" aria-pressed="'+(country===value)+'">'+esc(EN_DEST_LABELS[value]||value)+'<span>'+rows.filter(d=>!value||enDestKey(d)===value).length+'</span></button>').join('');
}
function groupCards(rows){
  const groups=[['natural',_t('groupNatural')],['social',_t('groupSocial')],['both',_t('groupBoth')]];
  if(IS_EN){
    return '<section class="region-group">'+groups.map(([key,label])=>{
      const entries=rows.filter(d=>key==='both'?d.disciplines.length>1:d.disciplines.length===1&&d.disciplines[0]===key);
      return entries.length?'<div class="discipline-group"><h4>'+esc(label)+'<span>'+entries.length+'</span></h4><div class="card-grid">'+entries.map(d=>card(d)).join('')+'</div></div>':'';
    }).join('')+'</section>';
  }
  const regions=['国内','国际'];
  return regions.map(region=>{
    const regional=rows.filter(d=>d.region===region);if(!regional.length)return '';
    const hmt=regional.filter(d=>d.scope==='hmt');
    return '<section class="region-group">'+(rows.some(d=>d.region!==region)?'<h3 class="region-heading">'+REGION[region]+'<span>'+regional.length+' 项机会</span></h3>':'')+groups.map(([key,label])=>{
      const entries=regional.filter(d=>d.scope!=='hmt'&&(key==='both'?d.disciplines.length>1:d.disciplines.length===1&&d.disciplines[0]===key));
      return entries.length?'<div class="discipline-group"><h4>'+label+'<span>'+entries.length+'</span></h4><div class="card-grid">'+entries.map(d=>card(d)).join('')+'</div></div>':'';
    }).join('')+(hmt.length?'<div class="discipline-group"><h4>港澳台<span>'+hmt.length+'</span></h4><div class="card-grid">'+hmt.map(d=>card(d)).join('')+'</div></div>':'')+'</section>';
  }).join('');
}
function clearFilters(){country='';$('#filters').reset();$('#sort').value='priority';render()}
function goView(next,{scroll=true}={}){
  if(next==='settings'){openSettings();return}
  if(next==='home'&&!activePrefs()){openSettings();return}
  view=next;country='';
  if(IS_EN){
    if(next==='home')applyDefaults();else Object.keys(FILTERS).forEach(key=>setFilter(key,[]));
  }else{
    // The overseas page has no filter menus, so nothing chosen elsewhere may keep filtering it unseen.
    if(next==='home')applyDefaults();else if(next==='overseas')Object.keys(FILTERS).forEach(key=>setFilter(key,[]));else setFilter('level',[]);
  }
  render();if(scroll)$('#main').scrollIntoView({behavior:'smooth',block:'start'});
}
function provinceOptions(select,first){if(!select)return;select.innerHTML='<option value="">'+first+'</option>'+Object.keys(AREAS).map(p=>'<option value="'+p+'">'+p+'</option>').join('')}
function cityOptions(select,province,city,exploring=false){
  if(!select)return;
  const cities=AREAS[province]||[];
  select.innerHTML='<option value="">'+(!province?'请先选择省份':!cities.length?'全市':exploring?'全省（含各市）':'省级机会 / 其他城市')+'</option>'+cities.map(c=>'<option value="'+c+'">'+c+'</option>').join('');
  select.disabled=!cities.length;select.value=cities.includes(city)?city:'';
}
function readPreferencesForm(){
  if(IS_EN){
    const p={
      regionsVersion:2,
      regions:Array.from(document.querySelectorAll('[data-pref-region]:checked')).map(el=>el.value),
      layout:document.querySelector('[name="pref-layout"]:checked').value
    };
    Object.keys(FILTERS).forEach(key=>p[key]=Array.from(document.querySelectorAll('[data-pref-filter="'+key+'"]:checked')).map(el=>el.value));
    return normalizeEnPreferences(p);
  }
  const p=Object.fromEntries(['province','city'].map(key=>[key,$('#pref-'+key).value]));
  p.layout=document.querySelector('[name="pref-layout"]:checked').value;
  p.coverage=Array.from(document.querySelectorAll('[data-pref-coverage]:checked')).map(el=>el.value);
  p.scopeVersion=2;
  Object.keys(FILTERS).filter(key=>key!=='level').forEach(key=>p[key]=Array.from(document.querySelectorAll('[data-pref-filter="'+key+'"]:checked')).map(el=>el.value));
  return normalizePreferences(p);
}
function updatePreferencePreview(){
  if(IS_EN){
    const p=readPreferencesForm(),layoutNames={timeline:'Timeline',list:'List',cards:'Cards',year:'Year planner'};
    Object.entries(FILTERS).forEach(([key,spec])=>{
      const menu=document.querySelector('[data-pref-menu="'+key+'"]'),labels=new Map(spec.options());
      if(!menu)return;
      menu.querySelector('.filter-value').textContent=!p[key].length?spec.all:p[key].length===1?labels.get(p[key][0]):_t('selectedCount',p[key].length);
      menu.querySelector('summary').title=p[key].map(v=>labels.get(v)).join(', ')||spec.all;
      menu.classList.toggle('has-selection',p[key].length>0);
    });
    const conditions=Object.entries(FILTERS).flatMap(([key,spec])=>p[key].length?[p[key].map(v=>new Map(spec.options()).get(v)).join(' / ')]:[]);
    const regionsText=p.regions.map(r=>EN_REGION_LABELS[r]).join(' + ');
    $('#preference-preview-text').textContent=[regionsText,...conditions,layoutNames[p.layout]].filter(Boolean).join(' · ');
    $('#preferences-form button[type=submit]').disabled=!p.regions.length;
    const count=data.filter(d=>enInView(d,'home',p)&&matches(d,p)).length;
    $('#preference-preview-count').textContent=!p.regions.length?_t('prefSelectAtLeastOne'):!data.length?_t('prefLoading'):count?_t('prefMatches',count):_t('prefNoMatches');
    return;
  }
  const p=readPreferencesForm(),layoutNames={timeline:'时间线',list:'列表',cards:'卡片',year:'年度节奏'};
  Object.entries(FILTERS).filter(([key])=>key!=='level').forEach(([key,spec])=>{
    const menu=document.querySelector('[data-pref-menu="'+key+'"]'),labels=new Map(spec.options());
    menu.querySelector('.filter-value').textContent=!p[key].length?spec.all:p[key].length===1?labels.get(p[key][0]):'已选 '+p[key].length+' 项';
    menu.querySelector('summary').title=p[key].map(v=>labels.get(v)).join('、')||spec.all;
    menu.classList.toggle('has-selection',p[key].length>0);
  });
  const conditions=Object.entries(FILTERS).filter(([key])=>key!=='level').flatMap(([key,spec])=>p[key].length?[p[key].map(v=>new Map(spec.options()).get(v)).join(' / ')]:[]);
  $('#pref-province').disabled=false;
  $('#pref-city').disabled=!AREAS[p.province]?.length;
  const coverage=[p.coverage.includes('national')?'全国性':'',p.province?(['北京','上海'].includes(p.province)?p.province+'市':p.province+'省级'):'',p.city?p.city+'市级':'',p.coverage.includes('overseas')?'境外':''].filter(Boolean);
  $('#preference-preview-text').textContent=[coverage.join(' + '),...conditions,layoutNames[p.layout]].filter(Boolean).join(' · ');
  $('#preferences-form button[type=submit]').disabled=!p.level.length;
  const count=data.filter(d=>inView(d,'home',p,{})&&matches(d,p)).length;
  $('#preference-preview-count').textContent=!p.level.length?'请选择全国性、境外或一个省市。':!data.length?'正在载入机会…':count?'当前收录中匹配 '+count+' 项机会。':'当前暂无匹配机会，可减少筛选条件。';
  $('#pref-geography-hint').textContent=!p.province?'可选择省市，将当地机会加入关注范围。':p.city?'同时关注 '+p.province+'省级、'+p.city+'市级及覆盖该市的联合项目。':'同时关注 '+p.province+'省级 / 直辖市及覆盖该地区的联合项目。';
}
function fillPreferences(value){
  if(IS_EN){
    const p=normalizeEnPreferences(value)||DEFAULT_EN_PREFERENCES;
    document.querySelectorAll('[name="pref-layout"]').forEach(el=>el.checked=el.value===p.layout);
    document.querySelectorAll('[data-pref-region]').forEach(el=>el.checked=p.regions.includes(el.value));
    Object.keys(FILTERS).forEach(key=>document.querySelectorAll('[data-pref-filter="'+key+'"]').forEach(el=>el.checked=(p[key]||[]).includes(el.value)));
    updatePreferencePreview();
    return;
  }
  const p=normalizePreferences(value);
  $('#pref-province').value=p.province;
  document.querySelectorAll('[name="pref-layout"]').forEach(el=>el.checked=el.value===p.layout);
  document.querySelectorAll('[data-pref-coverage]').forEach(el=>el.checked=p.coverage.includes(el.value));
  cityOptions($('#pref-city'),p.province,p.city);
  Object.keys(FILTERS).forEach(key=>document.querySelectorAll('[data-pref-filter="'+key+'"]').forEach(el=>el.checked=p[key].includes(el.value)));
  updatePreferencePreview();
}
$('#preference-menus').innerHTML=Object.entries(FILTERS).filter(([key])=>key!=='level').map(([key,spec])=>filterMenuMarkup(key,spec,true)).join('');
function openSettings(draft){
  if(view!=='settings')previousView=view;
  view='settings';fillPreferences(draft||activePrefs()||defaultPrefs());$('#preferences-cancel').hidden=false;
  render();$('#main').scrollIntoView({behavior:'smooth',block:'start'});
}
if(!IS_EN){
  provinceOptions($('#pref-province'),'不设置地区');
  provinceOptions($('#explore-province'),'全部已收录省市');
  cityOptions($('#explore-city'),'','',true);
}
fillPreferences(activePrefs()||defaultPrefs());$('#preferences-cancel').hidden=!activePrefs();
if($('#pref-province'))$('#pref-province').addEventListener('change',()=>{cityOptions($('#pref-city'),$('#pref-province').value,'');updatePreferencePreview()});
$('#preferences-form').addEventListener('change',updatePreferencePreview);
$('#preferences-form').addEventListener('submit',e=>{
  e.preventDefault();
  if(IS_EN)enPreferences=readPreferencesForm();else preferences=readPreferencesForm();
  persist();goView('home',{scroll:false});$('#cards').scrollIntoView({behavior:'smooth',block:'start'});toast(_t('prefsSavedToast'));
});
$('#preferences-cancel').addEventListener('click',()=>{view=previousView==='settings'?(IS_EN?'all':'home'):previousView;render();$('#main').scrollIntoView({behavior:'smooth',block:'start'})});
$('#edit-preferences').addEventListener('click',()=>openSettings());
document.querySelectorAll('[data-open-settings]').forEach(b=>b.addEventListener('click',()=>openSettings()));
if($('#explore-province'))$('#explore-province').addEventListener('change',()=>{explore.province=$('#explore-province').value;explore.city='';cityOptions($('#explore-city'),explore.province,'',true);render()});
if($('#explore-city'))$('#explore-city').addEventListener('change',()=>{explore.city=$('#explore-city').value;render()});
if($('#explore-set-home'))$('#explore-set-home').addEventListener('click',()=>{if(explore.province)openSettings({...preferences||DEFAULT_PREFERENCES,...explore})});
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>goView(b.dataset.view)));
if($('#nav-toggle'))$('#nav-toggle').addEventListener('click',()=>{const open=$('#nav-toggle').getAttribute('aria-expanded')!=='true';$('#nav-toggle').setAttribute('aria-expanded',String(open));$('#nav-toggle').setAttribute('aria-label',open?_t('collapseRelated'):_t('expandRelated'));$('#opportunity-subnav').hidden=!open});
document.querySelectorAll('[data-layout]').forEach(b=>b.addEventListener('click',()=>{layout=b.dataset.layout;render()}));
$('#cards').addEventListener('click',e=>{
  const b=e.target.closest('[data-rhythm-type]');if(!b)return;
  const v=b.dataset.rhythmType,selected=filters().category;
  setFilter('category',selected.includes(v)?selected.filter(x=>x!==v):[...selected,v]);render();
  Array.from(document.querySelectorAll('[data-rhythm-type]')).find(el=>el.dataset.rhythmType===v)?.focus();
});
$('#cards').addEventListener('change',e=>{if(!e.target.matches('[data-rhythm-prepare]'))return;yearPrepareOnly=e.target.checked;render();$('[data-rhythm-prepare]')?.focus()});
$('#filters').addEventListener('submit',e=>e.preventDefault());$('#filters').addEventListener('input',e=>{if(e.target.id==='search')render()});$('#filters').addEventListener('change',render);$('#sort').addEventListener('change',render);
$('#restore-defaults').addEventListener('click',()=>{applyDefaults();render()});
$('#reset').addEventListener('click',clearFilters);$('#empty-reset').addEventListener('click',clearFilters);
$('#active-filters').addEventListener('click',e=>{const b=e.target.closest('[data-clear]');if(!b)return;const key=b.dataset.clear;if(key==='q')$('#search').value='';else setFilter(key,filters()[key].filter(v=>v!==b.dataset.value));render()});
// A click anywhere on a card's overview opens or closes its details, not only the small
// "details" control. Left alone: links and buttons (they do their own thing), the native
// summary (the browser toggles it), the opened details text, and a drag that selected text,
// so a programme name can still be copied.
function downloadIcs(text,filename){
  const url=URL.createObjectURL(new Blob([text],{type:'text/calendar;charset=utf-8'})),a=document.createElement('a');
  a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function cardToToggle(target,selectedText){
  if(!target||typeof target.closest!=='function')return null;
  if(String(selectedText||'').trim())return null;
  if(target.closest('a,button,summary,input,select,textarea,label,.details-content'))return null;
  return target.closest('.card');
}
$('#cards').addEventListener('click',e=>{
  if(e.target.closest('[data-past-jump]')){const history=$('.timeline-history');history.open=true;history.scrollIntoView({behavior:'smooth',block:'start'});return}
  const ics=e.target.closest('[data-ics]');
  if(ics){
    const all=ics.dataset.ics==='saved',picked=all?data.filter(d=>saved.includes(d.id)):data.filter(d=>d.id===ics.dataset.ics);
    const name=all?(IS_EN?'SciGrant Radar — Saved':'科研基金雷达 · 我的收藏'):picked[0].name;
    downloadIcs(icsCalendar(picked.flatMap(d=>icsEvents(d,today,LANG)),{lang:LANG,stamp:new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z'),name,desc:IS_EN?'SciGrant Radar':'科研基金雷达',remind:true}),(all?'scigrantradar-saved':picked[0].id)+'.ics');
    return;
  }
  const share=e.target.closest('[data-share]');
  if(share){
    const d=data.find(x=>x.id===share.dataset.share),hash=shareHash(d.id),gp=grantPath(d.id),basePath=location.pathname.replace(/index\.html$/,'').replace(/\/?$/,'/'),url=gp.startsWith('/')?location.origin+gp:location.origin+basePath+gp;
    // The same on every device: the name, dates and canonical link are copied together, ready to paste.
    copyText(shareSummary(d)+'\n'+url).then(()=>toast(_t('copySuccessToast')),()=>{history.replaceState(null,'',hash);toast(_t('copyFallbackToast'))});
    return;
  }
  const echo=e.target.closest('[data-echo]');if(echo){e.preventDefault();const c=document.getElementById(echo.dataset.echo);if(c){c.scrollIntoView({behavior:'smooth',block:'center'});c.classList.add('is-flash');setTimeout(()=>c.classList.remove('is-flash'),1800)}return}
  const b=e.target.closest('[data-save]');
  // e.detail>1 is the second click of a double-click: the first one already toggled the card.
  if(!b){if(e.detail>1)return;const card=cardToToggle(e.target,typeof getSelection==='function'?String(getSelection()):'');const more=card&&card.querySelector('details');if(more)more.open=!more.open;return}
  const id=b.dataset.save;
  if(saved.includes(id)){saved=saved.filter(x=>x!==id);toast(_t('unsavedToast'))}else{saved.push(id);toast(_t('savedToast'))}persist();
  if(view==='saved')render();else{document.querySelectorAll('[data-save]').forEach(button=>{if(button.dataset.save!==id)return;button.textContent=saved.includes(id)?'★':'☆';button.setAttribute('aria-pressed',String(saved.includes(id)));button.setAttribute('aria-label',(saved.includes(id)?_t('unsave'):_t('save'))+(IS_EN?': ':'：')+data.find(d=>d.id===id).name)});syncSidebar()}
});
$('#date-cards').addEventListener('click',e=>{const a=e.target.closest('[data-jump]');if(!a)return;e.preventDefault();const c=document.querySelector('[data-opportunity="'+a.dataset.jump+'"]');if(c){c.querySelector('details').open=true;c.closest('.timeline-history')?.setAttribute('open','');c.scrollIntoView({behavior:'smooth',block:'center'})}});
document.querySelectorAll('[data-check]').forEach(el=>{el.checked=!!checks[el.dataset.check];el.addEventListener('change',()=>{checks[el.dataset.check]=el.checked;persist()})});
document.querySelectorAll('.sidebar a[href="#method"]').forEach(a=>a.addEventListener('click',()=>{if(view==='settings'){view=activePrefs()?'home':(IS_EN?'all':'national');render()}}));
buildFilterMenus();applyDefaults();if(!activePrefs())Object.keys(FILTERS).forEach(key=>setFilter(key,[]));render();
const recordsLoaded=(IS_EN
  ?Promise.all([
    fetch('/data/opportunities.json').then(r=>{if(!r.ok)throw Error('Data unavailable');return r.json()}),
    fetch('/data/i18n/en.json').then(r=>{if(!r.ok)throw Error('Translations unavailable');return r.json()})
  ]).then(([rows,dict])=>rows.filter(d=>Object.hasOwn(dict,d.id)).map(d=>localizeRecord(d,dict,'en')))
  :fetch('data/opportunities.json').then(r=>{if(!r.ok)throw Error('Data unavailable');return r.json()})
).then(rows=>{
  stored=rows;reschedule();buildFilterMenus();updatePreferencePreview();render();openShared();
}).catch(()=>{$('#load-error').hidden=false;$('#result-count').textContent=_t('loadErrorCount')});

// In-app browsers often have no clipboard API, or refuse it, so fall back to copying from a hidden field.
function copyText(text){
  const viaField=()=>{
    const field=document.createElement('textarea');field.value=text;field.readOnly=true;field.style.cssText='position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(field);field.select();field.setSelectionRange(0,text.length);
    let copied=false;try{copied=document.execCommand('copy')}catch{}
    field.remove();return copied?Promise.resolve():Promise.reject();
  };
  return navigator.clipboard?navigator.clipboard.writeText(text).catch(viaField):viaField();
}
// Opens the opportunity named in a share link, in a view that lists it for every visitor.
const SITE_TITLE=document.title;
function openShared(){
  const id=sharedId(location.hash),d=id&&data.find(x=>x.id===id);
  // The tab, a bookmark and a forwarded page all name the opportunity rather than only the site.
  document.title=d?d.name+' · '+SITE_TITLE:SITE_TITLE;
  if(!d)return;
  view=viewForRecord(d);explore.province='';explore.city='';
  if($('#explore-province'))$('#explore-province').value='';
  if($('#explore-city'))cityOptions($('#explore-city'),'','',true);
  country='';$('#filters').reset();render();
  const el=document.querySelector('[data-opportunity="'+CSS.escape(id)+'"]');
  if(!el)return;
  el.querySelector('details').open=true;el.closest('.timeline-history')?.setAttribute('open','');
  el.scrollIntoView({behavior:'instant',block:'start'});
}
window.addEventListener('hashchange',openShared);
// The filter menus start folded at every width so the first opportunities sit higher; the toggle beside the search opens them.
$('#filter-toggle').addEventListener('click',e=>{const fold=$('#filter-fold');fold.hidden=!fold.hidden;e.currentTarget.setAttribute('aria-expanded',String(!fold.hidden))});
$('#country-row').addEventListener('click',e=>{const b=e.target.closest('[data-country]');if(!b)return;country=b.dataset.country;render()});
$('#setup-hint-dismiss').addEventListener('click',()=>{hintDismissed=true;try{localStorage.setItem(HINT_KEY,'1')}catch{}render()});

const backToTop=$('#back-to-top');
function syncBackToTop(){backToTop.hidden=window.scrollY<360}
window.addEventListener('scroll',syncBackToTop,{passive:true});
backToTop.addEventListener('click',()=>{
  window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  $('.brand').focus({preventScroll:true});
});
syncBackToTop();

$('#filter-menus').addEventListener('click',e=>{
  const reset=e.target.closest('[data-filter-reset]');
  if(reset){setFilter(reset.dataset.filterReset,[]);render();return}
  const summary=e.target.closest('summary');
  if(summary)document.querySelectorAll('.filter-menu[open]').forEach(menu=>{if(menu!==summary.parentElement)menu.open=false});
});
document.addEventListener('click',e=>{if(!e.target.closest('.filter-menu'))document.querySelectorAll('.filter-menu[open]').forEach(menu=>menu.open=false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const menu=document.querySelector('.filter-menu[open]');if(menu){menu.open=false;menu.querySelector('summary').focus()}}});

$('#preferences-form').addEventListener('click',e=>{
  const reset=e.target.closest('[data-pref-reset]');
  if(reset){document.querySelectorAll('[data-pref-filter="'+reset.dataset.prefReset+'"]').forEach(el=>el.checked=false);updatePreferencePreview();return}
  const summary=e.target.closest('summary');
  if(summary)document.querySelectorAll('.filter-menu[open]').forEach(menu=>{if(menu!==summary.parentElement)menu.open=false});
});

// The build writes a short summary of the log; without a build (local preview) the full log is read instead.
const dataFile=name=>fetch((IS_EN?'/':'')+name).then(r=>{if(!r.ok)throw Error('Unavailable');return r.json()});
if(!IS_EN)recordsLoaded.then(()=>dataFile('data/guides-index.json')).then(map=>{if(map&&typeof map==='object'&&Object.keys(map).length){guidesBySeries=map;render()}}).catch(()=>{});
recordsLoaded.then(()=>dataFile('data/update-summary.json').catch(()=>dataFile('data/update-log.json'))).then(log=>{
 const fmt=t=>new Date(t).toLocaleString(IS_EN?'en-GB':'zh-CN',{timeZone:IS_EN?'UTC':'Asia/Shanghai',hour12:false});
 const runs=(Array.isArray(log.runs)?log.runs:[]).map(runSummary);
 const checked=runs.find(run=>run.kind==='research'&&run.sourcesChecked>0);
 const last=checked?checked.at:null;
 const sidebarDate=last?new Date(last).toLocaleDateString('en-CA',{timeZone:'Asia/Shanghai'}):null;
 const tzLabel=IS_EN?' UTC':_t('tzSuffix');
 $('#sidebar-last-update').textContent=_t('lastUpdatePrefix')+(sidebarDate||'2026-11-10');
 $('#sidebar-last-update').title=last?fmt(last)+tzLabel:'2026-11-10';
 $('#data-update-status').textContent=_t('updateStatusPrefix')+(last?_t('lastCheckedPrefix')+fmt(last)+(IS_EN?' UTC':''):_t('noRoutineCheck'));
 // The footer lists only the latest runs, one line each; the full record is on the about page.
 const typeLabel={initialize:'runInit',correction:'runCorrection',routine:'runRoutine',additions:'runAdditions'};
 const day=run=>{const [y,m,d]=String(run.date).split('-').map(Number);const thisYear=y===new Date().getFullYear();return IS_EN?new Date(Date.UTC(y,m-1,d)).toLocaleDateString('en-GB',{day:'numeric',month:'short',...(thisYear?{}:{year:'numeric'}),timeZone:'UTC'}):(thisYear?'':y+'年')+m+'月'+d+'日'};
 const headline=run=>run.type==='routine'&&!run.title?_t('runRoutineTitle',run.sourcesChecked,run.sourcesTried):run.type==='initialize'?_t('runInitTitle'):IS_EN?'':run.title||run.gist;
 const counts=run=>[run.added?_t('runAdded',run.added):'',run.updated?_t('runUpdated',run.updated):''].filter(Boolean).join(' · ')||(run.type==='routine'?_t('runNoChange'):'');
 $('#update-log-content').innerHTML=runs.length?'<ol class="update-log-list">'+runs.slice(0,8).map(run=>'<li><time datetime="'+esc(run.date)+'">'+esc(day(run))+'</time><span class="run-type">'+esc(_t(typeLabel[run.type]))+'</span><span class="run-title">'+esc(headline(run))+'</span><span class="run-count">'+esc(counts(run))+'</span></li>').join('')+'</ol>':_t('noUpdateLog');
}).catch(()=>{$('#sidebar-last-update').textContent=_t('lastUpdatePrefix')+'2026-11-10';$('#data-update-status').textContent=_t('updateUnavailable');$('#update-log-content').textContent=_t('updateReadError');});
