// OR within each selected facet, AND across facets; empty means unrestricted.
function matches(d,f){
  const includesAny=(selected,values)=>!selected?.length||selected.some(value=>values.includes(value));
  const extra=typeof SITE_LANG!=='undefined'&&SITE_LANG==='en'&&typeof labelCategory==='function'
    ?[labelCategory(d.category,'en'),labelScope(d,'en'),...d.audience.map(a=>labelAudience(a,'en'))]:[];
  const text=[d.name,d.org,d.fields,d.summary,d.eligibility,d.geographyNote,...d.audience,...extra].join(' ').toLowerCase();
  return (!f.q||text.includes(f.q))&&includesAny(f.level,[d.scope])&&includesAny(f.category,[d.category])&&includesAny(f.audience,d.audience)&&includesAny(f.status,[d.status])&&includesAny(f.discipline,d.disciplines);
}
