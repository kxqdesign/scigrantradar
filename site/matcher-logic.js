// Zero-dependency client-side ES module for SciGrant Radar profile matching.
// Runs identically in modern browsers (<script type="module">) and Node >= 22.

export const STAGES = ['masters', 'phd_student', 'phd_final', 'postdoc', 'early_career', 'faculty'];

export const STAGE_LABELS = {
  zh: {
    masters: '硕士生',
    phd_student: '在读博士生',
    phd_final: '应届 / 高年级博士',
    postdoc: '博士后',
    early_career: '青年研究者',
    faculty: '在职科研人员 / PI',
  },
  en: {
    masters: "Master's Student",
    phd_student: 'PhD Student',
    phd_final: 'Final-Year PhD',
    postdoc: 'Postdoc',
    early_career: 'Early-Career Researcher',
    faculty: 'Faculty / PI',
  },
};

export const TARGET_SCOPES = ['global', 'overseas', 'domestic'];

const SOON_DAYS = 14;
const DEFAULT_TIMEOUT_MS = 8000;

// --- Schedule logic (exact ESM mirror of site/schedule.js) ---

export function shanghaiToday() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
}

function dayGap(from, to) {
  return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 864e5);
}

function closingTime(d) {
  if (d.deadlineTime) return d.deadlineTime;
  const found = [...String(d.dateLabel || '').matchAll(/(\d{1,2}:\d{2})(\s*(?:[A-Z]{2,5}|英国时间))?/g)];
  return found.length === 1 ? found[0][1] + (found[0][2] ? ' ' + found[0][2].trim() : '') : '';
}

/**
 * Computes effective schedule status/phase for a record on `today` (YYYY-MM-DD, Asia/Shanghai).
 * Mirrors `withSchedule` in `site/schedule.js`: dates only move status forward (upcoming -> open -> closed).
 */
export function computeSchedule(d, today = shanghaiToday()) {
  if (!d || typeof d !== 'object') return d;
  const opening = d.opening ?? (d.opensOn || (d.status === 'upcoming' ? d.date : null) || null);
  const closing = d.closing ?? (d.deadline || (d.status !== 'upcoming' ? d.date : null) || null);
  let status = d.status || 'verify';
  if (status === 'upcoming' && opening && opening <= today) status = 'open';
  if (['open', 'upcoming'].includes(status) && closing && closing < today) status = 'closed';
  const phase = status === 'open' && closing && dayGap(today, closing) <= SOON_DAYS ? 'soon' : status;
  const capped = d.closesWhenFull ?? /满额|cap/i.test(d.dateLabel || '');
  const nextDate = status === 'upcoming' && opening ? opening : closing;
  return {
    ...d,
    status,
    phase,
    opening,
    closing,
    capped,
    nextDate,
    closeTime: closing ? closingTime(d) : '',
  };
}

// --- Domain taxonomy & geography dictionaries ---

const DOMAIN_TOPICS = [
  {
    key: 'artificial intelligence',
    zh: '人工智能',
    en: 'AI & Machine Learning',
    discipline: 'natural',
    patterns: [
      /\b(?:ai|artificial intelligence|machine learning|deep learning|neural network|llm|large language model|nlp|natural language processing|computer vision|reinforcement learning|foundation model|generative ai|data science)\b/i,
      /人工智能|机器学习|深度学习|大模型|自然语言处理|计算机视觉|强化学习|神经网络|数据科学/,
    ],
    recordPatterns: [
      /\b(?:ai|artificial intelligence|machine learning|deep learning|data science|nlp|computer vision|large language models?|llms?|foundation models?|reinforcement learning|agentic ai)\b/i,
      /人工智能|机器学习|深度学习|大模型|智能体|大数据|数据科学|类脑|自然语言处理|计算机视觉/,
    ],
  },
  {
    key: 'computer science',
    zh: '计算机科学',
    en: 'Computer Science',
    discipline: 'natural',
    patterns: [
      /\b(?:computer science|computing|software engineering|distributed systems|cybersecurity|cryptography|databases|algorithms|hci|human[- ]computer interaction|bio-?computing|informatics|cs)\b/i,
      /计算机|软件工程|算法|网络安全|密码学|信息科学|信息通信|人机交互|体系结构/,
    ],
    recordPatterns: [
      /\b(?:computer science|computer engineering|computational science|computing|computing systems|high[- ]performance computing|informatics|software|information technology|cybersecurity|ict|eecs)\b/i,
      /计算机|计算科学|高性能计算|计算系统|信息科学|信息通信|信息技术|软件工程|软件|网络安全|算力|电子工程与计算机/,
    ],
  },
  {
    key: 'semiconductors',
    zh: '集成电路与芯片',
    en: 'Semiconductors & Chips',
    discipline: 'natural',
    patterns: [
      /\b(?:semiconductor|vlsi|asic|fpga|chip design|microelectronics|eda|photonics|integrated circuit)\b/i,
      /集成电路|芯片|微电子|半导体|芯粒|光电子/,
    ],
    recordPatterns: [
      /\b(?:semiconductor|microelectronics|integrated circuit|chip|photonics|vlsi)\b/i,
      /集成电路|芯片|芯粒|微电子|半导体/,
    ],
  },
  {
    key: 'robotics',
    zh: '机器人与自动化',
    en: 'Robotics & Automation',
    discipline: 'natural',
    patterns: [
      /\b(?:robotics|autonomous (?:systems?|vehicles?|robots?|driving)|control systems|mechatronics|embodied ai|drones|uav)\b/i,
      /机器人|自动化|控制理论|具身智能|无人驾驶|无人机/,
    ],
    recordPatterns: [
      /\b(?:robotics|autonomous (?:systems?|vehicles?|robots?|driving)|automation|control (?:systems?|theory|engineering)|mechatronics|embodied ai)\b/i,
      /机器人|自动化|智能制造|具身智能|无人驾驶|无人机|无人系统/,
    ],
  },
  {
    key: 'mathematics',
    zh: '数学与统计',
    en: 'Mathematics & Statistics',
    discipline: 'natural',
    patterns: [
      /\b(?:mathematics|math|applied math|pure math|statistics|probability|combinatorics|topology|algebra|geometry|optimization|operations research)\b/i,
      /数学|统计学|概率论|运筹学|优化|代数|几何|拓扑|应用数学/,
    ],
    recordPatterns: [
      /\b(?:mathematic\w*|math|statistic\w*|quantitative)\b/i,
      /数学|数理|统计|运筹/,
    ],
  },
  {
    key: 'quantum',
    zh: '量子科技',
    en: 'Quantum Science',
    discipline: 'natural',
    patterns: [
      /\b(?:quantum computing|quantum information|quantum physics|quantum optics|quantum mechanics|qubit|quantum)\b/i,
      /量子计算|量子信息|量子物理|量子通信|量子/,
    ],
    recordPatterns: [
      /\b(?:quantum)\b/i,
      /量子/,
    ],
  },
  {
    key: 'physics',
    zh: '物理学',
    en: 'Physics & Astronomy',
    discipline: 'natural',
    patterns: [
      /\b(?:physics|astrophysics|astronomy|cosmology|condensed matter|particle physics|high energy physics|optics|acoustics|plasma|mechanics|fluid dynamics)\b/i,
      /物理|天文学|天体物理|凝聚态|粒子物理|光学|声学|力学|流体力学/,
    ],
    recordPatterns: [
      /\b(?:physics|physical sciences|astronomy|astrophysics|optics|mechanics|nuclear)\b/i,
      /物理|数理|天文|光学|力学|物态/,
    ],
  },
  {
    key: 'chemistry',
    zh: '化学与化工',
    en: 'Chemistry',
    discipline: 'natural',
    patterns: [
      /\b(?:chemistry|organic chemistry|inorganic chemistry|physical chemistry|catalysis|chemical engineering|electrochemistry|polymer)\b/i,
      /化学|化工|催化|电化学|高分子|有机化学|无机化学/,
    ],
    recordPatterns: [
      /\b(?:chemistry|chemical|catalysis|polymer)\b/i,
      /化学|化工|催化/,
    ],
  },
  {
    key: 'materials science',
    zh: '材料科学',
    en: 'Materials Science',
    discipline: 'natural',
    patterns: [
      /\b(?:materials science|nanomaterials|nanotechnology|metallurgy|biomaterials|battery materials|2d materials|ceramics)\b/i,
      /材料科学|纳米材料|新材料|功能材料|生物材料|冶金/,
    ],
    recordPatterns: [
      /\b(?:materials|nanotechnology|nanomaterial)\b/i,
      /材料|纳米/,
    ],
  },
  {
    key: 'biology',
    zh: '生命科学',
    en: 'Life Sciences & Biology',
    discipline: 'natural',
    patterns: [
      /\b(?:biology|life sciences|molecular biology|cell biology|biochemistry|genetics|genomics|microbiology|immunology|virology|synthetic biology|structural biology|crispr|proteomics|biophysics|evolutionary biology)\b/i,
      /生命科学|生物学|分子生物|细胞生物|生物化学|遗传学|基因组|微生物|免疫学|合成生物|结构生物|蛋白/,
    ],
    recordPatterns: [
      /\b(?:biology|biological sciences|life sciences|molecular biology|molecular life sciences|cell biology|biochem\w*|genetics|genomics|biomed\w*|immunology|microbiology|bioscience|experimental biology)\b/i,
      /生命科学|生物学|生物医学|生物技术|生物化学|生物信息|生物物理|分子生物|细胞生物|遗传学|基因组|免疫学|生化/,
    ],
  },
  {
    key: 'neuroscience',
    zh: '神经科学',
    en: 'Neuroscience',
    discipline: 'natural',
    patterns: [
      /\b(?:neuroscience|neurobiology|cognitive neuroscience|brain|computational neuroscience|neuroimaging)\b/i,
      /神经科学|脑科学|认知神经|类脑|神经生物/,
    ],
    recordPatterns: [
      /\b(?:neuroscience|neurobiology|neuroimaging|brain science|brain research|cognitive neuroscience)\b/i,
      /神经科学|脑科学|类脑|神经生物/,
    ],
  },
  {
    key: 'medicine',
    zh: '医学与生物医学',
    en: 'Medicine & Biomedical',
    discipline: 'natural',
    patterns: [
      /\b(?:medicine|biomedical|clinical|oncology|cancer|pharmacology|drug discovery|epidemiology|pathology|cardiology|medical imaging|biomedical engineering)\b/i,
      /医学|生物医学|临床|肿瘤|癌症|药学|药物研发|生物医学工程|医药|健康/,
    ],
    recordPatterns: [
      /\b(?:medicine|medical|biomedical|clinical|health|pharma\w*|cancer|oncology|disease)\b/i,
      /医学|医药|生物医学|临床|健康|药学|疾病/,
    ],
  },
  {
    key: 'bioinformatics',
    zh: '生物信息学',
    en: 'Bioinformatics & CompBio',
    discipline: 'natural',
    patterns: [
      /\b(?:bioinformatics|computational biology|systems biology|biostatistics|single[- ]cell)\b/i,
      /生物信息|计算生物|系统生物|单细胞/,
    ],
    recordPatterns: [
      /\b(?:bioinformatics|computational biology|systems biology)\b/i,
      /生物信息|计算生物|系统生物/,
    ],
  },
  {
    key: 'ecology & conservation',
    zh: '生态与生物多样性',
    en: 'Ecology & Conservation',
    discipline: 'natural',
    patterns: [
      /\b(?:ecology|biodiversity|conservation|wildlife|forestry|marine biology|ecosystem|zoology|botany)\b/i,
      /生态学|生物多样性|物种保护|栖息地|野生动物|林业|植物学|动物学/,
    ],
    recordPatterns: [
      /\b(?:ecology|biodiversity|conservation|species|habitat|wildlife|forest|ecosystem)\b/i,
      /生态|生物多样性|物种|栖息地|森林|草原|林草/,
    ],
  },
  {
    key: 'climate & environment',
    zh: '气候与环境科学',
    en: 'Climate & Environment',
    discipline: 'natural',
    patterns: [
      /\b(?:climate|environmental science|sustainability|atmospheric|oceanography|hydrology|carbon|geoscience|earth science|remote sensing|gis)\b/i,
      /气候变化|环境科学|可持续发展|大气|海洋|水文|碳中和|地球科学|遥感|地理/,
    ],
    recordPatterns: [
      /\b(?:climate|environmental science|environmental protection|sustainability|earth science|geoscience|oceanography|marine science|atmospheric|carbon neutral|low[- ]carbon)\b/i,
      /气候|环境科学|环境保护|生态环境|可持续发展|海洋科学|大气科学|地球科学|碳中和|低碳|环保/,
    ],
  },
  {
    key: 'energy',
    zh: '能源科学',
    en: 'Energy & Power',
    discipline: 'natural',
    patterns: [
      /\b(?:energy|renewable energy|solar|photovoltaic|battery|fuel cell|hydrogen|smart grid|power systems|nuclear energy)\b/i,
      /能源|新能源|储能|电池|光伏|氢能|智能电网|电力|核能/,
    ],
    recordPatterns: [
      /\b(?:energy|power systems|power grid|battery|renewable|smart grid|hydrogen|photovoltaic|solar|nuclear energy)\b/i,
      /能源|电力|电网|储能|氢能|碳中和/,
    ],
  },
  {
    key: 'engineering',
    zh: '工程技术',
    en: 'Engineering',
    discipline: 'natural',
    patterns: [
      /\b(?:engineering|electrical engineering|mechanical engineering|civil engineering|aerospace|industrial engineering|manufacturing|telecommunications|signal processing)\b/i,
      /工程|机械工程|电气工程|土木工程|航空航天|制造|通信工程|信号处理|工科/,
    ],
    recordPatterns: [
      /\b(?:engineering|applied sciences|manufacturing|aerospace|aeronautics|electrical engineering|mechanical engineering|civil engineering)\b/i,
      /工程|工科|理工|制造|航天|航空/,
    ],
  },
  {
    key: 'agriculture',
    zh: '农业与食品科学',
    en: 'Agriculture & Food',
    discipline: 'natural',
    patterns: [
      /\b(?:agriculture|agronomy|crop science|food science|veterinary|aquaculture|soil science)\b/i,
      /农业|农学|作物|食品科学|畜牧|渔业|兽医|土壤/,
    ],
    recordPatterns: [
      /\b(?:agriculture|agricultural|food|crop|fishery|farming)\b/i,
      /农业|农学|粮食|作物|畜禽|食品|渔业/,
    ],
  },
  {
    key: 'economics',
    zh: '经济学与金融',
    en: 'Economics & Finance',
    discipline: 'social',
    patterns: [
      /\b(?:economics|econometrics|macroeconomics|microeconomics|finance|development economics|behavioral economics|management|business)\b/i,
      /经济学|金融|计量经济|管理学|商科|产业经济|国际贸易/,
    ],
    recordPatterns: [
      /\b(?:economics|economic sciences|finance|financial (?:markets?|time[- ]series|economics)|management science|business|econometrics)\b/i,
      /经济学|金融学|金融|管理科学|工商管理|商科|财政学|国际贸易/,
    ],
  },
  {
    key: 'political science',
    zh: '政治学与国际关系',
    en: 'Political Science & IR',
    discipline: 'social',
    patterns: [
      /\b(?:political science|international relations|public policy|governance|geopolitics|public administration|policy studies)\b/i,
      /政治学|国际关系|公共政策|公共管理|治理|外交|政策研究/,
    ],
    recordPatterns: [
      /\b(?:political science|political|public policy|policy studies|governance|international relations|public administration|diplomacy|area studies)\b/i,
      /政治学|公共政策|治理|国际关系|外交|公共管理|国别和区域研究|区域国别学/,
    ],
  },
  {
    key: 'sociology',
    zh: '社会学与人类学',
    en: 'Sociology & Anthropology',
    discipline: 'social',
    patterns: [
      /\b(?:sociology|anthropology|demography|urban studies|gender studies|migration|social work|ethnography)\b/i,
      /社会学|人类学|人口学|城市研究|社会工作|民族学/,
    ],
    recordPatterns: [
      /\b(?:sociology|sociological|anthropology|demography|population|urban studies|migration)\b/i,
      /社会学|人类学|人口|城市研究|民族学|社会工作/,
    ],
  },
  {
    key: 'psychology',
    zh: '心理学',
    en: 'Psychology',
    discipline: 'both',
    patterns: [
      /\b(?:psychology|cognitive science|behavioral science|mental health|psycholinguistics)\b/i,
      /心理学|认知科学|心理健康|行为科学/,
    ],
    recordPatterns: [
      /\b(?:psychology|psychological|mental health|cognitive|behavioral)\b/i,
      /心理|认知科学|行为科学/,
    ],
  },
  {
    key: 'education',
    zh: '教育学',
    en: 'Education',
    discipline: 'social',
    patterns: [
      /\b(?:education|pedagogy|learning sciences|educational technology|higher education)\b/i,
      /教育学|高等教育|教育技术|教学/,
    ],
    recordPatterns: [
      /\b(?:education(?:al)?\s+(?:research|science|studies|policy|technology)|pedagogy|learning sciences)\b/i,
      /教育学|高等教育研究|教育科学|教学研究/,
    ],
  },
  {
    key: 'law',
    zh: '法学',
    en: 'Law & Legal Studies',
    discipline: 'social',
    patterns: [
      /\b(?:law|legal studies|jurisprudence|constitutional law|international law|criminology|human rights)\b/i,
      /法学|法律|国际法|刑法|民法|检察|司法/,
    ],
    recordPatterns: [
      /\b(?:law|legal|jurisprudence|justice|criminology)\b/i,
      /法学|法律|司法|检察/,
    ],
  },
  {
    key: 'humanities',
    zh: '人文与历史',
    en: 'Humanities & History',
    discipline: 'social',
    patterns: [
      /\b(?:humanities|history|literature|philosophy|archaeology|art history|classics|linguistics|cultural studies|religious studies|digital humanities|media studies|communication)\b/i,
      /人文|历史学|文学|哲学|考古|语言学|艺术史|文化研究|新闻传播|传媒/,
    ],
    recordPatterns: [
      /\b(?:humanities|history|historical|arts|literature|philosophy|linguistics|archaeology|heritage|ahrc)\b/i,
      /人文|历史|文学|哲学|艺术|语言学|考古|文化研究/,
    ],
  },
  {
    key: 'public health',
    zh: '公共卫生',
    en: 'Public Health',
    discipline: 'both',
    patterns: [
      /\b(?:public health|global health|health policy|epidemiology|biostatistics)\b/i,
      /公共卫生|全球健康|流行病学|卫生政策/,
    ],
    recordPatterns: [
      /\b(?:public health|global health|health|medicine|epidemiology)\b/i,
      /公共卫生|健康|医学|卫生/,
    ],
  },
];

