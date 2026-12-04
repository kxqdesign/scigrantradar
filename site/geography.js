'use strict';
const AREAS={
  '江苏':['南京','苏州','无锡','常州','镇江','扬州','南通','泰州','盐城','淮安','宿迁','徐州','连云港'],
  '上海':[],
  '北京':[],
  '浙江':['杭州','宁波','温州','嘉兴','湖州','绍兴','金华','衢州','舟山','台州','丽水'],
  '广东':['广州','深圳','珠海','佛山','东莞','惠州','中山','江门','肇庆','汕头','潮州','揭阳','汕尾','湛江','茂名','阳江','清远','韶关','河源','梅州','云浮'],
  '安徽':['合肥','芜湖','蚌埠','淮南','马鞍山','淮北','铜陵','安庆','黄山','滁州','阜阳','宿州','六安','亳州','池州','宣城'],
  '陕西':['西安','宝鸡','咸阳','铜川','渭南','延安','榆林','汉中','安康','商洛'],
  '湖北':['武汉','黄石','十堰','宜昌','襄阳','鄂州','荆门','孝感','荆州','黄冈','咸宁','随州'],
  '四川':['成都','自贡','攀枝花','泸州','德阳','绵阳','广元','遂宁','内江','乐山','南充','眉山','宜宾','广安','达州','雅安','巴中','资阳'],
  '黑龙江':['哈尔滨','齐齐哈尔','鸡西','鹤岗','双鸭山','大庆','伊春','佳木斯','七台河','牡丹江','黑河','绥化'],
  '湖南':['长沙','株洲','湘潭','衡阳','邵阳','岳阳','常德','张家界','益阳','郴州','永州','怀化','娄底'],
  '辽宁':['沈阳','大连','鞍山','抚顺','本溪','丹东','锦州','营口','阜新','辽阳','盘锦','铁岭','朝阳','葫芦岛'],
  '山东':['济南','青岛','淄博','枣庄','东营','烟台','潍坊','济宁','泰安','威海','日照','临沂','德州','聊城','滨州','菏泽'],
  '福建':['福州','厦门','莆田','三明','泉州','漳州','南平','龙岩','宁德'],
  '重庆':[],
  '天津':[],
  '河南':['郑州','开封','洛阳','平顶山','安阳','鹤壁','新乡','焦作','濮阳','许昌','漯河','三门峡','南阳','商丘','信阳','周口','驻马店'],
  '江西':['南昌','景德镇','萍乡','九江','新余','鹰潭','赣州','吉安','宜春','抚州','上饶'],
  '吉林':['长春','吉林','四平','辽源','通化','白山','松原','白城'],
  '云南':['昆明','曲靖','玉溪','保山','昭通','丽江','普洱','临沧'],
  '广西':['南宁','柳州','桂林','梧州','北海','防城港','钦州','贵港','玉林','百色','贺州','河池','来宾','崇左'],
  '河北':['石家庄','唐山','秦皇岛','邯郸','邢台','保定','张家口','承德','沧州','廊坊','衡水'],
  '山西':['太原','大同','阳泉','长治','晋城','朔州','晋中','运城','忻州','临汾','吕梁'],
  '内蒙古':['呼和浩特','包头','乌海','赤峰','通辽','鄂尔多斯','呼伦贝尔','巴彦淖尔','乌兰察布'],
  '海南':['海口','三亚','三沙','儋州'],
  '贵州':['贵阳','六盘水','遵义','安顺','毕节','铜仁'],
  '西藏':['拉萨','日喀则','昌都','林芝','山南','那曲'],
  '甘肃':['兰州','嘉峪关','金昌','白银','天水','武威','张掖','平凉','酒泉','庆阳','定西','陇南'],
  '青海':['西宁','海东'],
  '宁夏':['银川','石嘴山','吴忠','固原','中卫'],
  '新疆':['乌鲁木齐','克拉玛依','吐鲁番','哈密']
};
const PREFERENCE_VALUES={
  discipline:['natural','social'],
  level:['national','hmt','province','city','joint','overseas'],
  category:['科研基金','青年人才','博士后','交流合作','国际资助','专家机会','指南征集'],
  audience:['在职科研人员','团队负责人','青年研究者','博士生','博士后','应届博士','硕士生'],
  status:['open','upcoming','verify','closed']
};
const DEFAULT_PREFERENCES={province:'江苏',city:'南京',discipline:['natural'],scopeVersion:2,coverage:['national'],level:['national','province','city','joint'],category:[],audience:[],layout:'timeline',status:[]};
function preferenceValues(key,value){
  if(key==='status'&&value==='active')return ['open','upcoming'];
  const values=Array.isArray(value)?value:typeof value==='string'&&value?[value]:[];
  return PREFERENCE_VALUES[key].filter(v=>values.includes(v));
}
function preferenceSources(value){
  if(Array.isArray(value)||value===''||['国内','国际'].includes(value))return ['国内','国际'].filter(v=>(Array.isArray(value)?value:[value]).includes(v));
  return ['国内'];
}
function normalizePreferences(value){
  if(!value||typeof value!=='object')return null;
  const p={province:'',city:'',layout:'timeline'};
  p.province=Object.hasOwn(AREAS,value.province)?value.province:'';
  p.city=AREAS[p.province]?.includes(value.city)?value.city:'';
  for(const key of Object.keys(PREFERENCE_VALUES))p[key]=preferenceValues(key,value[key]);
  // Convert older two-stage source/scope preferences into one scope selection.
  if(!value.scopeVersion&&Object.hasOwn(value,'source')){
    const sources=preferenceSources(value.source);
    if(sources.length===1){
      const allowed=PREFERENCE_VALUES.level.filter(v=>sources[0]==='国际'?v==='overseas':v!=='overseas');
      const selected=p.level.length?p.level.filter(v=>allowed.includes(v)):allowed;
      p.level=selected.length?selected:allowed;
    }
  }
  const coverage=value.scopeVersion===2?preferenceValues('level',value.coverage):p.level.length?p.level:PREFERENCE_VALUES.level;
  p.coverage=coverage.filter(v=>['national','overseas'].includes(v));
  const local=p.province?['province','joint',...(p.city?['city']:[])]:[];
  // Hong Kong, Macao and Taiwan programmes are listed with the national ones.
  if(p.coverage.includes('national'))local.push('hmt');
  p.level=PREFERENCE_VALUES.level.filter(v=>p.coverage.includes(v)||local.includes(v));
  p.scopeVersion=2;
  p.layout=['timeline','list','cards','year'].includes(value.layout)?value.layout:'timeline';
  return p;
}
function areaLabel(area){return area?.province?(area.city?area.province+' · '+area.city:area.province):'未设置地区'}
function matchesArea(d,area,{allCities=false}={}){
  if(!area?.province)return false;
  return (d.eligibleAreas||[]).some(a=>a.province===area.province&&(!a.city||a.city===area.city||allCities&&!area.city));
}
function inView(d,view,prefs,explore){
  if(view==='saved')return true;
  if(view==='overseas')return d.region==='国际';
  if(view==='national')return ['national','hmt'].includes(d.scope);
  if(view==='explore')return ['province','city','joint'].includes(d.scope)&&(!explore.province||matchesArea(d,explore,{allCities:true}));
  if(!prefs)return false;
  if(view==='home'&&prefs.scopeVersion===2&&!prefs.level.length)return false;
  if(view==='local')return ['province','city','joint'].includes(d.scope)&&matchesArea(d,prefs);
  return d.region==='国际'||['national','hmt'].includes(d.scope)||matchesArea(d,prefs);
}
function scopeLabel(d){
  const area=d.jurisdiction||{};
  if(d.scope==='national')return '全国性';
  if(d.scope==='overseas')return '境外'+(area.country&&area.country!=='多国'?' · '+area.country:'');
  if(d.scope==='hmt')return '港澳台'+(area.province?' · '+area.province:'');
  if(d.scope==='joint')return '跨地区联合';
  if(d.scope==='city')return (area.city||'地方')+' · 市级';
  if(['北京','上海'].includes(area.province))return area.province+' · 直辖市';
  return (area.province||'地方')+' · 省级';
}
// The overseas page filters by destination in one row. These tabs appear in this order whenever they have records; every other destination shares 其他.
const COUNTRY_TABS=['英国','德国','欧洲','新加坡','美国','日本'];
// 欧洲 gathers the pan-European programmes and the national ones of European countries that have no tab of their own.
const EUROPEAN=['欧洲','法国','荷兰','瑞士','西班牙','葡萄牙','意大利','奥地利','比利时','卢森堡','爱尔兰','丹麦','瑞典','挪威','芬兰','冰岛','波兰','捷克','匈牙利','希腊','爱沙尼亚','拉脱维亚','立陶宛','斯洛文尼亚','斯洛伐克','克罗地亚','罗马尼亚','保加利亚','塞浦路斯','马耳他'];
function countryTab(d){const c=d.jurisdiction?.country;return COUNTRY_TABS.includes(c)?c:EUROPEAN.includes(c)?'欧洲':'其他'}
function countryTabs(rows){return COUNTRY_TABS.filter(tab=>rows.some(d=>countryTab(d)===tab))}
function inCountry(d,tab){return !tab||countryTab(d)===tab}
