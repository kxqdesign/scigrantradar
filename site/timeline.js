// Each opportunity gets one full card, at its next date. An opening still ahead also leaves a one-line echo at its deadline.
function timelineEvents(rows){
  const events=[],undated=[];
  for(const d of rows){
    const ahead=d.phase==='upcoming'&&d.opening;
    if(ahead)events.push({d,date:d.opening,kind:'opening',primary:true});
    if(d.closing)events.push({d,date:d.closing,kind:'closing',primary:!ahead});
    if(!ahead&&!d.closing)undated.push(d);
  }
  const order=e=>e.kind==='closing'?0:1;
  events.sort((a,b)=>a.date.localeCompare(b.date)||order(a)-order(b)||a.d.name.localeCompare(b.d.name,'zh-CN'));
  return {events,undated};
}
function nextDates(rows,today){
  return timelineEvents(rows).events.filter(e=>e.primary&&e.date>=today&&['open','upcoming'].includes(e.d.status)).slice(0,3);
}
// The date column already names this node's date, so the card line says how far off it is and what the other end is.
function nodeLine(e,today,lang){
  const d=e.d,l=_lang(lang),en=l==='en';
  if(e.kind==='opening'){
    if(en)return 'Opens '+countdown(d.opening,today,'opening',l)+(d.closing?' · '+safeText(closeLabel(d,today,l))+' · '+dayGap(d.opening,d.closing)+'-day window':d.capped?' · Closes when full':'');
    return countdown(d.opening,today,'opening')+'开放'+(d.closing?' · '+safeText(closeLabel(d,today))+' · 窗口 '+dayGap(d.opening,d.closing)+' 天':d.capped?' · 满额即止':'');
  }
  if(d.phase==='closed')return d.opening?safeText(windowLabel(d,today,l)):'';
  if(d.phase==='verify')return en?'Date to be verified':'日期待核实';
  const days=dayGap(today,d.closing);
  if(en){
    const left=days===0?'Closes today':days>COUNT_DAYS?'Closes '+countdown(d.closing,today,'closing',l):countdown(d.closing,today,'closing',l);
    return '<span'+(d.phase==='soon'?' class="date-urgent"':'')+'>'+left+'</span>'+(d.opening?' · Opened '+dayLabel(d.opening,today,l):d.phase==='upcoming'?' · Opening TBA':'');
  }
  const left=countdown(d.closing,today,'closing')+(days===0||days>COUNT_DAYS?'截止':'');
  return '<span'+(d.phase==='soon'?' class="date-urgent"':'')+'>'+left+'</span>'+(d.opening?' · '+dayLabel(d.opening,today)+' 已开放':d.phase==='upcoming'?' · 开放日待公布':'');
}
function renderTimeline(rows,today,lang){
  const l=_lang(lang),en=l==='en';
  const {events,undated}=timelineEvents(rows);
  const isPast=e=>e.date<today||e.d.phase==='closed';
  const future=events.filter(e=>!isPast(e)),past=events.filter(isPast);
  const enMonthsFull=['January','February','March','April','May','June','July','August','September','October','November','December'];
  const monthName=date=>en?enMonthsFull[Number(date.slice(5,7))-1]+' '+date.slice(0,4):date.slice(0,4)+'年'+Number(date.slice(5,7))+'月';
  const nodeCountLabel=n=>en?n+(n===1?' milestone':' milestones'):n+' 个节点';
  const itemCountLabel=n=>en?n+(n===1?' opportunity':' opportunities'):n+' 项机会';
  const echo=d=>'<p class="timeline-echo"><a href="#'+safeText(d.id)+'" data-echo="'+safeText(d.id)+'" title="'+(en?'Jump to full opportunity card':'跳到这项机会的完整卡片')+'">'+safeText(d.name)+'</a><span>'+(en?'Opens '+dayLabel(d.opening,today,l):dayLabel(d.opening,today)+' 开放')+' <span aria-hidden="true">↑</span></span></p>';
  const entry=e=>'<div class="timeline-event'+(e.primary?'':' is-echo')+(e.primary&&e.kind==='closing'&&e.d.phase==='soon'?' is-urgent':'')+'"><div class="timeline-date"><time datetime="'+e.date+'">'+(en?_enMonths[Number(e.date.slice(5,7))-1]+' '+Number(e.date.slice(8,10)):Number(e.date.slice(5,7))+' / '+Number(e.date.slice(8,10)))+'</time><span class="event-kind '+e.kind+'">'+(e.kind==='opening'?(en?'Opens':'开放'):(en?'Closes':'截止'))+'</span></div>'+(e.primary?card(e.d,nodeLine(e,today,l)):echo(e.d))+'</div>';
  function months(items,prefix){
    return [...new Set(items.map(e=>e.date.slice(0,7)))].map(month=>{
      const entries=items.filter(e=>e.date.startsWith(month));
      return '<section class="timeline-month" id="'+prefix+month+'"><h3>'+monthName(month)+'<span>'+nodeCountLabel(entries.length)+'</span></h3><div class="timeline-track">'+entries.map(entry).join('')+'</div></section>';
    }).join('');
  }
  const monthLinks=[...new Set(future.map(e=>e.date.slice(0,7)))].map(m=>'<a href="#timeline-'+m+'">'+monthName(m)+'</a>').join('');
  const undatedGroups=[
    {label:en?'Limited quota · Closes when full':'名额有限 · 满额即止',items:undated.filter(d=>d.status==='open'&&d.capped)},
    {label:en?'Rolling applications':'滚动申请',items:undated.filter(d=>d.status==='open'&&!d.capped)},
    {label:en?'Dates to be verified':'日期待核实',items:undated.filter(d=>!['open','closed'].includes(d.status))},
    {label:en?'Closed · Next round TBA':'已截止 · 日期待补充',items:undated.filter(d=>d.status==='closed')}
  ].filter(g=>g.items.length);
  return '<div class="timeline-toolbar"><span>'+(en?'Sorted chronologically':'按日期先后排列')+'</span><nav aria-label="'+(en?'Jump to month':'跳转到月份')+'">'+monthLinks+(past.length?'<button type="button" data-past-jump>'+(en?'Past dates':'已过日期')+' · '+past.length+'</button>':'')+(undated.length?'<a href="#timeline-undated">'+(en?'No fixed date':'无固定日期')+' · '+undated.length+'</a>':'')+'</nav></div>'+
    (future.length?'<p class="timeline-today"><span>'+(en?'Today · '+_enMonths[Number(today.slice(5,7))-1]+' '+Number(today.slice(8,10)):'今天 · '+Number(today.slice(5,7))+'月'+Number(today.slice(8,10))+'日')+'</span></p>'+months(future,'timeline-'):'<p class="timeline-no-future">'+(en?'No upcoming confirmed dates under the current filters.':'当前筛选下暂无接下来的已确定日期。')+'</p>')+
    (undated.length?'<div id="timeline-undated">'+undatedGroups.map(g=>'<section class="timeline-undated"><h3>'+g.label+'<span>'+itemCountLabel(g.items.length)+'</span></h3><div class="timeline-undated-grid">'+g.items.map(d=>card(d)).join('')+'</div></section>').join('')+'</div>':'')+
    (past.length?'<details class="timeline-history" open><summary>'+(en?'Past dates':'已过日期')+' <span>'+nodeCountLabel(past.length)+'</span></summary>'+months(past,'history-')+'</details>':'');
}