const COUNTRY_INFO = {
  DE: { zh: '德国', en: 'Germany', europe: true, patterns: [/\bgermany\b|\bgerman\b|\bberlin\b|\bmunich\b|\bheidelberg\b|\bmax planck\b|\btum\b|\blmu\b|\bhelmholtz\b/i, /德国|柏林|慕尼黑|海德堡|马普/] },
  GB: { zh: '英国', en: 'UK', europe: true, patterns: [/\b(?:uk|u\.k\.|united kingdom|britain|british|england|scotland|london|oxford|cambridge|edinburgh|imperial college|ucl)\b/i, /英国|伦敦|牛津|剑桥|爱丁堡/] },
  US: { zh: '美国', en: 'United States', europe: false, patterns: [/\b(?:usa|u\.s\.a\.|u\.s\.|united states|america|american|stanford|mit|harvard|berkeley|cmu|caltech|princeton|columbia|yale|cornell|california|boston|new york)\b/i, /\b(?:the\s+)?US\b/, /美国|斯坦福|麻省理工|哈佛|伯克利/] },
  CN: { zh: '中国', en: 'China', europe: false, patterns: [/\b(?:china|chinese|mainland china|beijing|shanghai|tsinghua|peking university|fudan|zhejiang university|sjtu|ustc|nanjing university|cas|chinese academy of sciences)\b/i, /中国|国内|内地|清华|北大|复旦|浙大|上交|中科大|南大|中科院/] },
  SG: { zh: '新加坡', en: 'Singapore', europe: false, patterns: [/\b(?:singapore|nus|ntu|a\*star|astar)\b/i, /新加坡|南洋理工|新加坡国立/] },
  JP: { zh: '日本', en: 'Japan', europe: false, patterns: [/\b(?:japan|japanese|tokyo|kyoto|osaka|riken|tohoku)\b/i, /日本|东京|京都|大阪|理化学研究所/] },
  CH: { zh: '瑞士', en: 'Switzerland', europe: true, patterns: [/\b(?:switzerland|swiss|zurich|eth zurich|epfl|geneva|basel)\b/i, /瑞士|苏黎世|洛桑/] },
  FR: { zh: '法国', en: 'France', europe: true, patterns: [/\b(?:france|french|paris|cnrs|inria|sorbonne|ens)\b/i, /法国|巴黎/] },
  NL: { zh: '荷兰', en: 'Netherlands', europe: true, patterns: [/\b(?:netherlands|dutch|amsterdam|delft|utrecht|leiden)\b/i, /荷兰|阿姆斯特丹|代尔夫特/] },
  SE: { zh: '瑞典', en: 'Sweden', europe: true, patterns: [/\b(?:sweden|swedish|stockholm|kth|karolinska|uppsala)\b/i, /瑞典|斯德哥尔摩/] },
  DK: { zh: '丹麦', en: 'Denmark', europe: true, patterns: [/\b(?:denmark|danish|copenhagen|dtu)\b/i, /丹麦|哥本哈根/] },
  ES: { zh: '西班牙', en: 'Spain', europe: true, patterns: [/\b(?:spain|spanish|madrid|barcelona)\b/i, /西班牙|马德里|巴塞罗那/] },
  AT: { zh: '奥地利', en: 'Austria', europe: true, patterns: [/\b(?:austria|austrian|vienna|ist austria|iiasa)\b/i, /奥地利|维也纳/] },
  IT: { zh: '意大利', en: 'Italy', europe: true, patterns: [/\b(?:italy|italian|rome|milan|bologna)\b/i, /意大利|罗马|米兰/] },
  CA: { zh: '加拿大', en: 'Canada', europe: false, patterns: [/\b(?:canada|canadian|toronto|montreal|mcgill|ubc|waterloo|mila)\b/i, /加拿大|多伦多|蒙特利尔|温哥华/] },
  AU: { zh: '澳大利亚', en: 'Australia', europe: false, patterns: [/\b(?:australia|australian|sydney|melbourne|anu|unsw)\b/i, /澳大利亚|澳洲|悉尼|墨尔本/] },
  KR: { zh: '韩国', en: 'South Korea', europe: false, patterns: [/\b(?:south korea|korea|seoul|kaist|snu)\b/i, /韩国|首尔/] },
  HK: { zh: '香港', en: 'Hong Kong', europe: false, patterns: [/\b(?:hong kong|hku|cuhk|hkust|cityu|polyu)\b/i, /香港|港大|港中文|港科大/] },
  TW: { zh: '台湾', en: 'Taiwan', europe: false, patterns: [/\b(?:taiwan|taipei|sinica|ntu taiwan)\b/i, /台湾|台北|中研院/] },
  MO: { zh: '澳门', en: 'Macao', europe: false, patterns: [/\b(?:macao|macau)\b/i, /澳门/] },
  EU: { zh: '欧洲', en: 'Europe', europe: true, patterns: [/\b(?:europe|european|eu|horizon europe)\b/i, /欧洲|欧盟/] },
};

const ZH_TO_COUNTRY_CODE = Object.fromEntries(
  Object.entries(COUNTRY_INFO).map(([code, info]) => [info.zh, code])
);

const EUROPEAN_ZH = new Set([
  '欧洲', '英国', '德国', '法国', '荷兰', '瑞士', '西班牙', '葡萄牙', '意大利',
  '奥地利', '比利时', '卢森堡', '爱尔兰', '丹麦', '瑞典', '挪威', '芬兰', '冰岛',
  '波兰', '捷克', '匈牙利', '希腊', '爱沙尼亚', '拉脱维亚', '立陶宛', '斯洛文尼亚',
  '斯洛伐克', '克罗地亚', '罗马尼亚', '保加利亚', '塞浦路斯', '马耳他',
]);

const PROVINCE_EN = {
  北京: 'Beijing', 上海: 'Shanghai', 江苏: 'Jiangsu', 浙江: 'Zhejiang', 广东: 'Guangdong',
  安徽: 'Anhui', 陕西: 'Shaanxi', 湖北: 'Hubei', 四川: 'Sichuan', 黑龙江: 'Heilongjiang',
  湖南: 'Hunan', 辽宁: 'Liaoning', 山东: 'Shandong', 福建: 'Fujian', 重庆: 'Chongqing',
  天津: 'Tianjin', 河南: 'Henan', 江西: 'Jiangxi', 吉林: 'Jilin', 云南: 'Yunnan',
  广西: 'Guangxi', 河北: 'Hebei', 山西: 'Shanxi', 内蒙古: 'Inner Mongolia', 海南: 'Hainan',
  贵州: 'Guizhou', 西藏: 'Tibet', 甘肃: 'Gansu', 青海: 'Qinghai', 宁夏: 'Ningxia', 新疆: 'Xinjiang',
  香港: 'Hong Kong', 澳门: 'Macao', 台湾: 'Taiwan',
  长三角: 'Yangtze River Delta', 京津冀: 'Beijing–Tianjin–Hebei', 大湾区: 'Greater Bay Area', 粤港澳大湾区: 'Greater Bay Area',
};

