// Links to a single opportunity support both canonical /grant/<id>/ pages and legacy #o=<id> hashes.
function sharedId(hash){
  const match=/^#o=([^&]+)/.exec(String(hash||''));
  if(!match)return null;
  try{return decodeURIComponent(match[1])}catch{return null}
}
function shareHash(id){return '#o='+encodeURIComponent(id)}
function grantPath(id){
  const prefix=typeof SITE_LANG!=='undefined'&&SITE_LANG==='en'?'/en/grant/':'grant/';
  return prefix+encodeURIComponent(id)+'/';
}
// The view in which a record is always listed, whatever the visitor's own preferences are.
function viewForRecord(d){
  if(typeof SITE_LANG!=='undefined'&&SITE_LANG==='en')return 'all';
  return d.region==='国际'?'overseas':['national','hmt'].includes(d.scope)?'national':'explore';
}
// What a share carries besides the link, so it reads in a chat without being opened.
function shareSummary(d){
  const sep=typeof SITE_LANG!=='undefined'&&SITE_LANG==='en'?' | ':'｜';
  return d.name+sep+datesText(d);
}
