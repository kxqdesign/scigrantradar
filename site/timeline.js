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

// Year-planning view, for programmes that come back on a regular cycle (`cycle: recurring`): a one-off special or an
// irregular call would otherwise sit on next year's axis as if it were expected again. Each programme appears once, at the month of its latest round's date. A past round's dates are
// shown as history for planning, never as next year's date: the record still says what the official notice confirmed.
const RHYTHM_MONTHS_EN=['January','February','March','April','May','June','July','August','September','October','November','December'];
function programmeKey(id){return String(id).replace(/-20\d\d(?:-20\d\d)?(?=-|$)/g,'')}
// "建议提前 2–3 个月" → 3; "建议提前 6–8 周" → 2; a few days → 1. Without a stated lead time, two months.
function leadMonths(prep){
  const m=String(prep||'').match(/(\d+)\s*(?:[–-]\s*(\d+))?\s*(天|周|个月|days?|weeks?|months?)/i);
  if(!m)return 2;
  const n=Number(m[2]||m[1]);
  if(/天|day/i.test(m[3]))return 1;
  return /周|week/i.test(m[3])?Math.max(1,Math.ceil(n/4.3)):Math.max(1,n);
}
function rhythmItems(rows,today){
  const dateOf=d=>d.closing||d.opening;
  const live=d=>['open','upcoming'].includes(d.status)&&dateOf(d)>=today;
  // A round still ahead wins (the nearest one); otherwise the most recent past round.
  const better=(a,b)=>live(a)!==live(b)?live(a):live(a)?dateOf(a)<dateOf(b):dateOf(a)>dateOf(b);
  const pick=new Map(),undated=[],skipped=[];
  for(const d of rows){
    if(d.cycle!=='recurring'){skipped.push(d);continue}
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
  return {items,undated,skipped};
}
// Short lead time for one row: "建议提前 2–3 个月" → "提前 2–3 个月", "Start 6–8 weeks ahead" → "6–8 wk ahead".
// Advice that names no span ("建议立即联系…") gives nothing here; the full sentence stays on the detail page and in the hover text.
function leadShort(prep,en){
  const m=String(prep||'').match(/(\d+(?:\s*[–-]\s*\d+)?\+?)\s*(天|周|个月|days?|weeks?|months?)(\s*以上)?/i);
  if(!m)return '';
  const n=m[1].replace(/\s+/g,'')+(m[3]&&!m[1].endsWith('+')?'+':''),u=m[2].toLowerCase();
  const unit=/天|day/.test(u)?(en?' d':' 天'):/周|week/.test(u)?(en?' wk':' 周'):(en?' mo':' 个月');
  return en?n+unit+' ahead':'提前 '+n+unit;
}
// Programmes of one family that land in the same month fold into one row: "国家公派 · …", or a leading acronym such as MSCA.
function seriesName(name,en){
  const s=String(name),i=s.indexOf(' · '),lead=i>0?s.slice(0,i).trim():'',m=s.match(/^[A-Z][A-Z&-]{2,}(?=\s)/),acronym=m?m[0]:'';
  return en?acronym||lead:lead||acronym;
}
function rhythmDateText(it,today,en){
  const d=it.d,md=date=>en?_enMonths[Number(date.slice(5,7))-1]+' '+Number(date.slice(8,10)):Number(date.slice(5,7))+'/'+Number(date.slice(8,10));
  if(it.confirmed){
    const close=d.closing?(en?'closes '+dayLabel(d.closing,today,'en'):dayLabel(d.closing,today)+' 截止'):'';
    const open=d.opening&&d.opening>=today?(en?'opens '+dayLabel(d.opening,today,'en'):dayLabel(d.opening,today)+' 开放'):'';
    return [open,close].filter(Boolean).join(' · ');
  }
  const both=d.opening&&d.closing,span=both?md(d.opening)+' – '+md(d.closing):md(it.date);
  const verb=both?(en?'window':'开放'):it.kind==='closing'?(en?'closed':'截止'):(en?'opened':'开放');
  return '~'+span+' '+verb;
}
// Where a date sits on the twelve-month axis, as a share of its width. The axis starts at the first of the current month.
function rhythmX(it){return (it.ahead+(Number(it.date.slice(8,10))-.5)/31)/12}
function renderRhythm(rows,today,lang,opts){
  const en=_lang(lang)==='en',o=opts||{},current=Number(today.slice(5,7));
  const all=rhythmItems(rows,today),undated=all.undated,skipped=all.skipped,prepareCount=all.items.filter(it=>it.prepare).length;
  const prepareOnly=!!o.prepareOnly&&prepareCount>0,items=prepareOnly?all.items.filter(it=>it.prepare):all.items;
  const href=d=>(en?'/en':'')+'/grant/'+encodeURIComponent(d.id)+'/';
  const typeOf=d=>typeof TYPE!=='undefined'&&TYPE[d.category]?TYPE[d.category][0]:'fund';
  const typeName=d=>typeof _cat==='function'?_cat(d.category):d.category;
  const order=(a,b)=>a.date.slice(5).localeCompare(b.date.slice(5))||a.d.name.localeCompare(b.d.name,en?'en':'zh-CN');
  const yearOrder=Array.from({length:12},(_,i)=>(current-1+i)%12+1);
  const md=date=>en?_enMonths[Number(date.slice(5,7))-1]+' '+Number(date.slice(8,10)):Number(date.slice(5,7))+'/'+Number(date.slice(8,10));
  const pct=x=>(Math.max(0,Math.min(1,x))*100).toFixed(2)+'%';
  const todayX=(Number(today.slice(8,10))-.5)/31/12;
  // One programme on the axis: a pale bar for the suggested preparation time, a firmer one for the application window, a dot on the date.
  const marks=it=>{
    const x=rhythmX(it),from=Math.max(0,x-it.lead/12),d=it.d;
    const open=d.opening&&d.closing?Math.max(0,x-dayGap(d.opening,d.closing)/365):x;
    return '<i class="rhythm-prep" data-type="'+safeText(typeOf(d))+'" style="left:'+pct(from)+';width:'+pct(x-from)+'"></i>'+
      (open<x?'<i class="rhythm-window" data-type="'+safeText(typeOf(d))+'" style="left:'+pct(open)+';width:'+pct(x-open)+'"></i>':'')+
      '<i class="rhythm-dot'+(it.confirmed?'':' is-reference')+'" data-type="'+safeText(typeOf(d))+'" style="left:'+pct(x)+'"></i>';
  };
  const track=list=>'<div class="rhythm-track" aria-hidden="true">'+list.map(marks).join('')+'</div>';
  const referenceNote=it=>en?'From the '+it.date.slice(0,4)+' round, for planning. The next round follows the official notice.':'参考 '+it.date.slice(0,4)+' 轮，仅供规划；下一轮以官方通知为准';
  const dateSpan=it=>'<span class="rhythm-date'+(it.confirmed?'':' is-reference')+'"'+(it.confirmed?'':' title="'+safeText(referenceNote(it))+'"')+'>'+safeText(rhythmDateText(it,today,en))+'</span>';
  const row=it=>{
    const lead=leadShort(it.d.prep,en);
    return '<li class="rhythm-row'+(it.confirmed?' is-confirmed':'')+(it.prepare?' is-prepare':'')+'" data-type="'+safeText(typeOf(it.d))+'">'+
      '<div class="rhythm-label"><a href="'+href(it.d)+'" title="'+safeText(typeName(it.d)+(it.d.prep?' · '+it.d.prep:''))+'">'+safeText(it.d.name)+'</a>'+
      '<span class="rhythm-meta">'+dateSpan(it)+(lead?'<span class="rhythm-lead">'+safeText(lead)+'</span>':'')+'</span></div>'+
      track([it])+'</li>';
  };
  const series=(name,list,month)=>{
    const confirmed=list.filter(it=>it.confirmed).length,first=list[0].date,last=list[list.length-1].date;
    const span=(confirmed?'':'~')+(first.slice(5)===last.slice(5)?md(first):md(first)+' – '+md(last));
    const short=it=>{const s=it.d.name;return s.startsWith(name)?s.slice(name.length).replace(/^\s*·?\s*/,'')||s:s};
    return '<li class="rhythm-row is-series'+(list.some(it=>it.prepare)?' is-prepare':'')+'" data-type="'+safeText(typeOf(list[0].d))+'">'+
      '<details class="rhythm-series" data-series="'+month+'-'+safeText(name)+'"><summary>'+
      '<div class="rhythm-label"><span class="rhythm-series-name"><strong>'+safeText(name)+'</strong><span class="rhythm-series-count">'+(en?list.length+' calls':list.length+' 项')+'</span><span class="rhythm-series-members">'+safeText(list.map(short).join(en?', ':'、'))+'</span></span>'+
      '<span class="rhythm-meta"><span class="rhythm-date'+(confirmed?'':' is-reference')+'">'+safeText(span)+(confirmed&&confirmed<list.length?(en?' · some from past rounds':' · 含往年日期'):'')+'</span></span></div>'+
      track(list)+'</summary><ul class="rhythm-list">'+list.map(row).join('')+'</ul></details></li>';
  };
  const monthRows=list=>{
    const families=new Map();
    for(const it of list){const k=seriesName(it.d.name,en);if(k)families.set(k,(families.get(k)||[]).concat(it))}
    const done=new Set();
    return list.map(it=>{
      const k=seriesName(it.d.name,en),family=k&&families.get(k);
      if(!family||family.length<2)return row(it);
      if(done.has(k))return '';
      done.add(k);return series(k,family,it.month);
    }).join('');
  };
  const byMonth=yearOrder.map(m=>items.filter(it=>it.month===m).sort(order));
  const peak=Math.max(1,...byMonth.map(list=>list.length));
  const months=yearOrder.map((m,i)=>{
    const list=byMonth[i];
    const when=i===0?(en?'This month':'本月'):(en?'in '+i+(i===1?' month':' months'):i+' 个月后');
    const count=en?list.length+(list.length===1?' programme':' programmes'):list.length+' 项';
    return '<section class="rhythm-month'+(i===0?' is-current':'')+(list.length?'':' is-empty')+'" id="rhythm-'+m+'"><h3>'+(en?RHYTHM_MONTHS_EN[m-1]:m+'月')+'<span>'+when+' · '+count+'</span></h3>'+
      (list.length?'<ul class="rhythm-list">'+monthRows(list)+'</ul>':'')+'</section>';
  }).join('');
  // The month strip doubles as the axis: one cell per month, its bar stacked by type and scaled to the busiest month.
  const typeOrder=['fund','talent','postdoc','exchange','international','expert','call'];
  const heat=yearOrder.map((m,i)=>{
    const list=byMonth[i],n=list.length;
    const stack=typeOrder.map(t=>{const k=list.filter(it=>typeOf(it.d)===t).length;return k?'<i data-type="'+t+'" style="flex-grow:'+k+'"></i>':''}).join('');
    return '<a href="#rhythm-'+m+'" class="'+(i===0?'is-current':'')+(n?'':' is-empty')+'" title="'+(en?RHYTHM_MONTHS_EN[m-1]+': '+n:m+'月：'+n+' 项')+'">'+
      '<span class="rhythm-heat-bar"><span style="height:'+Math.round(n/peak*100)+'%">'+stack+'</span></span>'+
      '<span class="rhythm-heat-name">'+(en?_enMonths[m-1]:m+'月')+'</span><span class="rhythm-heat-count">'+n+'</span></a>';
  }).join('');
  const layers=(o.layers||[]).map(l=>'<button type="button" data-rhythm-type="'+safeText(l.value)+'" data-type="'+safeText(l.type)+'" aria-pressed="'+(l.on?'true':'false')+'">'+safeText(l.label)+'<span>'+l.count+'</span></button>').join('');
  const toggle=prepareCount?'<label class="rhythm-toggle"><input type="checkbox" data-rhythm-prepare'+(prepareOnly?' checked':'')+'><span>'+(en?'Only what to prepare now':'仅看现在该准备的')+'</span><span class="rhythm-toggle-count">'+prepareCount+'</span></label>':'';
  const legend='<p class="rhythm-legend"><span><i class="rhythm-dot"></i>'+(en?'Confirmed date':'已公布日期')+'</span><span><i class="rhythm-dot is-reference"></i>'+(en?'~ Past round, for planning':'~ 往年日期，仅供规划')+'</span><span><i class="rhythm-prep"></i>'+(en?'Suggested preparation':'建议准备期')+'</span><span><i class="rhythm-window"></i>'+(en?'Application window':'申报窗口')+'</span></p>';
  return '<div class="rhythm" style="--rhythm-today:'+pct(todayX)+'">'+
    '<div class="rhythm-controls">'+(layers?'<div class="rhythm-layers" role="group" aria-label="'+(en?'Show types':'显示的机会类型')+'">'+layers+'</div>':'')+toggle+'</div>'+
    '<div class="rhythm-head"><div class="rhythm-head-note">'+legend+'</div><nav class="rhythm-heat" aria-label="'+(en?'Jump to month':'跳转到月份')+'">'+heat+'</nav></div>'+
    '<div class="rhythm-year">'+months+'</div>'+
    '<p class="rhythm-note">'+(en
      ?'Only programmes that run on a regular cycle are shown. Each programme appears once, in the month of its latest round. Dates marked ~ are from a past round and are for planning only: the next round’s dates are added once the official notice is published.'
      :'这里只列按固定周期举办的项目。每个项目只出现一次，放在最近一轮所在的月份。带 ~ 的是往年日期，仅供提前规划，不代表下一轮日期；新一轮以官方通知为准，公布后再更新。')+
      (skipped.length?(en?' '+skipped.length+' one-off or irregular calls are left out: see the timeline or list layout.':'另有 '+skipped.length+' 项单次或不定期举办的项目未纳入，可在时间线或列表中查看。'):'')+
      (undated.length?(en?' '+undated.length+' more have no fixed or verified date: see the list layout.':'另有 '+undated.length+' 项没有固定或已核实的日期，可在列表中查看。'):'')+'</p></div>';
}