const CN_PROVINCE_PATTERNS = [
  { province: '北京', pattern: /北京|\bbeijing\b|\btsinghua\b|\bpeking university\b/i },
  { province: '上海', pattern: /上海|\bshanghai\b|\bfudan\b|\bsjtu\b/i },
  { province: '江苏', pattern: /江苏|南京|苏州|无锡|常州|\bjiangsu\b|\bnanjing\b|\bsuzhou\b/i },
  { province: '浙江', pattern: /浙江|杭州|宁波|温州|\bzhejiang\b|\bhangzhou\b|\bningbo\b/i },
  { province: '广东', pattern: /广东|广州|深圳|珠海|佛山|东莞|\bguangdong\b|\bguangzhou\b|\bshenzhen\b/i },
  { province: '安徽', pattern: /安徽|合肥|\banhui\b|\bhefei\b|\bustc\b/i },
  { province: '陕西', pattern: /陕西|西安|\bshaanxi\b|\bxi'?an\b/i },
  { province: '湖北', pattern: /湖北|武汉|\bhubei\b|\bwuhan\b/i },
  { province: '四川', pattern: /四川|成都|\bsichuan\b|\bchengdu\b/i },
  { province: '黑龙江', pattern: /黑龙江|哈尔滨|\bheilongjiang\b|\bharbin\b/i },
  { province: '湖南', pattern: /湖南|长沙|\bhunan\b|\bchangsha\b/i },
  { province: '辽宁', pattern: /辽宁|沈阳|大连|\bliaoning\b|\bshenyang\b|\bdalian\b/i },
  { province: '山东', pattern: /山东|济南|青岛|\bshandong\b|\bjinan\b|\bqingdao\b/i },
  { province: '福建', pattern: /福建|福州|厦门|\bfujian\b|\bfuzhou\b|\bxiamen\b/i },
  { province: '重庆', pattern: /重庆|\bchongqing\b/i },
  { province: '天津', pattern: /天津|\btianjin\b/i },
  { province: '河南', pattern: /河南|郑州|\bhenan\b|\bzhengzhou\b/i },
  { province: '江西', pattern: /江西|南昌|\bjiangxi\b|\bnanchang\b/i },
  { province: '吉林', pattern: /吉林|长春|\bjilin\b|\bchangchun\b/i },
  { province: '云南', pattern: /云南|昆明|\byunnan\b|\bkunming\b/i },
  { province: '广西', pattern: /广西|南宁|\bguangxi\b|\bnanning\b/i },
  { province: '河北', pattern: /河北|石家庄|\bhebei\b/i },
  { province: '山西', pattern: /山西|太原|\bshanxi\b/i },
  { province: '海南', pattern: /海南|海口|三亚|\bhainan\b/i },
  { province: '贵州', pattern: /贵州|贵阳|\bguizhou\b/i },
  { province: '甘肃', pattern: /甘肃|兰州|\bgansu\b|\blanzhou\b/i },
  { province: '宁夏', pattern: /宁夏|银川|\bningxia\b/i },
  { province: '新疆', pattern: /新疆|乌鲁木齐|\bxinjiang\b/i },
];

// --- ORCID validation helpers ---

function isValidOrcidChecksum(orcidId) {
  const digits = String(orcidId || '').replace(/-/g, '').toUpperCase();
  if (!/^\d{15}[\dX]$/.test(digits)) return false;
  let total = 0;
  for (let i = 0; i < 15; i++) {
    total = (total + Number(digits[i])) * 2;
  }
  const remainder = total % 11;
  const result = (12 - remainder) % 11;
  const expected = result === 10 ? 'X' : String(result);
  return digits[15] === expected;
}

function normalizeOrcidId(input) {
  const str = String(input || '').trim();
  const hyphenated = str.match(/(?:^|[^\d])(\d{4}-\d{4}-\d{4}-\d{3}[\dXx])(?:$|[^\dA-Za-z])/);
  if (hyphenated) return hyphenated[1].toUpperCase();
  const compact = str.match(/(?:^|orcid\.org\/)(\d{15}[\dXx])(?:$|[/?#\s])/i);
  if (compact) {
    const d = compact[1].toUpperCase();
    return `${d.slice(0, 4)}-${d.slice(4, 8)}-${d.slice(8, 12)}-${d.slice(12, 16)}`;
  }
  return null;
}

function slugToNameGuess(rawSlug) {
  let slug = String(rawSlug || '').trim();
  try {
    slug = decodeURIComponent(slug);
  } catch {
    // Keep raw slug if percent-encoding is malformed.
  }
  slug = slug.replace(/^\/+|\/+$/g, '');
  if (!slug) return '';

  // Split into tokens on hyphens/underscores/dots
  const tokens = slug.split(/[-_.]+/).filter(Boolean);
  // Strip trailing LinkedIn random IDs / hex hashes / digits / degree suffixes
  const degreeTokens = new Set(['phd', 'ph', 'd', 'md', 'msc', 'ma', 'mba', 'dr', 'prof', 'official']);
  while (tokens.length > 0) {
    const last = tokens[tokens.length - 1];
    const lower = last.toLowerCase();
    const isNumeric = /^\d+$/.test(last);
    const isHexOrMixedId = /^(?=.*\d)[a-f0-9]{4,}$/i.test(last) || /^(?=.*\d)(?=.*[a-z])[a-z0-9]{5,}$/i.test(last);
    const isShortDigitSuffix = /^\d+[a-z]?$/i.test(last) || /^[a-z]\d{2,}$/i.test(last);
    if (isNumeric || isHexOrMixedId || isShortDigitSuffix || (tokens.length > 1 && degreeTokens.has(lower))) {
      tokens.pop();
    } else {
      break;
    }
  }
  // Also strip leading honorifics like "dr-"
  while (tokens.length > 1 && ['dr', 'prof'].includes(tokens[0].toLowerCase())) {
    tokens.shift();
  }
  if (!tokens.length) return '';

  return tokens
    .map(tok => (/^[A-Za-zÀ-ÖØ-öø-ÿ]+$/.test(tok) ? tok[0].toUpperCase() + tok.slice(1).toLowerCase() : tok))
    .join(' ')
    .trim();
}

// --- 1. Input Classifier ---

const BIO_SIGNAL_RE = new RegExp(
  [
    '\\b(?:phd|ph\\.d\\.?|doctoral|dphil|postdoc|postdoctoral|master|masters|msc|mphil|faculty|professor|prof\\.?|lecturer|researcher|scientist|fellow|student|candidate|graduating|final[- ]year|early[- ]career|working on|researching|studying|interested in|university|institute|lab|laboratory|department|fellowship|grant|funding|looking for|seeking)\\b',
    '博士|硕士|博后|博士后|教授|研究员|讲师|青年|在读|应届|毕业|研究方向|大学|学院|研究所|实验室|课题组|奖学金|基金|资助',
  ].join('|'),
  'i'
);

/**
 * Classifies a pasted profile link, ORCID ID, author name, or short bio/CV snippet.
 */
export function parseProfileInput(rawText) {
  const raw = typeof rawText === 'string' ? rawText : '';
  const trimmed = raw.trim();
  if (!trimmed) {
    return { kind: 'empty', raw: '' };
  }

  // 1) ORCID URL or bare ORCID ID (hyphenated or compact 16-digit)
  const mentionsOrcid = /orcid\.org/i.test(trimmed) || /^orcid\s*[:#]/i.test(trimmed);
  const extractedOrcid = normalizeOrcidId(trimmed);
  const compactOrcid = extractedOrcid ? extractedOrcid.replace(/-/g, '') : '';
  const remainderAfterOrcid = extractedOrcid
    ? trimmed
        .replace(new RegExp(extractedOrcid, 'i'), '')
        .replace(new RegExp(compactOrcid, 'i'), '')
        .replace(/https?:\/\/|www\.|orcid\.org\/?|orcid\s*[:#]?|[/?#].*$/gi, '')
        .trim()
    : '';
  if (mentionsOrcid || (extractedOrcid && remainderAfterOrcid.length <= 4)) {
    if (extractedOrcid) {
      return {
        kind: 'orcid',
        orcidId: extractedOrcid,
        valid: true,
        validChecksum: isValidOrcidChecksum(extractedOrcid),
        url: `https://orcid.org/${extractedOrcid}`,
        raw,
        text: trimmed,
      };
    }
    return {
      kind: 'orcid',
      orcidId: null,
      valid: false,
      validChecksum: false,
      error: 'invalid_orcid',
      raw,
      text: trimmed,
      fallbackHint: {
        zh: '未识别到有效的 16 位 ORCID 编号（格式如 0000-0002-1825-0097）。请检查链接，或直接输入你的姓名或研究简介。',
        en: 'Could not find a valid 16-digit ORCID ID (format: 0000-0002-1825-0097). Please check the link or enter your name or a short bio.',
      },
    };
  }

  // Malformed bare ORCID-like numeric group (e.g. "0000-0002-1825-00" or "0000-0002-1825")
  if (/^\d{4}-\d{4}-\d{3,4}(?:-[\dXx]{1,5})?$/.test(trimmed)) {
    return {
      kind: 'orcid',
      orcidId: null,
      valid: false,
      validChecksum: false,
      error: 'invalid_orcid',
      raw,
      text: trimmed,
      fallbackHint: {
        zh: 'ORCID 编号应为 4 组共 16 位（例如 0000-0002-1825-0097），请补全后再试。',
        en: 'ORCID IDs must have 4 groups of 4 characters (e.g. 0000-0002-1825-0097). Please double-check and retry.',
      },
    };
  }

  // 2) Google Scholar URL
  const scholarMatch = trimmed.match(/(?:https?:\/\/)?scholar\.google\.[a-z.]+[^\s]*/i);
  if (scholarMatch) {
    const matchedUrl = scholarMatch[0];
    const url = /^https?:\/\//i.test(matchedUrl) ? matchedUrl : `https://${matchedUrl}`;
    let scholarId = null;
    try {
      const parsed = new URL(url);
      scholarId = parsed.searchParams.get('user') || null;
    } catch {
      const m = matchedUrl.match(/[?&]user=([^&#\s]+)/i);
      scholarId = m ? m[1] : null;
    }
    return {
      kind: 'scholar',
      scholarId,
      url,
      raw,
      text: trimmed,
      canAutoFetch: false,
      fallbackHint: {
        zh: 'Google Scholar 限制浏览器直接读取页面（CORS 与人机验证限制）。请直接输入你的学术姓名在 OpenAlex 一键检索，或粘贴 1–2 句研究简介即可立即匹配。',
        en: 'Google Scholar blocks direct in-browser reading (CORS & anti-bot limits). Search your name in OpenAlex below or paste a 1-line bio for instant recommendations.',
      },
    };
  }

  // 3) LinkedIn URL
  const linkedinMatch = trimmed.match(/(?:https?:\/\/)?(?:[a-z0-9-]+\.)?linkedin\.com\/in\/([^/?#\s]+)/i);
  if (linkedinMatch) {
    const rawSlug = linkedinMatch[1];
    const nameGuess = slugToNameGuess(rawSlug);
    const fullMatch = trimmed.match(/(?:https?:\/\/)?(?:[a-z0-9-]+\.)?linkedin\.com\/in\/[^\s]*/i)?.[0] || `linkedin.com/in/${rawSlug}`;
    const url = /^https?:\/\//i.test(fullMatch) ? fullMatch : `https://${fullMatch}`;
    return {
      kind: 'linkedin',
      slug: rawSlug,
      nameGuess,
      url,
      raw,
      text: trimmed,
      canAutoFetch: false,
      fallbackHint: {
        zh: nameGuess
          ? `LinkedIn 无法在浏览器端直接抓取。已从链接推测姓名“${nameGuess}”，可一键在 OpenAlex 查找你的学者档案，或粘贴 LinkedIn 简介/经历文本。`
          : 'LinkedIn 无法在浏览器端直接抓取。请输入姓名在 OpenAlex 查找学者档案，或粘贴你的 LinkedIn 简介/经历文本。',
        en: nameGuess
          ? `LinkedIn blocks direct browser fetches. We extracted "${nameGuess}" from your URL — select your OpenAlex profile below or paste your LinkedIn About/Experience text.`
          : 'LinkedIn blocks direct browser fetches. Search your name in OpenAlex below or paste your LinkedIn About/Experience text.',
      },
    };
  }

  // 4) Distinguish short author name query vs freeform bio/CV snippet
  const hasNewline = /[\r\n]/.test(trimmed);
  const hasBioPunct = /[,，;；。：:|/()@!?]/.test(trimmed);
  const hasDigits = /\d/.test(trimmed);
  const hasDomainSignal = DOMAIN_TOPICS.some(t => t.patterns.some(re => re.test(trimmed)));
  const hasCountrySignal = Object.values(COUNTRY_INFO).some(c => c.patterns.some(re => re.test(trimmed)));
  const hasBioSignal = BIO_SIGNAL_RE.test(trimmed);

  if (!hasNewline && !hasBioPunct && !hasDigits && !hasBioSignal && !hasDomainSignal && !hasCountrySignal && trimmed.length <= 45) {
    // 2-4 Latin name words (e.g. "Fei-Fei Li", "Marie Curie", "Yann LeCun")
    const isLatinName = /^[A-Za-zÀ-ÖØ-öø-ÿ.'-]{2,}(?:\s+[A-Za-zÀ-ÖØ-öø-ÿ.'-]+){1,3}$/.test(trimmed);
    // 2-4 CJK characters (e.g. "施一公", "颜宁")
    const isCjkName = /^[\u4e00-\u9fff]{2,4}$/.test(trimmed);
    if (isLatinName || isCjkName) {
      return {
        kind: 'name',
        nameGuess: trimmed,
        text: trimmed,
        raw,
      };
    }
  }

  return {
    kind: 'bio',
    text: trimmed,
    raw,
  };
}

// --- 2. Text & Profile Inference Helpers ---

function detectStageFromText(text) {
  const s = String(text || '');
  if (!s.trim()) return { stage: null, confidence: 'low' };

  // Order matters carefully! E.g. "PhD student looking for postdoc" -> phd_final, not postdoc.
  const rules = [
    {
      stage: 'phd_final',
      confidence: 'high',
      patterns: [
        /\b(?:final[- ]year|last[- ]year|graduating|4th[- ]year|5th[- ]year|6th[- ]year|fourth[- ]year|fifth[- ]year|senior)\s+(?:[a-z&/-]+\s+){0,3}(?:ph\.?d\.?|doctoral|dphil)\b/i,
        /\b(?:ph\.?d\.?|doctoral|dphil)\b[^.\n]{0,80}\b(?:graduat\w*|defend\w*|finishing|completing|(?:looking|preparing|applying)\s+for\s+(?:a\s+|an\s+|international\s+|overseas\s+|global\s+)?postdoc(?:toral)?|seeking\s+(?:a\s+|an\s+|international\s+|overseas\s+|global\s+)?postdoc(?:toral)?|postdoc(?:toral)?\s+(?:fellowships?|positions?|grants?|roles?)|final year)\b/i,
        /\b(?:about to defend|defending my ph\.?d\.?|expecting (?:my )?ph\.?d\.?|ph\.?d\.? expected)\b/i,
        /应届.{0,8}博士|即将毕业的?博士|高年级.{0,6}博士|博四|博五|博六|博士即将毕业|博士.*?(?:找|申请|准备申请).{0,6}博(?:士)?后/,
      ],
    },
    {
      stage: 'phd_student',
      confidence: 'high',
      patterns: [
        /\b(?:1st|2nd|3rd|first|second|third)[- ]year\s+(?:[a-z&/-]+\s+){0,3}(?:ph\.?d\.?|doctoral|dphil)\b/i,
        /\b(?:ph\.?d\.?\s+(?:student|candidate|researcher|fellow)|doctoral\s+(?:student|candidate|researcher|fellow)|dphil\s+(?:student|candidate)|pursuing (?:a )?ph\.?d\.?|enrolled in (?:a )?ph\.?d\.?)\b/i,
        /在读.{0,8}博士|博士生|博士研究生|攻读博士|博一|博二|博三|读博/,
      ],
    },
    {
      stage: 'masters',
      confidence: 'high',
      patterns: [
        /\b(?:master'?s?\s+(?:student|candidate)|msc\s+student|m\.?s\.?\s+student|ma\s+student|mphil\s+(?:student|candidate)|graduate student \(master\))\b/i,
        /硕士生|在读硕士|硕士研究生|研一|研二|研三|攻读硕士/,
      ],
    },
    {
      stage: 'postdoc',
      confidence: 'high',
      patterns: [
        /\b(?:postdoc|post-?doctoral(?:\s+(?:researcher|fellow|associate|scholar))?)\b/i,
        /博士后|在站博后|博后/,
      ],
    },
    {
      stage: 'early_career',
      confidence: 'high',
      patterns: [
        /\b(?:assistant professor|junior faculty|lecturer|early[- ]career(?:\s+researcher|\s+scholar|\s+scientist)?|junior group leader|research associate|research scientist|research fellow)\b/i,
        /助理教授|青年学者|青年研究者|青年教师|讲师|副研究员|特任副研究员|青椒/,
      ],
    },
    {
      stage: 'faculty',
      confidence: 'high',
      patterns: [
        /\b(?:full professor|associate professor|professor|principal investigator|\bpi\b|group leader|lab head|chair professor|tenured faculty|faculty member|senior scientist|senior researcher)\b/i,
        /教授|副教授|研究员|课题组长|团队负责人|博导|首席专家/,
      ],
    },
    // Weaker fallback: mentions PhD without student/postdoc/prof
    {
      stage: 'phd_student',
      confidence: 'medium',
      patterns: [/\b(?:ph\.?d\.?|doctoral)\b/i, /博士/],
    },
  ];

  for (const rule of rules) {
    if (rule.patterns.some(re => re.test(s))) {
      return { stage: rule.stage, confidence: rule.confidence };
    }
  }
  return { stage: null, confidence: 'low' };
}

function detectDisciplinesAndKeywords(text) {
  const s = String(text || '');
  const matchedTopics = [];
  let natHits = 0;
  let socHits = 0;

  for (const topic of DOMAIN_TOPICS) {
    if (topic.patterns.some(re => re.test(s))) {
      matchedTopics.push(topic.key);
      if (topic.discipline === 'natural') natHits++;
      else if (topic.discipline === 'social') socHits++;
      else {
        natHits += 0.5;
        socHits += 0.5;
      }
    }
  }

  // Broad discipline markers even if no specific subfield keyword matched
  if (/\b(?:stem|natural sciences|science and engineering|physical sciences|life sciences)\b|自然科学|理工科|理工医|工科|理科/i.test(s)) {
    natHits += 1;
  }
  if (/\b(?:social sciences|humanities|arts and humanities|liberal arts)\b|社会科学|人文社科|人文学科|文科|社科/i.test(s)) {
    socHits += 1;
  }

  let disciplines;
  if (natHits > 0 && socHits === 0) disciplines = ['natural'];
  else if (socHits > 0 && natHits === 0) disciplines = ['social'];
  else disciplines = ['natural', 'social'];

  return {
    disciplines,
    keywords: [...new Set(matchedTopics)].slice(0, 8),
    hasDisciplineSignal: natHits > 0 || socHits > 0,
  };
}

function detectLocationAndScope(text) {
  const s = String(text || '');
  let currentCountry = '';
  let currentProvince = '';
  const targetRegions = [];

  // Detect Chinese province/city first
  for (const item of CN_PROVINCE_PATTERNS) {
    if (item.pattern.test(s)) {
      currentProvince = item.province;
      currentCountry = 'CN';
      break;
    }
  }

  // Detect country mentions (distinguish "looking for / moving to / in <target>" vs current location)
  const targetIntentRe = /(?:looking for|seeking|applying (?:to|in)|moving to|relocat\w* to|want to go to|target(?:ing)?|打算去|赴|前往|申请)[^.,;。\n]{0,40}/ig;
  const targetSegments = [...s.matchAll(targetIntentRe)].map(m => m[0]).join(' ');

  for (const [code, info] of Object.entries(COUNTRY_INFO)) {
    if (targetSegments && info.patterns.some(re => re.test(targetSegments))) {
      targetRegions.push(info.zh);
    }
    if (!currentCountry && code !== 'EU' && info.patterns.some(re => re.test(s))) {
      // Avoid setting currentCountry from a purely target-intent phrase if another country exists
      const outsideTarget = targetSegments ? s.replace(targetIntentRe, ' ') : s;
      if (info.patterns.some(re => re.test(outsideTarget))) {
        currentCountry = code;
      }
    }
  }

  // If still no currentCountry, fall back to any matched non-EU country, then EU if explicitly mentioned outside target intent
  if (!currentCountry) {
    for (const [code, info] of Object.entries(COUNTRY_INFO)) {
      if (code === 'EU') continue;
      if (info.patterns.some(re => re.test(s))) {
        currentCountry = code;
        break;
      }
    }
  }
  if (!currentCountry) {
    const outsideTarget = targetSegments ? s.replace(targetIntentRe, ' ') : s;
    if (COUNTRY_INFO.EU.patterns.some(re => re.test(outsideTarget))) {
      currentCountry = 'EU';
    }
  }

  // Detect explicit scope preference
  let targetScope = 'global';
  if (/\b(?:overseas only|international only|abroad only)\b|仅境外|只看境外|仅国际|出国留学|赴海外/i.test(s)) {
    targetScope = 'overseas';
  } else if (/\b(?:china only|domestic only)\b|仅国内|只看国内/i.test(s)) {
    targetScope = 'domestic';
  }

  return {
    currentCountry,
    currentProvince,
    targetScope,
    targetRegions: [...new Set(targetRegions)],
  };
}

/**
 * Deterministic local parser for pasted LinkedIn/CV/bio text.
 */
export function extractProfileFromText(text, options = {}) {
  const s = String(text || '').trim();
  const { stage: detectedStage, confidence: stageConf } = detectStageFromText(s);
  const { disciplines, keywords, hasDisciplineSignal } = detectDisciplinesAndKeywords(s);
  const { currentCountry, currentProvince, targetScope, targetRegions } = detectLocationAndScope(s);

  const stage = detectedStage || options.defaultStage || 'phd_student';
  const confidence = detectedStage && (keywords.length > 0 || hasDisciplineSignal)
    ? 'high'
    : detectedStage || keywords.length > 0 || hasDisciplineSignal
      ? 'medium'
      : 'low';

  const notes = { zh: [], en: [] };
  if (!detectedStage) {
    notes.zh.push('未在文本中明确识别到职业阶段，默认按“在读博士生”匹配，可在上方标签一键切换。');
    notes.en.push('Career stage was not explicitly detected; defaulted to PhD Student — adjust the stage pill above anytime.');
  }

  return {
    source: 'bio',
    displayName: options.displayName || '',
    affiliation: '',
    orcid: '',
    openAlexId: '',
    stage,
    disciplines,
    keywords,
    currentCountry,
    currentProvince,
    targetScope,
    targetRegions,
    worksCount: null,
    confidence,
    notes,
    rawSummary: s.slice(0, 240),
  };
}

// --- 3. Live Public Profile Fetchers (ORCID + OpenAlex) ---

function makeError(code, zh, en, cause) {
  const err = new Error(en);
  err.code = code;
  err.userMessage = { zh, en };
  if (cause) err.cause = cause;
  return err;
}

async function fetchJsonWithTimeout(url, headers, fetchImpl, timeoutMs = DEFAULT_TIMEOUT_MS) {
  if (typeof fetchImpl !== 'function') {
    throw makeError('FETCH_FAILED', '当前环境不支持网络请求。', 'Fetch API is unavailable in this environment.');
  }
  const hasAbort = typeof AbortController === 'function';
  const controller = hasAbort ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetchImpl(url, {
      headers,
      signal: controller ? controller.signal : undefined,
    });
    if (res.status === 404) {
      throw makeError('NOT_FOUND', '未找到对应的公开学者档案。', 'Public researcher profile not found (404).');
    }
    if (!res.ok) {
      throw makeError('FETCH_FAILED', `接口返回错误状态（HTTP ${res.status}）。`, `Upstream API returned HTTP ${res.status}.`);
    }
    return await res.json();
  } catch (err) {
    if (err && err.code) throw err;
    if (err && err.name === 'AbortError') {
      throw makeError('TIMEOUT', '公开档案接口请求超时，请稍后重试或改用简介匹配。', 'Profile request timed out. Please retry or paste a short bio.', err);
    }
    throw makeError('FETCH_FAILED', '无法连接公开学术档案接口，请检查网络或改用简介匹配。', 'Could not reach the public researcher API. Check connectivity or paste a short bio.', err);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function extractOrcidAffiliations(groups, summaryKey) {
  if (!Array.isArray(groups)) return [];
  const items = [];
  for (const g of groups) {
    const summaries = g?.summaries || [];
    for (const entry of summaries) {
      const s = entry?.[summaryKey];
      if (!s) continue;
      const startYear = Number(s['start-date']?.year?.value) || null;
      const endYear = Number(s['end-date']?.year?.value) || null;
      items.push({
        role: s['role-title'] || '',
        department: s['department-name'] || '',
        org: s.organization?.name || '',
        country: (s.organization?.address?.country || '').toUpperCase(),
        city: s.organization?.address?.city || '',
        startYear,
        endYear,
      });
    }
  }
  // Sort active (no endYear) first, then most recent endYear/startYear
  items.sort((a, b) => {
    const aActive = a.endYear === null ? 1 : 0;
    const bActive = b.endYear === null ? 1 : 0;
    if (aActive !== bActive) return bActive - aActive;
    return (b.endYear || b.startYear || 0) - (a.endYear || a.startYear || 0);
  });
  return items;
}

function classifyOpenAlexDisciplines(domains = [], fields = []) {
  const joined = [...domains, ...fields].join(' ').toLowerCase();
  const hasNat = /physical sciences|life sciences|health sciences|computer science|engineering|mathematics|physics|chemistry|biology|medicine|environmental|materials|neuroscience|biochemistry|earth/.test(joined);
  const hasSoc = /social sciences|arts and humanities|economics|psychology|business|law|sociology|political|history|philosophy|education|linguistics/.test(joined);
  if (hasNat && !hasSoc) return ['natural'];
  if (hasSoc && !hasNat) return ['social'];
  if (hasNat && hasSoc) return ['natural', 'social'];
  return [];
}

function inferStageFromCareerData({ employments = [], educations = [], bioText = '', worksCount = null, firstPubYear = null, lastPubYear = null, currentYear = new Date().getUTCFullYear() }) {
  // 1) Check active employment roles first
  const activeEmp = employments.filter(e => e.endYear === null || e.endYear >= currentYear);
  for (const emp of activeEmp) {
    const roleText = `${emp.role} ${emp.department}`;
    const detected = detectStageFromText(roleText);
    if (detected.stage) return { stage: detected.stage, confidence: 'high' };
  }

  // 2) Check active education roles (PhD / Master's)
  const activeEdu = educations.filter(e => e.endYear === null || e.endYear >= currentYear);
  for (const edu of activeEdu) {
    const eduText = `${edu.role} ${edu.department}`;
    if (/\b(?:ph\.?d\.?|doctoral|dphil|doctorate)\b|博士/i.test(eduText)) {
      const yearsIn = edu.startYear ? currentYear - edu.startYear : null;
      const finishingSoon = (edu.endYear && edu.endYear <= currentYear + 1) || (yearsIn !== null && yearsIn >= 3);
      return { stage: finishingSoon ? 'phd_final' : 'phd_student', confidence: 'high' };
    }
    if (/\b(?:master|msc|m\.?s\.?|ma|mphil)\b|硕士/i.test(eduText)) {
      return { stage: 'masters', confidence: 'high' };
    }
  }

  // 3) Check biography text if present
  if (bioText) {
    const fromBio = detectStageFromText(bioText);
    if (fromBio.stage) return fromBio;
  }

  // 4) Check completed PhD graduation year
  const phdEdu = educations.find(e => /\b(?:ph\.?d\.?|doctoral|dphil|doctorate)\b|博士/i.test(`${e.role} ${e.department}`));
  if (phdEdu && phdEdu.endYear) {
    const yearsSince = currentYear - phdEdu.endYear;
    if (yearsSince < 0) return { stage: yearsSince === -1 ? 'phd_final' : 'phd_student', confidence: 'medium' };
    if (yearsSince === 0) return { stage: 'phd_final', confidence: 'medium' };
    if (yearsSince <= 3) return { stage: 'postdoc', confidence: 'medium' };
    if (yearsSince <= 7) return { stage: 'early_career', confidence: 'medium' };
    return { stage: 'faculty', confidence: 'medium' };
  }

  // 5) Check past employment titles if no active ones had endYear omitted
  for (const emp of employments) {
    const detected = detectStageFromText(`${emp.role} ${emp.department}`);
    if (detected.stage) return { stage: detected.stage, confidence: 'medium' };
  }

  // 6) Fallback heuristic from OpenAlex publication history
  if (typeof worksCount === 'number' || firstPubYear) {
    const span = firstPubYear && lastPubYear ? Math.max(0, lastPubYear - firstPubYear) : null;
    const count = worksCount ?? 0;
    if ((span !== null && span >= 10) || count >= 40) return { stage: 'faculty', confidence: 'low' };
    if ((span !== null && span >= 6) || count >= 18) return { stage: 'early_career', confidence: 'low' };
    if ((span !== null && span >= 3) || count >= 6) return { stage: 'postdoc', confidence: 'low' };
    return { stage: 'phd_student', confidence: 'low' };
  }

  return { stage: 'phd_student', confidence: 'low' };
}

function mapOpenAlexCandidate(raw) {
  const rawOrcid = raw?.orcid || '';
  const orcid = normalizeOrcidId(rawOrcid) || '';
  const inst = raw?.last_known_institutions?.[0] || raw?.last_known_institution || raw?.affiliations?.[0]?.institution || null;
  const topics = Array.isArray(raw?.topics)
    ? raw.topics.slice(0, 8).map(t => t?.display_name).filter(Boolean)
    : Array.isArray(raw?.x_concepts)
      ? raw.x_concepts.slice(0, 8).map(c => c?.display_name).filter(Boolean)
      : [];
  const domains = Array.isArray(raw?.topics)
    ? [...new Set(raw.topics.slice(0, 8).flatMap(t => [t?.domain?.display_name, t?.field?.display_name]).filter(Boolean))]
    : [];
  const years = Array.isArray(raw?.counts_by_year)
    ? raw.counts_by_year.filter(y => (y?.works_count || 0) > 0).map(y => Number(y.year)).filter(Boolean)
    : [];
  const firstPubYear = years.length ? Math.min(...years) : null;
  const lastPubYear = years.length ? Math.max(...years) : null;

  return {
    openAlexId: raw?.id || '',
    displayName: raw?.display_name || '',
    affiliation: inst?.display_name || '',
    countryCode: (inst?.country_code || '').toUpperCase(),
    orcid,
    worksCount: typeof raw?.works_count === 'number' ? raw.works_count : 0,
    citedByCount: typeof raw?.cited_by_count === 'number' ? raw.cited_by_count : 0,
    topics,
    domains,
    firstPubYear,
    lastPubYear,
  };
}

/**
 * Searches OpenAlex for matching author profiles.
 */
export async function searchOpenAlexAuthors(query, fetchImpl = globalThis.fetch, options = {}) {
  const q = String(query || '').trim();
  if (!q) return [];
  const perPage = Math.max(1, Math.min(10, Number(options.perPage) || 5));
  const url = `https://api.openalex.org/authors?search=${encodeURIComponent(q)}&per-page=${perPage}`;
  const data = await fetchJsonWithTimeout(url, { Accept: 'application/json' }, fetchImpl, options.timeoutMs || DEFAULT_TIMEOUT_MS);
  const results = Array.isArray(data?.results) ? data.results : [];
  return results.map(mapOpenAlexCandidate);
}

/**
 * Converts a candidate from `searchOpenAlexAuthors` into a unified `ResearcherProfile`.
 */
export function profileFromOpenAlexAuthor(author, overrides = {}) {
  const a = author || {};
  const topicText = [...(a.topics || []), ...(a.domains || []), a.affiliation || ''].join(' ');
  const fromText = detectDisciplinesAndKeywords(topicText);
  const fromOpenAlex = classifyOpenAlexDisciplines(a.domains || [], a.topics || []);
  const disciplines = fromOpenAlex.length ? fromOpenAlex : fromText.disciplines;

  // Prefer canonical keywords + concise OpenAlex topics
  const rawKeywords = [...fromText.keywords, ...(a.topics || []).slice(0, 4).map(t => String(t).toLowerCase())];
  const keywords = [...new Set(rawKeywords.filter(Boolean))].slice(0, 8);

  const stageGuess = inferStageFromCareerData({
    worksCount: typeof a.worksCount === 'number' ? a.worksCount : null,
    firstPubYear: a.firstPubYear ?? null,
    lastPubYear: a.lastPubYear ?? null,
    currentYear: optionsCurrentYear(overrides.today),
  });

  const loc = detectLocationAndScope(a.affiliation || '');
  const currentCountry = (a.countryCode || loc.currentCountry || '').toUpperCase();

  return {
    source: 'openalex',
    displayName: a.displayName || '',
    affiliation: a.affiliation || '',
    orcid: a.orcid || '',
    openAlexId: a.openAlexId || '',
    stage: overrides.stage || stageGuess.stage,
    disciplines: overrides.disciplines || disciplines,
    keywords: overrides.keywords || keywords,
    currentCountry: overrides.currentCountry ?? currentCountry,
    currentProvince: overrides.currentProvince ?? (currentCountry === 'CN' ? loc.currentProvince : ''),
    targetScope: overrides.targetScope || 'global',
    targetRegions: overrides.targetRegions || [],
    worksCount: typeof a.worksCount === 'number' ? a.worksCount : null,
    confidence: stageGuess.confidence,
    notes: {
      zh: ['已根据 OpenAlex 论文主题生成画像；职业阶段为估算值，可在上方标签一键调整。'],
      en: ['Built from OpenAlex publication topics; career stage is estimated — refine the stage pill above if needed.'],
    },
  };
}

function optionsCurrentYear(today) {
  if (typeof today === 'string' && /^\d{4}/.test(today)) return Number(today.slice(0, 4));
  return Number(shanghaiToday().slice(0, 4));
}

/**
 * Fetches public ORCID record + enriches with OpenAlex author data in parallel,
 * degrading gracefully if either API fails or times out.
 */
export async function fetchOrcidProfile(orcidInput, fetchImpl = globalThis.fetch, options = {}) {
  const orcidId = normalizeOrcidId(orcidInput);
  if (!orcidId) {
    throw makeError(
      'INVALID_ORCID',
      'ORCID 编号格式无效，应为 0000-0000-0000-0000 格式。',
      'Invalid ORCID ID format. Expected 0000-0000-0000-0000.'
    );
  }

  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
  const orcidUrl = `https://pub.orcid.org/v3.0/${orcidId}/record`;
  const openAlexUrl = `https://api.openalex.org/authors/https://orcid.org/${orcidId}`;

  const [orcidRes, openAlexRes] = await Promise.allSettled([
    fetchJsonWithTimeout(orcidUrl, { Accept: 'application/json' }, fetchImpl, timeoutMs),
    fetchJsonWithTimeout(openAlexUrl, { Accept: 'application/json' }, fetchImpl, timeoutMs),
  ]);

  const orcidData = orcidRes.status === 'fulfilled' ? orcidRes.value : null;
  const openAlexRaw = openAlexRes.status === 'fulfilled' ? openAlexRes.value : null;

  if (!orcidData && !openAlexRaw) {
    const bothNotFound = orcidRes.reason?.code === 'NOT_FOUND' && openAlexRes.reason?.code === 'NOT_FOUND';
    if (bothNotFound) {
      throw makeError(
        'NOT_FOUND',
        `未在 ORCID 或 OpenAlex 找到 ${orcidId} 的公开记录，请确认编号或档案公开设置。`,
        `No public profile found for ORCID ${orcidId} in ORCID or OpenAlex. Check the ID or visibility settings.`
      );
    }
    throw makeError(
      'FETCH_FAILED',
      '暂时无法读取 ORCID 和 OpenAlex 公开接口，请稍后重试或粘贴简介匹配。',
      'Could not fetch from ORCID or OpenAlex right now. Please retry or paste a short bio.'
    );
  }

  const notes = { zh: [], en: [] };
  if (!orcidData && openAlexRaw) {
    notes.zh.push('ORCID 接口暂不可用，已自动使用 OpenAlex 公开学者档案补全。');
    notes.en.push('ORCID API was unavailable; automatically fell back to OpenAlex author data.');
  } else if (orcidData && !openAlexRaw) {
    notes.zh.push('未在 OpenAlex 查到补充主题，已基于 ORCID 公开资料生成画像。');
    notes.en.push('OpenAlex enrichment unavailable; profile built directly from your ORCID record.');
  }

  const oa = openAlexRaw ? mapOpenAlexCandidate(openAlexRaw) : null;

  // Extract ORCID person fields
  const person = orcidData?.person || {};
  const creditName = person.name?.['credit-name']?.value || '';
  const givenName = person.name?.['given-names']?.value || '';
  const familyName = person.name?.['family-name']?.value || '';
  const orcidName = creditName || [givenName, familyName].filter(Boolean).join(' ');
  const bioText = person.biography?.content || '';
  const orcidKeywords = Array.isArray(person.keywords?.keyword)
    ? person.keywords.keyword.map(k => k?.content).filter(Boolean)
    : [];

  const activities = orcidData?.['activities-summary'] || {};
  const employments = extractOrcidAffiliations(activities.employments?.['affiliation-group'], 'employment-summary');
  const educations = extractOrcidAffiliations(activities.educations?.['affiliation-group'], 'education-summary');
  const workGroups = Array.isArray(activities.works?.group) ? activities.works.group : [];
  const workTitles = workGroups
    .slice(0, 12)
    .map(g => g?.['work-summary']?.[0]?.title?.title?.value)
    .filter(Boolean);

  const primaryAff = employments[0] || educations[0] || null;
  const displayName = orcidName || oa?.displayName || '';
  const affiliation = primaryAff?.org || oa?.affiliation || '';

  const textForLocation = [affiliation, primaryAff?.city, bioText].filter(Boolean).join(' ');
  const detectedLoc = detectLocationAndScope(textForLocation);
  const currentCountry = (primaryAff?.country || oa?.countryCode || detectedLoc.currentCountry || '').toUpperCase();
  const currentProvince = currentCountry === 'CN' ? detectedLoc.currentProvince : '';

  const combinedText = [
    bioText,
    ...orcidKeywords,
    ...employments.slice(0, 3).map(e => `${e.role} ${e.department} ${e.org}`),
    ...educations.slice(0, 3).map(e => `${e.role} ${e.department} ${e.org}`),
    ...workTitles,
    ...(oa?.topics || []),
  ].join(' ');

  const textSignals = detectDisciplinesAndKeywords(combinedText);
  const oaDisciplines = oa ? classifyOpenAlexDisciplines(oa.domains, oa.topics) : [];

  let disciplines;
  if (textSignals.hasDisciplineSignal && oaDisciplines.length === 1 && textSignals.disciplines.length === 2) {
    disciplines = oaDisciplines;
  } else if (textSignals.hasDisciplineSignal) {
    disciplines = textSignals.disciplines;
  } else if (oaDisciplines.length) {
    disciplines = oaDisciplines;
  } else {
    disciplines = ['natural', 'social'];
  }

  // Merge keywords: canonical taxonomy hits + ORCID explicit keywords + top OpenAlex topics
  const mergedKeywords = [];
  for (const kw of [...textSignals.keywords, ...orcidKeywords.slice(0, 4), ...(oa?.topics || []).slice(0, 4)]) {
    const clean = String(kw || '').trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (!mergedKeywords.some(existing => existing.toLowerCase() === lower)) {
      mergedKeywords.push(clean);
    }
    if (mergedKeywords.length >= 8) break;
  }

  const stageResult = inferStageFromCareerData({
    employments,
    educations,
    bioText,
    worksCount: oa?.worksCount ?? (workGroups.length || null),
    firstPubYear: oa?.firstPubYear ?? null,
    lastPubYear: oa?.lastPubYear ?? null,
    currentYear: optionsCurrentYear(options.today),
  });

  return {
    source: 'orcid',
    displayName,
    affiliation,
    orcid: orcidId,
    openAlexId: oa?.openAlexId || '',
    stage: stageResult.stage,
    disciplines,
    keywords: mergedKeywords,
    currentCountry,
    currentProvince,
    targetScope: 'global',
    targetRegions: [],
    worksCount: oa?.worksCount ?? (workGroups.length || null),
    confidence: stageResult.confidence,
    notes,
  };
}

// --- 4. Opportunity Matching & Ranking Engine ---

const BROAD_FIELD_RE = /全学科|不限学科|多学科|各学科|所有学科|跨学科|学科交叉|自然科学各领域|基础研究|人文与社会科学|哲学社会科学各|页面未限定学科|不限专业|all disciplines|interdisciplinary|any discipline|all fields|all sciences|natural sciences.*social sciences/i;
const BROAD_STRICT_RE = /全学科|不限学科|多学科|各学科|所有学科|自然科学各领域|哲学社会科学各|页面未限定学科|不限专业|all disciplines|any discipline|all fields|all sciences/i;

const RELATED_TOPICS = {
  'artificial intelligence': ['computer science', 'robotics'],
  'computer science': ['artificial intelligence', 'robotics', 'engineering', 'semiconductors'],
  'semiconductors': ['computer science', 'engineering', 'physics', 'materials science', 'quantum'],
  'robotics': ['artificial intelligence', 'computer science', 'engineering'],
  'mathematics': ['computer science', 'artificial intelligence', 'physics', 'economics'],
  'quantum': ['physics', 'computer science', 'mathematics', 'semiconductors', 'materials science'],
  'physics': ['quantum', 'mathematics', 'materials science', 'chemistry', 'engineering', 'energy'],
  'chemistry': ['materials science', 'biology', 'medicine', 'energy', 'climate & environment'],
  'materials science': ['chemistry', 'physics', 'engineering', 'energy', 'semiconductors'],
  'biology': ['medicine', 'bioinformatics', 'neuroscience', 'chemistry'],
  'neuroscience': ['biology', 'medicine', 'psychology'],
  'medicine': ['biology', 'neuroscience', 'public health', 'bioinformatics', 'chemistry'],
  'bioinformatics': ['biology', 'computer science', 'artificial intelligence', 'medicine', 'mathematics'],
  'ecology & conservation': ['climate & environment', 'biology', 'agriculture'],
  'climate & environment': ['ecology & conservation', 'energy', 'agriculture', 'chemistry', 'engineering'],
  'energy': ['climate & environment', 'materials science', 'engineering', 'chemistry', 'physics'],
  'engineering': ['computer science', 'robotics', 'materials science', 'energy', 'semiconductors', 'physics'],
  'agriculture': ['biology', 'ecology & conservation', 'climate & environment'],
  'economics': ['political science', 'sociology', 'mathematics', 'law'],
  'political science': ['economics', 'sociology', 'law', 'humanities', 'public health'],
  'sociology': ['political science', 'economics', 'psychology', 'humanities', 'education', 'public health'],
  'psychology': ['neuroscience', 'sociology', 'education', 'public health', 'medicine'],
  'education': ['psychology', 'sociology', 'humanities'],
  'law': ['political science', 'economics', 'sociology', 'humanities'],
  'humanities': ['sociology', 'political science', 'education', 'law'],
  'public health': ['medicine', 'sociology', 'psychology', 'political science', 'biology'],
};

function stripExclusionClauses(text) {
  return String(text || '')
    .replace(/（[^）]*(?:不含|除外|另有限制|不包含|不包括)[^）]*）/g, ' ')
    .replace(/\([^)]*(?:excl\.?|excluding|not including|except|without)[^)]*\)/gi, ' ');
}

function resolveCanonicalTopic(kw) {
  const raw = String(kw || '').trim();
  const lower = raw.toLowerCase();
  if (!lower) return null;
  const direct = DOMAIN_TOPICS.find(t => t.key === lower || t.zh === raw || t.en.toLowerCase() === lower);
  if (direct) return direct;
  return DOMAIN_TOPICS.find(t => t.patterns.some(re => re.test(raw))) || null;
}

function localizeKeyword(kw, lang) {
  const topic = resolveCanonicalTopic(kw);
  if (topic) return lang === 'en' ? topic.en : topic.zh;
  if (lang === 'en' && /[\u4e00-\u9fff]/.test(String(kw || ''))) return '';
  return String(kw || '').trim();
}

function countryDisplayName(zhCountry, lang) {
  if (!zhCountry) return '';
  if (lang !== 'en') return zhCountry;
  const code = ZH_TO_COUNTRY_CODE[zhCountry];
  if (code && COUNTRY_INFO[code]) return COUNTRY_INFO[code].en;
  if (zhCountry === '多国') return 'Global / Multi-country';
  if (/[\u4e00-\u9fff]/.test(zhCountry)) return 'International';
  return zhCountry;
}

function buildRecordSearchCorpus(record, i18nEntry) {
  const parts = [
    record.name,
    record.org,
    record.fields,
    record.summary,
    record.eligibility,
    record.geographyNote,
  ];
  if (i18nEntry) {
    parts.push(i18nEntry.name, i18nEntry.org, i18nEntry.fields, i18nEntry.summary, i18nEntry.eligibility, i18nEntry.geographyNote);
  }
  return parts.filter(Boolean).join(' ');
}

function buildRecordTopicTexts(record, i18nEntry) {
  const primaryParts = [
    stripExclusionClauses(record.fields),
    record.name,
  ];
  const secondaryParts = [
    stripExclusionClauses(record.summary),
  ];
  if (i18nEntry) {
    primaryParts.push(stripExclusionClauses(i18nEntry.fields), i18nEntry.name);
    secondaryParts.push(stripExclusionClauses(i18nEntry.summary));
  }
  return {
    primary: primaryParts.filter(Boolean).join(' '),
    secondary: secondaryParts.filter(Boolean).join(' '),
  };
}

function isPostdocFocusedRecord(record, corpus) {
  const audience = record.audience || [];
  if (record.category === '博士后') return true;
  const name = String(record.name || '');
  const mentionsPostdoc = /postdoc|博士后/i.test(name);
  const alsoDoctoralStudent = /doctoral candidates|phd students?|博士生/i.test(name);
  if (mentionsPostdoc && !alsoDoctoralStudent) return true;
  if (!audience.includes('博士生') && (audience.includes('博士后') || audience.includes('应届博士'))) return true;
  if (audience.includes('博士生') && /must hold a phd before|须在入站前取得博士学位|已获博士学位|博士后研究/.test(corpus.toLowerCase()) && !/在读博士|doctoral candidates|enrolled phd|current phd|during.*phd|dissertation fellowship/i.test(corpus)) {
    return true;
  }
  return false;
}

function scoreStageFit(profileStage, record, corpus, lang) {
  const audience = Array.isArray(record.audience) ? record.audience : [];
  const hasPhd = audience.includes('博士生');
  const hasGradPhd = audience.includes('应届博士');
  const hasPostdoc = audience.includes('博士后');
  const hasYouth = audience.includes('青年研究者');
  const hasFaculty = audience.includes('在职科研人员');
  const hasPi = audience.includes('团队负责人');
  const hasMasters = audience.includes('硕士生');

  const postdocFocused = isPostdocFocusedRecord(record, corpus);
  const en = lang === 'en';
  let score = 0;
  let reason = '';
  let caveat = '';
  let stageCaveat = false;

  switch (profileStage) {
    case 'phd_student': {
      if (hasPhd && !postdocFocused) {
        // True during-PhD fellowships/grants rank highest
        const phdDedicated = audience.length <= 2 || /phd fellowship|graduate fellowship|graduate scholarship|doctoral|dissertation|博士生|博士研究生|联合培养|奖学金/i.test(record.name + ' ' + (record.summary || ''));
        score = phdDedicated ? 38 : 31;
        reason = en ? 'Open to current PhD students' : '面向在读博士生';
      } else if (hasPhd && postdocFocused) {
        score = 16;
        stageCaveat = true;
        caveat = en
          ? 'Postdoc fellowship (usually requires PhD before start — better for final-year PhDs)'
          : '属博士后项目（通常需入站前获博士学位，更适合高年级/应届博士提前准备）';
      } else if (hasGradPhd) {
        score = 12;
        stageCaveat = true;
        caveat = en
          ? 'Targets graduating PhDs — plan ahead for your final year'
          : '面向应届博士，建议在毕业前一年提前规划';
      } else {
        return { score: 0, excluded: true, reason: '', caveat: '', stageCaveat: false };
      }
      break;
    }

    case 'phd_final': {
      if (hasGradPhd) {
        score = 38;
        reason = en ? 'Directly fits graduating / final-year PhDs' : '直接面向应届博士';
      } else if (postdocFocused && (hasPostdoc || hasPhd)) {
        score = 36;
        reason = en ? 'Postdoc fellowship suited for final-year PhDs' : '适合应届博士衔接申请博士后';
        if (/defend|hold a phd|取得博士学位|毕业前/i.test(corpus)) {
          caveat = en ? 'Verify PhD defense/award timing requirement' : '需核对博士答辩/授位时间节点要求';
        }
      } else if (hasPhd) {
        score = 33;
        reason = en ? 'Open to PhD candidates' : '面向在读博士生';
      } else if (hasPostdoc) {
        score = 31;
        reason = en ? 'Postdoc track to plan for after defense' : '博士后通道，适合毕业衔接申请';
        caveat = en ? 'Check whether you can apply before PhD defense' : '需核实是否允许答辩前提前递交';
      } else if (hasYouth && !hasPi) {
        score = 16;
        stageCaveat = true;
        caveat = en ? 'Early-career call — confirm if pre-graduation PhDs qualify' : '青年研究者项目，需核实应届博士是否可申报';
      } else {
        return { score: 0, excluded: true, reason: '', caveat: '', stageCaveat: false };
      }
      break;
    }

    case 'postdoc': {
      if (hasPostdoc) {
        score = record.category === '博士后' || record.category === '青年人才' ? 38 : 35;
        reason = en ? 'Open to postdoctoral researchers' : '面向博士后阶段';
      } else if (hasYouth) {
        score = 30;
        reason = en ? 'Open to early-career researchers' : '面向青年研究者';
        if (hasFaculty && !hasPostdoc) {
          caveat = en ? 'Check whether postdoctoral contracts qualify as host-eligible' : '需核实博士后在站身份是否符合依托申报资格';
        }
      } else if (hasGradPhd) {
        score = 16;
        stageCaveat = true;
        caveat = en ? 'Targeted at graduating PhDs — check PhD-year limit' : '侧重应届博士，需核对毕业年限限制';
      } else if (hasFaculty) {
        score = 12;
        stageCaveat = true;
        caveat = en ? 'Primarily for employed researchers — verify postdoc eligibility' : '主要面向在职科研人员，需核实博士后是否可作为负责人申报';
      } else {
        return { score: 0, excluded: true, reason: '', caveat: '', stageCaveat: false };
      }
      break;
    }

    case 'early_career': {
      if (hasYouth) {
        score = 38;
        reason = en ? 'Matches early-career researcher stage' : '匹配青年研究者阶段';
      } else if (hasFaculty) {
        score = 33;
        reason = en ? 'Open to employed researchers / junior faculty' : '面向在职科研人员';
      } else if (hasPostdoc) {
        score = 25;
        reason = en ? 'Open to postdocs & early-career scholars' : '覆盖博士后及早期独立研究者';
        caveat = en ? 'Check post-PhD years cap & host requirements' : '需核对博士毕业年限与依托单位要求';
      } else if (hasPi) {
        score = 22;
        reason = en ? 'Open to independent PIs' : '面向项目 / 团队负责人';
      } else {
        return { score: 0, excluded: true, reason: '', caveat: '', stageCaveat: false };
      }
      break;
    }

    case 'faculty': {
      if (hasFaculty || hasPi) {
        score = hasFaculty && hasPi ? 38 : 35;
        reason = en ? 'Fits faculty & principal investigators' : '面向在职科研人员 / 团队负责人';
      } else if (hasYouth && !postdocFocused) {
        score = 20;
        stageCaveat = true;
        reason = en ? 'Early-to-mid career researcher call' : '面向青年科研人员';
        caveat = en ? 'Verify career-stage / age or post-PhD years limit' : '需核对年龄或博士毕业年限上限';
      } else {
        return { score: 0, excluded: true, reason: '', caveat: '', stageCaveat: false };
      }
      break;
    }

    case 'masters': {
      if (hasMasters) {
        score = 38;
        reason = en ? "Open to master's students" : '面向硕士生';
      } else if (hasPhd && !postdocFocused) {
        score = 20;
        stageCaveat = true;
        reason = en ? 'PhD-track fellowship / scholarship' : '博士阶段奖学金（可关注硕博衔接）';
        caveat = en ? 'Verify whether prospective PhD / current master\'s students may apply' : '需核实是否接受硕士在读或拟攻读博士申请';
      } else {
        return { score: 0, excluded: true, reason: '', caveat: '', stageCaveat: false };
      }
      break;
    }

    default:
      score = 24;
  }

  // Non-grant categories (proposal calls / expert databases) are deprioritized relative to grants/fellowships
  if (record.category === '指南征集') {
    score = Math.max(4, score - 14);
    stageCaveat = true;
    caveat = caveat || (en ? 'Call for guideline suggestions — not direct project funding' : '属指南建议征集，非直接项目经费资助');
  } else if (record.category === '专家机会') {
    score = Math.max(4, score - 12);
    stageCaveat = true;
    caveat = caveat || (en ? 'Reviewer/expert pool registration — not a research grant' : '属评审专家库登记，非科研项目经费');
  }

  return { score, excluded: false, reason, caveat, stageCaveat };
}

function scoreDisciplineAndKeywords(profile, record, topicTexts, lang) {
  const en = lang === 'en';
  const profDiscs = Array.isArray(profile.disciplines) && profile.disciplines.length
    ? profile.disciplines
    : ['natural', 'social'];
  const recDiscs = Array.isArray(record.disciplines) && record.disciplines.length
    ? record.disciplines
    : ['natural', 'social'];

  const overlap = profDiscs.filter(d => recDiscs.includes(d));
  if (!overlap.length) {
    return { disciplineScore: 0, keywordScore: 0, excluded: true, matchedKeywords: [], isBroad: false, topicMismatch: false, topicCaveat: '', reason: '' };
  }

  // Exact single-discipline match scores slightly higher than generic dual-discipline
  const disciplineScore = profDiscs.length === 1 && recDiscs.length === 1 ? 14 : 11;

  const userKeywords = Array.isArray(profile.keywords) ? profile.keywords.filter(Boolean) : [];
  const primaryText = topicTexts.primary;
  const secondaryText = topicTexts.secondary;
  const lowerPrimary = primaryText.toLowerCase();
  const lowerSecondary = secondaryText.toLowerCase();

  const isStrictBroad = BROAD_STRICT_RE.test(primaryText);
  const isBroad = isStrictBroad || BROAD_FIELD_RE.test(primaryText) || BROAD_STRICT_RE.test(secondaryText);

  const primaryMatchedKeys = new Set();
  const secondaryMatchedKeys = new Set();
  const matchedKeywords = [];
  const userCanonicalKeys = new Set();

  for (const kw of userKeywords) {
    const rawKw = String(kw).trim();
    const kwLower = rawKw.toLowerCase();
    if (!kwLower) continue;

    const topic = resolveCanonicalTopic(rawKw);
    const dedupeKey = topic ? topic.key : `custom:${kwLower}`;
    if (topic) userCanonicalKeys.add(topic.key);

    let primaryHit = false;
    let secondaryHit = false;

    if (topic) {
      primaryHit = topic.recordPatterns.some(re => re.test(primaryText));
      secondaryHit = !primaryHit && topic.recordPatterns.some(re => re.test(secondaryText));
    }
    if (!primaryHit && kwLower.length >= 2) {
      // Allow exact custom keyword / specific OpenAlex term (e.g. "LLM", "CRISPR", "graph theory")
      if (lowerPrimary.includes(kwLower)) primaryHit = true;
      else if (!secondaryHit && lowerSecondary.includes(kwLower)) secondaryHit = true;
    }

    if (primaryHit) {
      primaryMatchedKeys.add(dedupeKey);
    } else if (secondaryHit) {
      secondaryMatchedKeys.add(dedupeKey);
    }

    if (primaryHit || secondaryHit) {
      const label = localizeKeyword(rawKw, lang);
      if (label && !matchedKeywords.includes(label)) {
        matchedKeywords.push(label);
      }
    }
  }

  // Identify explicit niche domains declared in the record's primary fields/name
  const recordDomains = DOMAIN_TOPICS.filter(t => t.recordPatterns.some(re => re.test(primaryText)));

  const primaryCount = primaryMatchedKeys.size;
  const secondaryCount = [...secondaryMatchedKeys].filter(k => !primaryMatchedKeys.has(k)).length;
  const totalHitCount = primaryCount + secondaryCount;

  let keywordScore = 0;
  let topicMismatch = false;
  let topicCaveat = '';

  if (primaryCount > 0) {
    if (isStrictBroad) {
      // Broad umbrella fellowship that lists many fields (e.g. "All Disciplines (Humanities, STEM, ...)")
      keywordScore = Math.min(17, 15 + (primaryCount - 1) * 2);
    } else {
      // Dedicated domain fellowship directly matching user's primary topics -> strong separation!
      keywordScore = Math.min(26, 20 + (primaryCount - 1) * 4 + (secondaryCount > 0 ? 2 : 0));
    }
  } else if (secondaryCount > 0) {
    // Keyword only mentioned in summary: check if primary fields explicitly belong to an unrelated niche domain
    const hasAdjacentDomain = recordDomains.some(d => {
      for (const uk of userCanonicalKeys) {
        if (d.key === uk || RELATED_TOPICS[uk]?.includes(d.key)) return true;
      }
      return false;
    });
    const conflictingNiche = !isBroad && recordDomains.length > 0 && !hasAdjacentDomain;
    if (conflictingNiche) {
      keywordScore = -16;
      topicMismatch = true;
      topicCaveat = en
        ? 'Focused on a different research subfield — check scope fit'
        : '侧重不同细分领域，需核对研究方向是否符合';
    } else {
      keywordScore = Math.min(18, 15 + (secondaryCount - 1) * 3);
    }
  } else if (userKeywords.length === 0) {
    // No specific keywords provided -> reward broad/general calls over hyper-niche ones
    keywordScore = isBroad ? 14 : (recordDomains.length === 0 ? 11 : 7);
  } else if (isBroad) {
    // User has specific keywords and grant is open to all / broad disciplines
    keywordScore = 10;
  } else {
    // Grant is not explicitly broad and had 0 direct keyword hits.
    // Distinguish adjacent subfields vs unrelated niche domains vs general discipline calls.
    const hasAdjacentDomain = recordDomains.some(d => {
      for (const uk of userCanonicalKeys) {
        if (d.key === uk || RELATED_TOPICS[uk]?.includes(d.key)) return true;
      }
      return false;
    });

    if (hasAdjacentDomain) {
      keywordScore = 9;
    } else if (recordDomains.length > 0 || (profDiscs.length === 1 && profDiscs[0] === 'social' && /\bSTEM\b/i.test(primaryText))) {
      // Strongly belongs to a DIFFERENT specific niche domain (e.g. conservation / quantum / humanities / STEM-only for humanities)
      keywordScore = -22;
      topicMismatch = true;
      topicCaveat = en
        ? 'Focused on a different research subfield — check scope fit'
        : '侧重不同细分领域，需核对研究方向是否符合';
    } else {
      // General STEM/social science record without explicit "all disciplines" wording
      keywordScore = 8;
    }
  }

  let reason = '';
  if (totalHitCount > 0 && !topicMismatch && matchedKeywords.length > 0) {
    const shown = matchedKeywords.slice(0, 3).join(en ? ', ' : '、');
    reason = en ? `Topic match: ${shown}` : `领域匹配：${shown}`;
  } else if (isBroad) {
    reason = en ? 'Open across disciplines' : '覆盖多学科 / 不限细分方向';
  } else if (!topicMismatch && overlap.includes('natural') && !overlap.includes('social')) {
    reason = en ? 'Natural sciences & engineering' : '面向自然科学与工程';
  } else if (!topicMismatch && overlap.includes('social') && !overlap.includes('natural')) {
    reason = en ? 'Social sciences & humanities' : '面向人文与社会科学';
  }

  return {
    disciplineScore,
    keywordScore,
    excluded: false,
    matchedKeywords,
    isBroad,
    topicMismatch,
    topicCaveat,
    reason,
  };
}

function scoreGeography(profile, record, corpus, lang) {
  const en = lang === 'en';
  const targetScope = profile.targetScope || 'global';
  const isOverseas = record.scope === 'overseas' || record.region === '国际';

  if (targetScope === 'overseas' && !isOverseas) {
    return { score: 0, excluded: true, reason: '', caveat: '', geoCaveat: false };
  }
  if (targetScope === 'domestic' && isOverseas) {
    return { score: 0, excluded: true, reason: '', caveat: '', geoCaveat: false };
  }

  const currentCountry = (profile.currentCountry || '').toUpperCase();
  const currentCountryZh = COUNTRY_INFO[currentCountry]?.zh || '';
  const currentProvince = profile.currentProvince || '';
  const targetRegions = Array.isArray(profile.targetRegions) ? profile.targetRegions : [];
  const recCountryZh = record.jurisdiction?.country || '';

  let score = 7;
  let reason = '';
  let caveat = '';
  let geoCaveat = false;

  if (isOverseas) {
    const matchesTarget = targetRegions.some(r => r === recCountryZh || (r === '欧洲' && EUROPEAN_ZH.has(recCountryZh)));
    const matchesCurrent = currentCountryZh && (
      recCountryZh === currentCountryZh ||
      (recCountryZh === '欧洲' && EUROPEAN_ZH.has(currentCountryZh)) ||
      (currentCountryZh === '欧洲' && EUROPEAN_ZH.has(recCountryZh))
    );

    if (matchesTarget) {
      score = 12;
      reason = en ? `Matches target region: ${countryDisplayName(recCountryZh, 'en')}` : `覆盖目标地区：${recCountryZh}`;
    } else if (matchesCurrent) {
      score = 11;
      reason = en ? `Active in ${countryDisplayName(recCountryZh, 'en')}` : `覆盖所在地区：${recCountryZh}`;
    } else if (recCountryZh === '多国' || !recCountryZh) {
      score = 10;
      reason = en ? 'Global / multi-country program' : '全球 / 多国可申请';
    } else {
      score = 7;
      reason = en ? `International (${countryDisplayName(recCountryZh, 'en')})` : `境外机会 · ${recCountryZh}`;
    }

    // Mobility / residency / citizenship caveats for well-known international fellowships
    const requiresUsCitizenship = /u\.s\. citizen|us citizen|permanent resident of the united states|美国公民|合法永久居民|绿卡/i.test(corpus);
    if (requiresUsCitizenship && currentCountry && currentCountry !== 'US') {
      score = Math.max(1, score - 6);
      geoCaveat = true;
      caveat = en ? 'Check US citizenship / residency eligibility' : '需核对美国公民或永居身份限制';
    } else if (requiresUsCitizenship && !currentCountry) {
      score = Math.max(4, score - 2);
      caveat = en ? 'Check US citizenship / residency eligibility' : '需核对美国公民或永居身份限制';
    } else if (/not have resided|12 months in the 36 months|mobility rule|不得在接收国居住/i.test(corpus)) {
      caveat = en ? 'Check host-country mobility/residency rule' : '需核对接收国居住时长/流动性规则';
    } else if (currentCountry === 'DE' && /humboldt|德国居住|from abroad/i.test(corpus)) {
      caveat = en ? 'Check recent Germany residence restriction' : '需核对近期德国居住时长限制';
    } else if (currentCountry === 'JP' && /jsps/i.test(corpus)) {
      caveat = en ? 'JSPS restricts Japanese citizens & permanent residents' : '需核对国籍与在日居留限制';
    }
  } else {
    // Domestic China & HMT
    if (record.scope === 'national' || record.scope === 'hmt') {
      const openToOverseas = record.scope === 'hmt' || /海外自费|外籍|foreign|non-chinese|international applicants|overseas scholars|海外优秀|海外人才/i.test(corpus);
      if (!currentCountry || currentCountry === 'CN' || ['HK', 'MO', 'TW'].includes(currentCountry)) {
        score = 10;
        reason = record.scope === 'hmt'
          ? (en ? 'HK, Macao & Taiwan program' : '港澳台重点项目')
          : (en ? 'China national program' : '全国性项目');
      } else if (openToOverseas) {
        score = 9;
        reason = en ? 'Open to overseas / international applicants' : '面向海外或跨境申请者';
      } else {
        score = 2;
        geoCaveat = true;
        caveat = en ? 'Requires an eligible host institution in China' : '需通过中国内地符合条件的依托单位申报';
      }
    } else {
      // province / city / joint
      const eligibleAreas = Array.isArray(record.eligibleAreas) ? record.eligibleAreas : [];
      const recProvince = record.jurisdiction?.province || eligibleAreas[0]?.province || '';
      const recCity = record.jurisdiction?.city || eligibleAreas[0]?.city || '';
      const areaZh = recCity && recCity !== recProvince ? `${recProvince} · ${recCity}` : recProvince;
      const mappedEn = PROVINCE_EN[recProvince] || (recProvince && !/[\u4e00-\u9fff]/.test(recProvince) ? recProvince : '');
      const areaEn = mappedEn || 'local';
      const areaText = en ? areaEn : areaZh;

      if (currentProvince && (recProvince === currentProvince || eligibleAreas.some(a => a.province === currentProvince))) {
        score = 12;
        reason = en ? `Matches your region (${areaText})` : `匹配所在地区：${areaText}`;
      } else if (currentCountry && currentCountry !== 'CN') {
        // Provincial/municipal China calls require a local Chinese host; hide in global mode for overseas-based researchers
        if (targetScope === 'global') {
          return { score: 0, excluded: true, reason: '', caveat: '', geoCaveat: true };
        }
        score = -6;
        geoCaveat = true;
        caveat = en ? `Regional China call (${areaEn}) — requires local host` : `限${areaZh || '地方'}依托单位申报`;
      } else if (currentProvince && recProvince && currentProvince !== recProvince) {
        score = -8;
        geoCaveat = true;
        caveat = en ? `Limited to ${areaEn} institutions` : `限${areaZh}依托单位申报`;
      } else {
        score = 4;
        geoCaveat = true;
        caveat = en ? `Regional call (${areaEn}) — check host location` : `地方项目（限${areaZh || '当地'}依托单位）`;
      }
    }
  }

  return { score, excluded: false, reason, caveat, geoCaveat };
}

function scoreTimingAndBucket(scheduled, baseScore, flags, lang) {
  const en = lang === 'en';
  const { status, phase, cycle, closing, capped } = scheduled;

  // Exclude expired non-recurring calls — they are neither actionable now nor recurring to plan for
  if (status === 'closed' && cycle !== 'recurring') {
    return { timingScore: 0, bucket: null, excluded: true, reason: '', caveat: '' };
  }

  let timingScore = 0;
  let reason = '';
  let caveat = '';

  if (status === 'open') {
    timingScore = 10;
    if (phase === 'soon') {
      reason = en ? `Closing soon (${closing})` : `即将截止（${closing}）`;
    } else if (closing) {
      reason = en ? `Open now (closes ${closing})` : `当前开放（${closing} 截止）`;
    } else {
      reason = en ? 'Open / rolling applications' : '滚动开放 / 无固定截止';
    }
    if (capped) {
      caveat = en ? 'Closes once application cap is reached — apply early' : '满额即止，建议尽早准备递交';
    }
  } else if (status === 'upcoming') {
    timingScore = 8;
    reason = scheduled.opening
      ? (en ? `Opens ${scheduled.opening}` : `${scheduled.opening} 开放`)
      : (en ? 'Upcoming round announced' : '下一轮已预告，适合提前准备');
  } else if (status === 'closed' && cycle === 'recurring') {
    timingScore = 3;
    reason = en ? 'Recurring annual cycle — track next round' : '常年周期项目，适合提前规划下一轮';
    caveat = en ? 'Latest cycle closed — watch for next opening' : '本轮已截止，建议关注下一年度开放';
  } else if (status === 'verify') {
    timingScore = cycle === 'recurring' ? 4 : 1;
    caveat = en ? 'Dates need verification on official portal' : '开放/截止日期需在官方页面核实';
  }

  const totalScore = Math.max(0, Math.min(100, Math.round(baseScore + timingScore)));

  // Minimum score cutoffs — strictly filter out niche domain mismatches so they don't crowd Top 10
  if (flags.topicMismatch) {
    if (totalScore < 55) return { timingScore, bucket: null, excluded: true, reason, caveat };
  }
  if (totalScore < 40) {
    return { timingScore, bucket: null, excluded: true, reason, caveat };
  }

  // Bucket routing
  const hasCaveatDemotion = flags.stageCaveat || flags.geoCaveat || flags.topicMismatch;
  let bucket;

  if (status === 'open' && !hasCaveatDemotion && totalScore >= 52) {
    bucket = 'openNow';
  } else if (
    !hasCaveatDemotion &&
    (
      (status === 'upcoming' && totalScore >= 48) ||
      (status === 'closed' && cycle === 'recurring' && totalScore >= 50) ||
      (status === 'verify' && cycle === 'recurring' && totalScore >= 52)
    )
  ) {
    bucket = 'planAhead';
  } else {
    bucket = 'worthChecking';
  }

  return { timingScore, bucket, excluded: false, reason, caveat };
}

function dedupeStrings(arr, max = 4) {
  const out = [];
  for (const s of arr) {
    if (!s) continue;
    if (!out.includes(s)) out.push(s);
    if (out.length >= max) break;
  }
  return out;
}

const BUCKET_RANK = { openNow: 0, planAhead: 1, worthChecking: 2 };
const BUCKET_PRIORITY_OFFSET = { openNow: 0, planAhead: 0, worthChecking: -14 };

function rankStatusValue(status) {
  return status === 'open' ? 0 : status === 'upcoming' ? 1 : status === 'verify' ? 2 : 3;
}

function compareMatchItems(a, b) {
  if (b.score !== a.score) return b.score - a.score;
  // Prefer open > upcoming > verify > closed on score ties
  const sa = rankStatusValue(a.record.status);
  const sb = rankStatusValue(b.record.status);
  if (sa !== sb) return sa - sb;
  // Earlier upcoming/closing date first
  const da = a.record.nextDate || '9999-12-31';
  const db = b.record.nextDate || '9999-12-31';
  if (da !== db) return da < db ? -1 : 1;
  return String(a.record.id || '').localeCompare(String(b.record.id || ''));
}

function compareTopMatchItems(a, b) {
  const ra = a.score + (BUCKET_PRIORITY_OFFSET[a.bucket] ?? 0);
  const rb = b.score + (BUCKET_PRIORITY_OFFSET[b.bucket] ?? 0);
  if (rb !== ra) return rb - ra;
  if (b.score !== a.score) return b.score - a.score;
  const ba = BUCKET_RANK[a.bucket] ?? 9;
  const bb = BUCKET_RANK[b.bucket] ?? 9;
  if (ba !== bb) return ba - bb;
  return compareMatchItems(a, b);
}

/**
 * Matches and ranks opportunities for a `ResearcherProfile`.
 *
 * @param {object} profile - Unified ResearcherProfile
 * @param {Array<object>} records - Records from site/data/opportunities.json (raw or localized)
 * @param {object} [options]
 * @param {string} [options.today] - ISO date YYYY-MM-DD (defaults to Asia/Shanghai today)
 * @param {'zh'|'en'} [options.lang] - Language for reasons & caveats (defaults to 'zh')
 * @param {number} [options.topLimit] - Max curated recommendations in `topMatches` (defaults to 10; Infinity disables capping)
 * @param {number} [options.limit] - Max results returned per bucket array (defaults to 12; Infinity disables capping)
 * @param {Record<string, object>} [options.i18nMap] - Optional site/data/i18n/en.json map
 */
export function matchOpportunities(profile, records, options = {}) {
  const today = options.today || shanghaiToday();
  const lang = options.lang === 'en' ? 'en' : 'zh';
  const rawTopLimit = options.topLimit === undefined ? 10 : Number(options.topLimit);
  const topLimit = Number.isNaN(rawTopLimit) ? 10 : Math.max(0, rawTopLimit);
  const rawLimit = options.limit === undefined ? 12 : Number(options.limit);
  const limit = Number.isNaN(rawLimit) ? 12 : Math.max(0, rawLimit);
  const i18nMap = options.i18nMap || null;

  if (!profile || !Array.isArray(records) || !records.length) {
    return {
      topMatches: [],
      topCounts: { all: 0, openNow: 0, planAhead: 0, worthChecking: 0 },
      topLimit,
      totalEligible: 0,
      openNow: [],
      planAhead: [],
      worthChecking: [],
      totalMatched: 0,
      counts: { openNow: 0, planAhead: 0, worthChecking: 0 },
      today,
    };
  }

  const buckets = { openNow: [], planAhead: [], worthChecking: [] };
  const seenIds = new Set();

  for (const rawRecord of records) {
    if (!rawRecord || typeof rawRecord !== 'object') continue;
    if (rawRecord.id) {
      if (seenIds.has(rawRecord.id)) continue;
      seenIds.add(rawRecord.id);
    }

    const scheduled = computeSchedule(rawRecord, today);
    const i18nEntry = i18nMap && rawRecord.id ? i18nMap[rawRecord.id] : null;
    const corpus = buildRecordSearchCorpus(scheduled, i18nEntry);
    const topicTexts = buildRecordTopicTexts(scheduled, i18nEntry);

    const stageRes = scoreStageFit(profile.stage || 'phd_student', scheduled, corpus, lang);
    if (stageRes.excluded) continue;

    const topicRes = scoreDisciplineAndKeywords(profile, scheduled, topicTexts, lang);
    if (topicRes.excluded) continue;

    const geoRes = scoreGeography(profile, scheduled, corpus, lang);
    if (geoRes.excluded) continue;

    const baseScore = stageRes.score + topicRes.disciplineScore + topicRes.keywordScore + geoRes.score;
    const timingRes = scoreTimingAndBucket(
      scheduled,
      baseScore,
      {
        stageCaveat: stageRes.stageCaveat,
        geoCaveat: geoRes.geoCaveat,
        topicMismatch: topicRes.topicMismatch,
      },
      lang
    );
    if (timingRes.excluded || !timingRes.bucket) continue;

    // Extra concise eligibility caveat when host/nomination is explicitly required
    let hostCaveat = '';
    if (!geoRes.caveat && /institutional nomination|university nomination|学校推荐|依托单位推荐|host institution/i.test(corpus) && (profile.stage === 'phd_student' || profile.stage === 'phd_final')) {
      hostCaveat = lang === 'en'
        ? 'Verify host / university nomination requirement'
        : '需核实院校推荐或依托单位要求';
    }

    const reasons = dedupeStrings([stageRes.reason, topicRes.reason, geoRes.reason, timingRes.reason], 4);
    const caveats = dedupeStrings([stageRes.caveat, topicRes.topicCaveat, geoRes.caveat, timingRes.caveat, hostCaveat], 3);
    const score = Math.max(0, Math.min(100, Math.round(baseScore + timingRes.timingScore)));

    buckets[timingRes.bucket].push({
      record: scheduled,
      score,
      bucket: timingRes.bucket,
      reasons,
      caveats,
      breakdown: {
        stage: stageRes.score,
        discipline: topicRes.disciplineScore,
        keywords: topicRes.keywordScore,
        geography: geoRes.score,
        timing: timingRes.timingScore,
      },
    });
  }

  buckets.openNow.sort(compareMatchItems);
  buckets.planAhead.sort(compareMatchItems);
  buckets.worthChecking.sort(compareMatchItems);

  const counts = {
    openNow: buckets.openNow.length,
    planAhead: buckets.planAhead.length,
    worthChecking: buckets.worthChecking.length,
  };
  const totalEligible = counts.openNow + counts.planAhead + counts.worthChecking;

  const allCandidates = [...buckets.openNow, ...buckets.planAhead, ...buckets.worthChecking];
  allCandidates.sort(compareTopMatchItems);

  const slicedTop = Number.isFinite(topLimit) ? allCandidates.slice(0, topLimit) : allCandidates;
  const topMatches = slicedTop.map((item, idx) => ({
    rank: idx + 1,
    ...item,
  }));

  const topCounts = {
    all: topMatches.length,
    openNow: topMatches.filter(m => m.bucket === 'openNow').length,
    planAhead: topMatches.filter(m => m.bucket === 'planAhead').length,
    worthChecking: topMatches.filter(m => m.bucket === 'worthChecking').length,
  };

  return {
    topMatches,
    topCounts,
    topLimit,
    totalEligible,
    openNow: Number.isFinite(limit) ? buckets.openNow.slice(0, limit) : buckets.openNow,
    planAhead: Number.isFinite(limit) ? buckets.planAhead.slice(0, limit) : buckets.planAhead,
    worthChecking: Number.isFinite(limit) ? buckets.worthChecking.slice(0, limit) : buckets.worthChecking,
    totalMatched: totalEligible,
    counts,
    today,
  };
}
