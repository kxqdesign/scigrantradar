// What is built from one record besides the wording of its dates: the key that links its rounds, its calendar
// events, and its correction form. Loaded after schedule.js by the page, the build and the tests.
const SITE_ORIGIN='https://scigrantradar.com',REPO_URL='https://github.com/kxqdesign/scigrantradar';

// Rounds of one programme share a key: the ID without its year ("hfsp-postdoctoral-2027" → "hfsp-postdoctoral").
function programmeKey(id){return String(id).replace(/-20\d\d(?:-20\d\d)?(?=-|$)/g,'')}
// The same, with a record's own `series` taking precedence where the ID does not follow that pattern (numbered batches, month suffixes).
function seriesKey(d){return d.series||programmeKey(d.id)}

// iCalendar. One all-day event for each confirmed date still ahead; a closed round or an unconfirmed date gives none.
function icsEvents(d,today,lang){
  if(d.status==='closed')return [];
  const en=_lang(lang)==='en',page=SITE_ORIGIN+(en?'/en':'')+'/grant/'+d.id+'/',tag=en?'-en':'';
  const head=[d.org,en?labelScope(d,'en'):scopeLabel(d),datesText(d,en?'en':'zh')];
  const tail=[(en?'Details: ':'详情：')+page,(en?'Official: ':'官方：')+d.sources[0].url];
  const events=[];
  if(d.opening&&d.opening>=today)events.push({uid:d.id+'-open'+tag+'@scigrantradar.com',kind:'opening',date:d.opening,summary:(en?'[Opens] ':'[开放] ')+d.name,desc:[...head,...tail].join(' | '),url:page});
  if(d.closing&&d.closing>=today)events.push({uid:d.id+'-close'+tag+'@scigrantradar.com',kind:'closing',date:d.closing,summary:(en?'[Deadline] ':'[截止] ')+d.name,desc:[...head,(en?'Funding: ':'资助：')+d.support,...tail].join(' | '),url:page});
  return events;
}
// `remind` adds a reminder at 09:00 a week before each deadline: for a file someone chose to add, not for the subscribed feed.
function icsCalendar(events,o){
  const text=s=>String(s??'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
  const day=ymd=>ymd.replaceAll('-',''),next=ymd=>{const dt=new Date(ymd+'T00:00:00Z');dt.setUTCDate(dt.getUTCDate()+1);return day(dt.toISOString().slice(0,10))};
  const en=_lang(o.lang)==='en';
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SciGrant Radar//scigrantradar.com//'+(en?'EN':'ZH'),'CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:'+o.name,'X-WR-CALDESC:'+o.desc,'X-WR-TIMEZONE:'+(en?'UTC':'Asia/Shanghai'),
    ...[...events].sort((a,b)=>a.date.localeCompare(b.date)||a.uid.localeCompare(b.uid)).flatMap(ev=>['BEGIN:VEVENT','UID:'+ev.uid,'DTSTAMP:'+o.stamp,'DTSTART;VALUE=DATE:'+day(ev.date),'DTEND;VALUE=DATE:'+next(ev.date),'SUMMARY:'+text(ev.summary),'DESCRIPTION:'+text(ev.desc),'URL:'+ev.url,
      ...(o.remind&&ev.kind==='closing'?['BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+text(ev.summary),'TRIGGER:-P6DT15H','END:VALARM']:[]),'END:VEVENT']),
    'END:VCALENDAR',''].join('\r\n');
}
// A pre-filled public issue form for a correction to one record. Record ID and page only: nothing about the reader.
function reportUrl(d,lang){
  const en=_lang(lang)==='en';
  return REPO_URL+'/issues/new?template=correction.yml&title='+encodeURIComponent((en?'[Correction] ':'[更正] ')+d.name)+'&record='+encodeURIComponent(d.id)+'&page='+encodeURIComponent(SITE_ORIGIN+(en?'/en':'')+'/grant/'+d.id+'/');
}
const NEW_PROGRAMME_URL=REPO_URL+'/issues/new?template=new-programme.yml';

// What the page shows of one logged run, without the lists behind it: the build writes this next to the full log so a
// visit does not download every checked source and record ID.
// type: a research run that re-checked existing records is the routine check; one that only checked what it added is a
// batch of additions. title is the entry's own short headline; gist (first clause of the summary) stands in without one.
function runSummary(run){
  const sources=run.checkedSources||[];
  const checkedCount=run.checkedCount??(run.checkedIds||[]).length;
  const added=Number(run.added||0), updated=Number(run.updated||0);
  const type=run.type||(run.kind==='research'?(checkedCount>added?'routine':'additions'):run.kind);
  const gist=run.title?'':(run.gist??String(run.summary||'').split(/[：:，。；]/)[0].slice(0,30));
  return {id:run.id,kind:run.kind,type,date:run.date,at:run.at,title:run.title||'',gist,added,updated,checkedCount,
    sourcesChecked:run.sourcesChecked??sources.filter(s=>s.result==='checked').length,sourcesTried:run.sourcesTried??sources.length};
}