// Year-planning view. Each programme appears once, at the month of its latest round's date. A past round's dates are
// shown as history for planning, never as next year's date: the record still says what the official notice confirmed.
const RHYTHM_MONTHS_EN=['January','February','March','April','May','June','July','August','September','October','November','December'];
function programmeKey(id){return String(id).replace(/-20\d\d(?:-20\d\d)?(?=-|$)/g,'')}
// "建议提前 2–3 个月" → 3; "建议提前 6–8 周" → 2. Without a stated lead time, two months.
function leadMonths(prep){
  const m=String(prep||'').match(/(\d+)\s*(?:[–-]\s*(\d+))?\s*(周|个月|weeks?|months?)/i);
  if(!m)return 2;
  const n=Number(m[2]||m[1]);
  return /周|week/i.test(m[3])?Math.max(1,Math.ceil(n/4.3)):Math.max(1,n);
}
function rhythmItems(rows,today){
  const dateOf=d=>d.closing||d.opening;
  const live=d=>['open','upcoming'].includes(d.status)&&dateOf(d)>=today;
  // A round still ahead wins (the nearest one); otherwise the most recent past round.
  const better=(a,b)=>live(a)!==live(b)?live(a):live(a)?dateOf(a)<dateOf(b):dateOf(a)>dateOf(b);
  const pick=new Map(),undated=[];
  for(const d of rows){
    if(!dateOf(d)){undated.push(d);continue}
    const k=programmeKey(d.id),prev=pick.get(k);
    if(!prev||better(d,prev))pick.set(k,d);
  }
  const current=Number(today.slice(5,7));
  const items=[...pick.values()].map(d=>{
    const date=dateOf(d),month=Number(date.slice(5,7)),confirmed=live(d);
    const ahead=(month-current+12)%12,lead=leadMonths(d.prep);
    // Worth starting now: the month falls within the lead time, and this month's date has not already passed.
    const prepare=ahead>0?ahead<=lead:confirmed;
    return {d,date,kind:d.closing?'closing':'opening',month,ahead,confirmed,lead,prepare};
  });
  return {items,undated};
}
function rhythmDateText(it,today,en){
  const d=it.d,md=date=>en?_enMonths[Number(date.slice(5,7))-1]+' '+Number(date.slice(8,10)):Number(date.slice(5,7))+'/'+Number(date.slice(8,10));
  if(it.confirmed){
    const close=d.closing?(en?'closes '+dayLabel(d.closing,today,'en'):dayLabel(d.closing,today)+' 截止'):'';
    const open=d.opening&&d.opening>=today?(en?'opens '+dayLabel(d.opening,today,'en'):dayLabel(d.opening,today)+' 开放'):'';
    const text=[open,close].filter(Boolean).join(en?', ':' · ');
    return en?'Confirmed: '+text:'本轮已公布：'+text;
  }
  const year=it.date.slice(0,4),both=d.opening&&d.closing;
  const span=both?md(d.opening)+' – '+md(d.closing):md(it.date);
  const verb=both?(en?'window':'开放'):it.kind==='closing'?(en?'closed':'截止'):(en?'opened':'开放');
  return en?'Last round '+verb+' '+span+' ('+year+' round, for planning)':'往年 '+span+' '+verb+'（参考 '+year+' 轮）';
}
function renderRhythm(rows,today,lang){
  const en=_lang(lang)==='en',{items,undated}=rhythmItems(rows,today),current=Number(today.slice(5,7));
  const href=d=>(en?'/en':'')+'/grant/'+encodeURIComponent(d.id)+'/';
  const typeOf=d=>typeof TYPE!=='undefined'&&TYPE[d.category]?TYPE[d.category][0]:'fund';
  const typeName=d=>typeof _cat==='function'?_cat(d.category):d.category;
  const order=(a,b)=>a.date.slice(5).localeCompare(b.date.slice(5))||a.d.name.localeCompare(b.d.name,en?'en':'zh-CN');
  const yearOrder=Array.from({length:12},(_,i)=>(current-1+i)%12+1);
  const item=it=>'<li class="rhythm-item'+(it.confirmed?' is-confirmed':'')+'" data-type="'+safeText(typeOf(it.d))+'">'+
    '<a href="'+href(it.d)+'">'+safeText(it.d.name)+'</a>'+
    '<span class="rhythm-meta"><span class="rhythm-type">'+safeText(typeName(it.d))+'</span>'+safeText(rhythmDateText(it,today,en))+'</span>'+
    (it.prepare?'<span class="rhythm-prepare">'+(en?'Start preparing now':'建议现在开始准备')+(it.d.prep?' · '+safeText(it.d.prep):'')+'</span>':'')+'</li>';
  const prepare=items.filter(it=>it.prepare).sort((a,b)=>a.ahead-b.ahead||order(a,b));
  const months=yearOrder.map((m,i)=>{
    const list=items.filter(it=>it.month===m).sort(order);
    const when=i===0?(en?'This month':'本月'):(en?'in '+i+(i===1?' month':' months'):i+' 个月后');
    const count=en?list.length+(list.length===1?' programme':' programmes'):list.length+' 项';
    return '<section class="rhythm-month'+(i===0?' is-current':'')+'" id="rhythm-'+m+'"><h3>'+(en?RHYTHM_MONTHS_EN[m-1]:m+'月')+'<span>'+when+' · '+count+'</span></h3>'+
      (list.length?'<ul class="rhythm-list">'+list.map(item).join('')+'</ul>':'<p class="rhythm-empty">'+(en?'No dated rounds under the current filters.':'当前筛选下这个月没有轮次。')+'</p>')+'</section>';
  }).join('');
  const jump=yearOrder.map(m=>{const n=items.filter(it=>it.month===m).length;return '<a href="#rhythm-'+m+'"'+(n?'':' class="is-empty"')+'>'+(en?_enMonths[m-1]:m+'月')+'<span>'+n+'</span></a>'}).join('');
  return '<div class="rhythm-intro"><p>'+(en
      ?'Each programme appears once, in the month of its latest round. Past rounds are shown for planning only: they are not next year’s dates, which are added once the official notice is published.'
      :'每个项目只出现一次，放在最近一轮所在的月份。已截止项目显示的是往年日期，仅供提前规划，不代表下一轮日期；新一轮以官方通知为准，公布后再更新。')+'</p>'+
    '<nav class="rhythm-jump" aria-label="'+(en?'Jump to month':'跳转到月份')+'">'+jump+'</nav></div>'+
    (prepare.length?'<section class="rhythm-now"><h3>'+(en?'Start preparing now':'现在该准备的')+'<span>'+(en?prepare.length+' within their usual lead time':prepare.length+' 项已进入建议准备期')+'</span></h3><ul class="rhythm-list">'+prepare.map(item).join('')+'</ul></section>':'')+
    '<div class="rhythm-year">'+months+'</div>'+
    (undated.length?'<p class="rhythm-undated">'+(en?undated.length+' more without a fixed or verified date: see the list layout.':'另有 '+undated.length+' 项没有固定或已核实的日期，可在列表中查看。')+'</p>':'');
}
