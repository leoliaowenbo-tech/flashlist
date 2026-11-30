import { Task } from '../types';
import {
  format,
  startOfMonth,
  endOfMonth,
  addMonths,
  startOfDay,
  endOfDay,
} from 'date-fns';
import {
  KNOWN_SCHOOLS,
  KNOWN_COURSES,
  isSecondaryCollegeName,
} from './localReportRephraser';
import { isTaskInDateRange } from './weeklyReportGenerator';

/**
 * 月报第一大板块「1. AI课程内容建设」下的 8 个标准子模块 ID
 */
export type MonthlySubSectionId =
  | 'kg'               // （1）教育图谱建设：含知识、能力、素质、问题四个图谱
  | 'slices'           // （2）知识碎片库建设
  | 'toolbox'          // （3）AI工具箱建设（含百宝箱）
  | 'digital_human'    // （4）数字人建设
  | 'agent'            // （5）智能体建设、百宝箱建设
  | 'portal'           // （6）AI课程门户建设
  | 'publish_rain'     // （7）AI学伴和知识图谱的发布和雨课堂的应用
  | 'training_support';// （8）培训，答疑等支持

export type MonthlyFormatMode = 'compact_filled' | 'full_template' | 'markdown';

export interface MonthlySubSectionDef {
  id: MonthlySubSectionId;
  templateIndex: number; // 1..8
  templateTitle: string; // 标准模版原名
  shortName: string;     // UI 短标题
  filledTitleWithCount: (count: number) => string; // 实填案例自动统计标题
  filledTitlePlain: string; // 无门数或不显示门数时的实填标题
  tags: string[];
  keywords: string[];
  isCourseCentric: boolean; // 是否以《课程》归并计数为主
}

export const MONTHLY_SUBSECTIONS: MonthlySubSectionDef[] = [
  {
    id: 'kg',
    templateIndex: 1,
    templateTitle: '教育图谱建设：含知识、能力、素质、问题四个图谱',
    shortName: '教育图谱建设',
    filledTitleWithCount: (n) => `${n}门课程图谱建设`,
    filledTitlePlain: '教育图谱建设',
    tags: ['三大图谱建设', '知识图谱', '图谱'],
    keywords: [
      '知识图谱', '能力图谱', '素质图谱', '问题图谱', '思政图谱',
      '教育图谱', '三大图谱', '四个图谱', '图谱建设', '图谱搭建',
      '图谱修改', '图谱检查', '图谱', '思政点', '知识点关联',
    ],
    isCourseCentric: true,
  },
  {
    id: 'slices',
    templateIndex: 2,
    templateTitle: '知识碎片库建设',
    shortName: '知识碎片库建设',
    filledTitleWithCount: (n) => `${n}门课程知识碎片库建设`,
    filledTitlePlain: '知识碎片库建设',
    tags: ['知识碎片库', '知识切片'],
    keywords: ['知识碎片', '碎片库', '知识切片', '切片建设', '切片归档', '切片', '碎片'],
    isCourseCentric: true,
  },
  {
    id: 'toolbox',
    templateIndex: 3,
    templateTitle: 'AI工具箱建设',
    shortName: 'AI工具箱及百宝箱建设',
    filledTitleWithCount: (n) => `${n}门课程AI工具箱及教学百宝箱建设`,
    filledTitlePlain: 'AI工具箱及教学百宝箱建设',
    tags: ['指令库（ai工具箱）', 'AI工具箱', '百宝箱'],
    keywords: [
      '工具箱', '百宝箱', '教学百宝箱', '指令库', '提示词', 'prompt',
      '互动应用', 'html互动', '问题引导', '测试工具', '豆秀绿',
    ],
    isCourseCentric: true,
  },
  {
    id: 'digital_human',
    templateIndex: 4,
    templateTitle: '数字人建设',
    shortName: '数字人建设',
    filledTitleWithCount: (n) => `${n}门课程数字人`,
    filledTitlePlain: '数字人建设',
    tags: ['数字人任务', '数字人'],
    keywords: [
      '数字人', '虚拟人', '讲稿', '数字人视频', '形象设计',
      '形象训练', '卡通形象', '预约录制', '数字人时长', '形象制作',
    ],
    isCourseCentric: true,
  },
  {
    id: 'agent',
    templateIndex: 5,
    templateTitle: '智能体建设、百宝箱建设',
    shortName: '智能体建设',
    filledTitleWithCount: (n) => `${n}门课程智能体建设`,
    filledTitlePlain: '智能体建设',
    tags: ['智能体建设', '智能体'],
    keywords: ['特色智能体', '课程智能体', '智能体', 'agent', '读论文', '大亨'],
    isCourseCentric: true,
  },
  {
    id: 'portal',
    templateIndex: 6,
    templateTitle: 'AI课程门户建设',
    shortName: 'AI课程门户建设',
    filledTitleWithCount: (n) => `${n}门课程AI课程门户建设`,
    filledTitlePlain: 'AI课程门户建设',
    tags: ['AI课门户', 'AI课门户设计', '门户设计', '门户'],
    keywords: ['门户', '门户设计', '整体门户', '规范化搭建', '门户搭建', '智慧课程整体门户', '课程主页', '门户建设'],
    isCourseCentric: true,
  },
  {
    id: 'publish_rain',
    templateIndex: 7,
    templateTitle: 'AI学伴和知识图谱的发布和雨课堂的应用',
    shortName: 'AI学伴/图谱发布与雨课堂应用',
    filledTitleWithCount: (n) => `${n}门课程AI学伴与知识图谱发布及雨课堂应用`,
    filledTitlePlain: 'AI学伴和知识图谱的发布和雨课堂的应用',
    tags: ['雨课堂'],
    keywords: ['雨课堂', '学伴发布', '图谱发布', '知识图谱的发布', '知识图谱发布', 'ai学伴', '克隆班', '教学班发布', '上线发布'],
    isCourseCentric: false,
  },
  {
    id: 'training_support',
    templateIndex: 8,
    templateTitle: '培训，答疑等支持',
    shortName: '培训、答疑等支持',
    filledTitleWithCount: () => '培训，答疑等支持',
    filledTitlePlain: '培训，答疑等支持',
    tags: ['课程应用（如培训等）', '课程应用', '售后服务和其他工作', '售后'],
    keywords: [
      '培训', '工作坊', '答疑', '教师培训', '应用推进', '功能汇报',
      '使用情况', '预警', '讲座', '启动会', '名单导入', '批量导入',
      '资源挂载', '教材上传', '批改规则',
    ],
    isCourseCentric: false,
  },
];

/**
 * 第一部分子模块内按学校聚合的条目
 */
export interface SchoolCourseGroup {
  id: string;
  subSectionId: MonthlySubSectionId;
  school: string;          // 标准高校全称，如 "贵州理工学院"
  courses: string[];       // 去重后的课程名称列表（不含书名号），如 ["高分子物理", "物理化学1"]
  notes: string[];         // 非纯课程枚举的补充说明（如培训答疑描述、无具体课名的批量排查）
  customLine?: string;     // 若用户手动编辑整行文本，优先使用
  sourceTaskIds: string[]; // 关联的原始任务 ID
}

/**
 * 第二部分（智慧专业建设）与第三部分（学科引擎建设）按学校聚合的条目
 */
export interface SchoolSummaryEntry {
  id: string;
  sectionId: 'smart_specialty' | 'discipline_engine';
  school: string;          // 标准高校全称，如 "贵州理工学院"
  content: string;         // 聚合后的建设内容，如 "材料学院、资环学院、化工学院三大专业建设+专业智能体搭建"
  sourceTaskIds: string[];
}

/**
 * 完整月报结构化数据状态
 */
export interface MonthlyReportData {
  courseGroups: SchoolCourseGroup[];
  specialtyEntries: SchoolSummaryEntry[];
  engineEntries: SchoolSummaryEntry[];
  subSectionTitleOverrides?: Partial<Record<MonthlySubSectionId, string>>;
}

/**
 * 用户提供的真实月报填写案例（用于一键预览演示与格式核对）
 */
export const MONTHLY_EXAMPLE_DATA: MonthlyReportData = {
  subSectionTitleOverrides: {
    agent: '智能体建设',
  },
  courseGroups: [
    // （1）23门课程图谱建设
    {
      id: 'mex_kg_1',
      subSectionId: 'kg',
      school: '贵州理工学院',
      courses: ['高分子物理', '物理化学1', '环境监测', '固体废物处理与处置', '环境学概论', '生态文明实践', '生态文明教育', '化工原理'],
      notes: [],
      sourceTaskIds: [],
    },
    {
      id: 'mex_kg_2',
      subSectionId: 'kg',
      school: '贵阳人文科技学院',
      courses: ['创业理论与实务', '创新思维', '大学语文'],
      notes: [],
      sourceTaskIds: [],
    },
    {
      id: 'mex_kg_3',
      subSectionId: 'kg',
      school: '贵州民族大学',
      courses: ['旅游英语', '中华礼仪', '物理化学', '分析化学', '现代煤化工技术', '播音主持创作基础'],
      notes: [],
      sourceTaskIds: [],
    },
    {
      id: 'mex_kg_4',
      subSectionId: 'kg',
      school: '贵州警察学院',
      courses: ['足球英语'],
      notes: [],
      sourceTaskIds: [],
    },
    {
      id: 'mex_kg_5',
      subSectionId: 'kg',
      school: '滇池学院',
      courses: ['高级英语（一）', '融合新闻报道', '艺术作品赏析'],
      notes: [],
      sourceTaskIds: [],
    },
    {
      id: 'mex_kg_6',
      subSectionId: 'kg',
      school: '遵义师范学院',
      courses: ['结构力学'],
      notes: [],
      sourceTaskIds: [],
    },
    {
      id: 'mex_kg_7',
      subSectionId: 'kg',
      school: '茅台学院',
      courses: ['大学英语'],
      notes: [],
      sourceTaskIds: [],
    },

    // （2）23门课程AI工具箱及教学百宝箱建设
    {
      id: 'mex_tb_1',
      subSectionId: 'toolbox',
      school: '贵州理工学院',
      courses: ['高分子物理', '物理化学1', '环境监测', '固体废物处理与处置', '环境学概论', '生态文明实践', '生态文明教育', '化工原理'],
      notes: [],
      sourceTaskIds: [],
    },
    {
      id: 'mex_tb_2',
      subSectionId: 'toolbox',
      school: '贵阳人文科技学院',
      courses: ['创业理论与实务', '创新思维', '大学语文'],
      notes: [],
      sourceTaskIds: [],
    },
    {
      id: 'mex_tb_3',
      subSectionId: 'toolbox',
      school: '贵州民族大学',
      courses: ['旅游英语', '中华礼仪', '物理化学', '分析化学', '现代煤化工技术', '播音主持创作基础'],
      notes: [],
      sourceTaskIds: [],
    },
    {
      id: 'mex_tb_4',
      subSectionId: 'toolbox',
      school: '贵州警察学院',
      courses: ['足球英语'],
      notes: [],
      sourceTaskIds: [],
    },
    {
      id: 'mex_tb_5',
      subSectionId: 'toolbox',
      school: '滇池学院',
      courses: ['高级英语（一）', '融合新闻报道', '艺术作品赏析'],
      notes: [],
      sourceTaskIds: [],
    },
    {
      id: 'mex_tb_6',
      subSectionId: 'toolbox',
      school: '遵义师范学院',
      courses: ['结构力学'],
      notes: [],
      sourceTaskIds: [],
    },
    {
      id: 'mex_tb_7',
      subSectionId: 'toolbox',
      school: '茅台学院',
      courses: ['大学英语'],
      notes: [],
      sourceTaskIds: [],
    },

    // （3）19门课程数字人
    {
      id: 'mex_dh_1',
      subSectionId: 'digital_human',
      school: '贵州大学',
      courses: ['金工实习2-1', '药理学', '植物化学保护', '可再生能源', '系统工程', '兽医免疫学', '物理化学', '摄影测量学', '力学', '热学', '选矿自动化', '无机化学'],
      notes: [],
      sourceTaskIds: [],
    },
    {
      id: 'mex_dh_2',
      subSectionId: 'digital_human',
      school: '滇池学院',
      courses: ['高级英语（一）', '融合新闻报道', '艺术作品赏析'],
      notes: [],
      sourceTaskIds: [],
    },
    {
      id: 'mex_dh_3',
      subSectionId: 'digital_human',
      school: '贵州理工学院',
      courses: ['高分子物理', '环境学概论', '物理化学1', '生态文明教育'],
      notes: [],
      sourceTaskIds: [],
    },

    // （4）智能体建设
    {
      id: 'mex_ag_1',
      subSectionId: 'agent',
      school: '贵州理工学院',
      courses: ['高分子物理', '物理化学1', '环境监测', '固体废物处理与处置', '环境学概论', '生态文明实践', '生态文明教育', '化工原理'],
      notes: [],
      sourceTaskIds: [],
    },
    {
      id: 'mex_ag_2',
      subSectionId: 'agent',
      school: '贵阳人文科技学院',
      courses: ['创业理论与实务', '创新思维', '大学语文'],
      notes: [],
      sourceTaskIds: [],
    },
    {
      id: 'mex_ag_3',
      subSectionId: 'agent',
      school: '贵州民族大学',
      courses: ['旅游英语', '中华礼仪', '物理化学', '分析化学', '现代煤化工技术', '播音主持创作基础'],
      notes: [],
      sourceTaskIds: [],
    },
    {
      id: 'mex_ag_4',
      subSectionId: 'agent',
      school: '贵州警察学院',
      courses: ['足球英语'],
      notes: [],
      sourceTaskIds: [],
    },
    {
      id: 'mex_ag_5',
      subSectionId: 'agent',
      school: '滇池学院',
      courses: ['高级英语（一）', '融合新闻报道', '艺术作品赏析'],
      notes: [],
      sourceTaskIds: [],
    },
    {
      id: 'mex_ag_6',
      subSectionId: 'agent',
      school: '遵义师范学院',
      courses: ['结构力学'],
      notes: [],
      sourceTaskIds: [],
    },
  ],
  specialtyEntries: [
    {
      id: 'mex_sp_1',
      sectionId: 'smart_specialty',
      school: '贵州理工学院',
      content: '材料学院、资环学院、化工学院三大专业建设+专业智能体搭建',
      sourceTaskIds: [],
    },
    {
      id: 'mex_sp_2',
      sectionId: 'smart_specialty',
      school: '贵州大学',
      content: '矿业学院、机械工程学院专业建设+专业智能体搭建',
      sourceTaskIds: [],
    },
  ],
  engineEntries: [
    {
      id: 'mex_eng_1',
      sectionId: 'discipline_engine',
      school: '贵州大学',
      content: '机械工程学科引擎建设+学科大模型申报',
      sourceTaskIds: [],
    },
  ],
};

// ============================================================================
// 日期与月份区间工具
// ============================================================================

export function getMonthRange(targetDate: Date = new Date(), monthOffset: number = 0) {
  const baseDate = monthOffset !== 0 ? addMonths(targetDate, monthOffset) : targetDate;
  const start = startOfDay(startOfMonth(baseDate));
  const end = endOfDay(endOfMonth(baseDate));
  const year = start.getFullYear();
  const month = start.getMonth() + 1;

  return {
    start,
    end,
    year,
    month,
    monthKey: format(start, 'yyyy-MM'),
    startDateStr: format(start, 'yyyy-MM-dd'),
    endDateStr: format(end, 'yyyy-MM-dd'),
    displayLabel: `${year}年${month}月 (${format(start, 'MM/dd')}~${format(end, 'MM/dd')})`,
  };
}

export interface AvailableMonthOption {
  offset: number;
  year: number;
  month: number;
  start: Date;
  end: Date;
  displayLabel: string;
  shortLabel: string;
  taskCount: number;
  isCurrent: boolean;
}

export function getAvailableMonthsWithTaskCounts(
  tasks: Task[],
  options: { includeCompleted: boolean; includeDue: boolean }
): AvailableMonthOption[] {
  const result: AvailableMonthOption[] = [];
  const baseDate = new Date();

  for (let offset = 1; offset >= -11; offset--) {
    const range = getMonthRange(baseDate, offset);
    const count = tasks.filter((t) =>
      isTaskInDateRange(t, range.start, range.end, options)
    ).length;

    let relativeName = '';
    if (offset === 0) relativeName = ' · 本月';
    else if (offset === -1) relativeName = ' · 上月';

    result.push({
      offset,
      year: range.year,
      month: range.month,
      start: range.start,
      end: range.end,
      displayLabel: `${range.year}年${String(range.month).padStart(2, '0')}月${relativeName} [${count}项]`,
      shortLabel: `${range.year}年${range.month}月`,
      taskCount: count,
      isCurrent: offset === 0,
    });
  }

  return result;
}

// ============================================================================
// 核心零 API 本地学校 + 课程 + 智慧专业 + 学科引擎智能归并引擎
// ============================================================================

const OTHER_SCHOOL_LABEL = '其他及待归属院校';

/**
 * 规范化课程名：去首尾空白、统一中文括号，确保《高级英语(一)》与《高级英语（一）》自动去重合并
 */
export function normalizeCourseName(raw: string): string {
  let cleaned = raw.trim().replace(/^[《<]+|[》>]+$/g, '').trim();
  // 将括号内含中文数字/上下册的半角括号统一为全角括号
  cleaned = cleaned.replace(/\(([一二三四五六七八九十上下甲乙丙ⅠⅡⅢ1-9]+)\)/g, '（$1）');
  // 去除课程名与末尾数字之间多余空格，如 "物理化学 1" -> "物理化学1"
  cleaned = cleaned.replace(/([\u4e00-\u9fa5])\s+(\d+(?:-\d+)?)$/, '$1$2');
  return cleaned;
}

interface SchoolMention {
  school: string;
  start: number;
  end: number;
}

// 预构建按别名长度降序排列的高校匹配表（防止短别名截断长全称）
const SORTED_SCHOOL_ALIASES: { alias: string; fullName: string }[] = KNOWN_SCHOOLS.flatMap((s) =>
  s.aliases.map((alias) => ({ alias, fullName: s.fullName }))
).sort((a, b) => b.alias.length - a.alias.length);

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 在单行文本中按出现位置找出所有高校实体（跳过已被长别名覆盖的区间，并过滤二级学院）
 */
export function findSchoolMentionsInLine(line: string): SchoolMention[] {
  const mentions: SchoolMention[] = [];
  const occupied = new Array<boolean>(line.length).fill(false);

  const isRangeFree = (s: number, e: number) => {
    for (let i = s; i < e; i++) {
      if (occupied[i]) return false;
    }
    return true;
  };
  const markRange = (s: number, e: number) => {
    for (let i = s; i < e; i++) occupied[i] = true;
  };

  // 1. 优先匹配内置高校及简称词典
  for (const { alias, fullName } of SORTED_SCHOOL_ALIASES) {
    const reg = new RegExp(escapeRegExp(alias), 'gi');
    let m: RegExpExecArray | null;
    while ((m = reg.exec(line)) !== null) {
      const s = m.index;
      const e = s + m[0].length;
      if (isRangeFree(s, e)) {
        markRange(s, e);
        mentions.push({ school: fullName, start: s, end: e });
      }
    }
  }

  // 2. 通用高校正则兜底（识别未收录的 xx大学 / xx学院，严格过滤二级院系与动宾短语）
  const genericReg = /([\u4e00-\u9fa5]{2,12}(?:大学|学院|高等专科学校))/g;
  const INVALID_SCHOOL_SUBSTR =
    /(?:打造|结合|助力|带动|对接|形成|扭转|必须|加上|资源包|同时|两位|团队|不仅|更为|中国大学|二级|下属|各个|相关|为学院|和学院|的学院|到学院|向学院|给学院|对学院)/;
  let gm: RegExpExecArray | null;
  while ((gm = genericReg.exec(line)) !== null) {
    const candidate = gm[1];
    const s = gm.index;
    const e = s + candidate.length;
    if (!isRangeFree(s, e)) continue;
    if (isSecondaryCollegeName(candidate)) continue;
    if (INVALID_SCHOOL_SUBSTR.test(candidate)) continue;
    if (/^(?:各|本|该|某|此|学院|大学)/.test(candidate)) continue;
    markRange(s, e);
    mentions.push({ school: candidate, start: s, end: e });
  }

  return mentions.sort((a, b) => a.start - b.start);
}

interface CourseMention {
  course: string;
  start: number;
  end: number;
}

/**
 * 在单行文本中按出现位置提取所有课程名称（优先提取《书名号》，无书名号时回退匹配已知课程库）
 */
export function findCourseMentionsInLine(line: string): CourseMention[] {
  const courses: CourseMention[] = [];
  const occupied = new Array<boolean>(line.length).fill(false);

  // 1. 提取所有《...》中的课程（排除明显不是课程的方案/文件标题）
  const bookReg = /[《<]([^》>]{1,28})[》>]/g;
  let bm: RegExpExecArray | null;
  while ((bm = bookReg.exec(line)) !== null) {
    const rawName = bm[1].trim();
    if (!rawName) continue;
    // 排除政策文件/通知/建设方案/工作计划表等非课程文档名
    if (
      /(?:建设方案|实施意见|工作计划|管理办法|申报书|通知|协议|合同|汇总表|意见|办法|指南|标准|条例|规定|细则|白皮书|手册|汇编)$/.test(
        rawName
      )
    ) {
      continue;
    }
    const normalized = normalizeCourseName(rawName);
    if (normalized) {
      for (let i = bm.index; i < bm.index + bm[0].length; i++) occupied[i] = true;
      courses.push({
        course: normalized,
        start: bm.index,
        end: bm.index + bm[0].length,
      });
    }
  }

  // 2. 若本行没有写书名号，尝试从已知课程词典中精准匹配
  if (courses.length === 0) {
    for (const known of KNOWN_COURSES) {
      const idx = line.indexOf(known);
      if (idx !== -1) {
        let free = true;
        for (let i = idx; i < idx + known.length; i++) {
          if (occupied[i]) {
            free = false;
            break;
          }
        }
        if (free) {
          for (let i = idx; i < idx + known.length; i++) occupied[i] = true;
          courses.push({
            course: normalizeCourseName(known),
            start: idx,
            end: idx + known.length,
          });
        }
      }
    }
  }

  return courses.sort((a, b) => a.start - b.start);
}

/**
 * 跨任务构建「课程名 -> 所属高校」知识映射表
 * 解决痛点：用户在第 1 周写了“贵州理工学院《高分子物理》建课”，第 3 周只写“《高分子物理》完成图谱修改”时，
 * 无需外部 API 即可通过本地历史任务自动反推《高分子物理》归属“贵州理工学院”！
 */
export function buildCourseToSchoolMap(
  allTasks: Task[],
  priorityTaskIds: Set<string> = new Set()
): Map<string, string> {
  const tally = new Map<string, Map<string, number>>();

  const recordVote = (course: string, school: string, weight: number) => {
    if (!course || !school || school === OTHER_SCHOOL_LABEL) return;
    let schoolVotes = tally.get(course);
    if (!schoolVotes) {
      schoolVotes = new Map<string, number>();
      tally.set(course, schoolVotes);
    }
    schoolVotes.set(school, (schoolVotes.get(school) || 0) + weight);
  };

  // 先注入案例已知高频课程与高校基准（最低权重 1，任何真实任务权重 >= 2 都会覆盖它）
  for (const g of MONTHLY_EXAMPLE_DATA.courseGroups) {
    for (const c of g.courses) {
      recordVote(normalizeCourseName(c), g.school, 1);
    }
  }

  // 扫描用户全部任务标题（仅读 title，避免把 task.desc 里的长篇方案/会议纪要污染课程归属表）
  for (const task of allTasks) {
    const weight = priorityTaskIds.has(task.id) ? 5 : 2;
    const lines = (task.title || '').split(/\r?\n/);
    let taskFallbackSchool: string | undefined;

    for (const line of lines) {
      if (!line.trim()) continue;
      const schools = findSchoolMentionsInLine(line);
      const courses = findCourseMentionsInLine(line);
      if (schools.length > 0 && !taskFallbackSchool) {
        taskFallbackSchool = schools[0].school;
      }

      for (const cm of courses) {
        // 找该课程左侧最近出现的高校；若同行右侧唯一高校也可关联
        const preceding = [...schools].reverse().find((sm) => sm.start <= cm.start);
        const matchedSchool = preceding?.school || (schools.length === 1 ? schools[0].school : taskFallbackSchool);
        if (matchedSchool) {
          recordVote(cm.course, matchedSchool, weight);
        }
      }
    }
  }

  const resolved = new Map<string, string>();
  tally.forEach((schoolVotes, course) => {
    let bestSchool = '';
    let bestScore = -1;
    schoolVotes.forEach((score, school) => {
      if (score > bestScore) {
        bestScore = score;
        bestSchool = school;
      }
    });
    if (bestSchool) {
      resolved.set(course, bestSchool);
    }
  });

  return resolved;
}

export interface TaskMonthlyClassification {
  subSections: MonthlySubSectionId[];
  isSpecialty: boolean;
  isDisciplineEngine: boolean;
}

/**
 * 多标签分类器：判断一条任务涉及月报的哪些具体模块
 * 支持一条任务同时命中多个模块（例如：“贵理工《高分子物理》完成图谱与数字人建设”同时计入图谱和数字人）
 */
export function classifyTaskForMonthly(task: Task): TaskMonthlyClassification {
  // 仅依据任务标题与标签分类，绝不扫描 task.desc 中的长篇方案原文或会议纪要
  const rawFull = task.title || '';
  const lowerFull = rawFull.toLowerCase();
  const tags = (task.tags || []).map((t) => t.toLowerCase());

  // 排除显式属于“下周计划/售前投标”且未完成的非本月建设项
  if (rawFull.startsWith('下周') && !task.completed) {
    return { subSections: [], isSpecialty: false, isDisciplineEngine: false };
  }
  // 排除明显内部例会/杂务备忘
  if (/^(?:周会|例会|开会|买|取|寄|报销|请假)/.test(rawFull.trim())) {
    return { subSections: [], isSpecialty: false, isDisciplineEngine: false };
  }

  // 1. 识别第三部分：学科引擎建设
  const isDisciplineEngine =
    /学科引擎|学科大模型|大模型申报|学科平台|学科知识库/.test(lowerFull) ||
    tags.some((t) => t.includes('学科引擎'));

  // 2. 识别第二部分：智慧专业建设
  const isSpecialty =
    /智慧专业|专业建设|专业智能体|[一二三四五六七八九十\d]+大专业|专业图谱|毕业要求|培养方案|专业方案/.test(lowerFull) ||
    tags.some((t) => t.includes('智慧专业') || t.includes('专业建设'));

  // 在检测第一部分课程级模块前，先屏蔽“专业智能体/学科大模型”等词，防止误触课程“智能体”
  const courseTestText = lowerFull
    .replace(/专业智能体/g, '')
    .replace(/智慧专业/g, '')
    .replace(/学科引擎/g, '')
    .replace(/学科大模型/g, '');

  const subSections = new Set<MonthlySubSectionId>();

  // 检查（7）AI学伴和知识图谱的发布和雨课堂的应用（优先识别“图谱发布/学伴发布/雨课堂”）
  const hitPublishRain =
    MONTHLY_SUBSECTIONS[6].keywords.some((kw) => courseTestText.includes(kw.toLowerCase())) ||
    tags.some((t) => t.includes('雨课堂')) ||
    (/(?:知识图谱|图谱|学伴)/.test(courseTestText) && /(?:发布|雨课堂)/.test(courseTestText));

  if (hitPublishRain) {
    subSections.add('publish_rain');
  }

  // 逐项检查第一部分其余子模块
  for (const sub of MONTHLY_SUBSECTIONS) {
    if (sub.id === 'publish_rain') continue;

    // 若仅因“知识图谱发布”命中图谱词，不重复计入图谱建设，除非同时含建设/搭建/修改/检查
    if (sub.id === 'kg' && hitPublishRain && !/(?:建设|搭建|修改|检查|思政|能力|素质|问题图谱)/.test(courseTestText)) {
      continue;
    }

    // 对（8）培训、答疑等支持：不因为通用“售后”标签就把例会/杂事拉入，要求标题或应用标签明确体现培训/答疑/支持
    const effectiveTags =
      sub.id === 'training_support'
        ? sub.tags.filter((st) => !st.includes('售后'))
        : sub.tags;

    const tagHit = effectiveTags.some((st) => tags.some((t) => t.includes(st.toLowerCase())));
    const kwHit = sub.keywords.some((kw) => courseTestText.includes(kw.toLowerCase()));

    if (tagHit || kwHit) {
      // 如果整条任务纯粹是智慧专业或学科引擎（没有任何《课程》，也没有明确课程词），避免误入课程模块
      const hasCourseSignal =
        /[《<][^》>]+[》>]/.test(rawFull) ||
        rawFull.includes('课程') ||
        KNOWN_COURSES.some((c) => rawFull.includes(c));

      if ((isSpecialty || isDisciplineEngine) && !hasCourseSignal && (sub.id === 'agent' || sub.id === 'training_support')) {
        continue;
      }

      subSections.add(sub.id);
    }
  }

  return {
    subSections: Array.from(subSections),
    isSpecialty,
    isDisciplineEngine,
  };
}

/**
 * 从一段文本中提取「高校 -> 课程列表 / 补充说明」配对
 */
export function extractSchoolCoursePairsFromText(
  text: string,
  courseToSchoolMap: Map<string, string>
): {
  schoolCourses: Map<string, string[]>;
  schoolNotes: Map<string, string>;
} {
  const schoolCourses = new Map<string, string[]>();
  const schoolNotes = new Map<string, string>();

  const addCourse = (school: string, course: string) => {
    const list = schoolCourses.get(school) || [];
    if (!list.includes(course)) {
      list.push(course);
    }
    schoolCourses.set(school, list);
  };

  const lines = text
    .replace(/#\S+/g, '')
    .split(/[\r\n；;]+/)
    .map((l) => l.trim())
    .filter(Boolean);

  let lastSchoolInTask: string | undefined;

  for (const line of lines) {
    const schools = findSchoolMentionsInLine(line);
    const courses = findCourseMentionsInLine(line);

    if (schools.length > 0) {
      lastSchoolInTask = schools[0].school;
    }

    if (courses.length > 0) {
      for (const cm of courses) {
        // 1. 优先取同一行中位于该课程之前的最近高校
        const precedingSchool = [...schools].reverse().find((sm) => sm.start <= cm.start)?.school;
        // 2. 其次若同行只有一个高校，归属该高校
        const singleLineSchool = schools.length === 1 ? schools[0].school : undefined;
        // 3. 其次取同任务上文出现的高校
        // 4. 再次通过跨任务「课程->高校」知识图谱反推
        const resolvedSchool =
          precedingSchool ||
          singleLineSchool ||
          lastSchoolInTask ||
          courseToSchoolMap.get(cm.course) ||
          OTHER_SCHOOL_LABEL;

        addCourse(resolvedSchool, cm.course);
      }
    } else if (schools.length > 0) {
      // 该行提到了高校，但没有具体《课程名》（如：“贵州师范大学数学科学学院教师培训工作坊”或“完成贵州大学30门课程图谱检查”）
      const cleanedNote = cleanSchoolActionNote(line, schools.map((s) => s.school));
      for (const sm of schools) {
        if (cleanedNote) {
          schoolNotes.set(sm.school, cleanedNote);
        }
      }
    }
  }

  return { schoolCourses, schoolNotes };
}

function cleanSchoolActionNote(line: string, schoolNames: string[]): string {
  let res = line.trim();
  for (const sName of schoolNames) {
    const entity = KNOWN_SCHOOLS.find((e) => e.fullName === sName);
    const aliases = entity ? entity.aliases : [sName];
    for (const al of aliases) {
      res = res.replace(new RegExp(escapeRegExp(al), 'g'), '');
    }
  }
  res = res.replace(/^[、，,：:\s+-]+|[、，,。：:\s]+$/g, '').trim();
  res = res.replace(/^(?:完成|推进|开展|组织召开)\s*/, '');
  return res;
}

const CHINESE_NUMS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
function toChineseCount(n: number): string {
  if (n >= 1 && n <= 10) return CHINESE_NUMS[n];
  return String(n);
}

/**
 * 针对「2. 智慧专业建设」按学校提取二级学院/专业名称与建设动作，自动合成为精炼月报句式
 * 示例输出：材料学院、资环学院、化工学院三大专业建设+专业智能体搭建
 */
function synthesizeSpecialtyForSchool(school: string, schoolTasks: Task[]): string {
  const colleges: string[] = [];
  let explicitMajorCount: number | null = null;
  let hasSpecialtyAgent = false;
  let hasPlanOrGradReq = false;
  let hasGraph = false;
  const rawSnippets: string[] = [];

  for (const t of schoolTasks) {
    const rawText = (t.title || '').replace(/#\S+/g, '').trim();
    // 先剥离所有高校全称与简称，避免高校名与二级学院粘连（如“贵理工材料学院” -> “材料学院”）
    let cleanText = rawText;
    for (const { alias } of SORTED_SCHOOL_ALIASES) {
      cleanText = cleanText.replace(new RegExp(escapeRegExp(alias), 'gi'), ' ');
    }
    if (school && school !== OTHER_SCHOOL_LABEL) {
      cleanText = cleanText.replace(new RegExp(escapeRegExp(school), 'g'), ' ');
    }

    // 若用户直接写了规范格式（如“贵州理工学院 材料学院、资环学院、化工学院三大专业建设+专业智能体搭建”），记录后半段
    const directFormatted = cleanSchoolActionNote(t.title || '', [school]);
    if (/(?:专业建设|专业智能体)/.test(directFormatted) && directFormatted.includes('+')) {
      if (!rawSnippets.includes(directFormatted)) {
        rawSnippets.push(directFormatted);
      }
    }

    // 1. 按顿号/逗号/空格/连词切分子句后抽取二级学院（如 材料学院、资环学院、化工学院、矿业学院、机械工程学院）
    const collegeMatches = cleanText.matchAll(/([\u4e00-\u9fa5]{2,10}?学院)/g);
    let textWithoutColleges = cleanText;
    for (const m of collegeMatches) {
      const cand = m[1].replace(/^(?:推进|完成|开展|组织|及|与|和)/, '').trim();
      if (cand !== school && isSecondaryCollegeName(cand)) {
        if (!colleges.includes(cand)) {
          colleges.push(cand);
        }
        textWithoutColleges = textWithoutColleges.replace(new RegExp(escapeRegExp(m[1]), 'g'), ' ');
      }
    }

    // 2. 在剔除二级学院后的剩余文本中抽取独立“xx专业”（如“机械工程专业”、“化工智慧专业”）
    const clauses = textWithoutColleges.split(/[、，,。；;\s与和及+“”"（）()]+/);
    for (const clause of clauses) {
      const majorMatch = clause.match(/([\u4e00-\u9fa5]{2,6}?)(?:智慧)?专业/);
      if (majorMatch) {
        const maj = majorMatch[1]
          .replace(/^(?:推进|完成|开展|填报|梳理|修改|检查)/, '')
          .trim();
        if (
          maj.length >= 2 &&
          !/^(?:智慧|各大|大|个|门|本|该|相关|建设|搭建|申报|引擎|课程|服务期|主动|无法|对标|彻底|衔接|打造|对接|讲一下|必须)/.test(maj) &&
          !/(?:满足|联系|对接|打通|衔接|打造|建设|搭建|推进|修改|检查|汇报|学院|智能体|引擎|一次)$/.test(maj) &&
          !colleges.some((c) => c.includes(maj))
        ) {
          const label = `${maj}专业`;
          if (!colleges.includes(label)) {
            colleges.push(label);
          }
        }
      }
    }

    const countMatch = cleanText.match(/([0-9一二三四五六七八九十]+)\s*(?:个|大)(?:智慧)?专业/);
    if (countMatch) {
      const rawNum = countMatch[1];
      const parsed = /^\d+$/.test(rawNum) ? parseInt(rawNum, 10) : CHINESE_NUMS.indexOf(rawNum);
      if (parsed > 0) explicitMajorCount = Math.max(explicitMajorCount || 0, parsed);
    }

    if (/专业智能体|智能体搭建|智能体建设/.test(cleanText)) hasSpecialtyAgent = true;
    if (/毕业要求|建设方案|培养方案|方案检查|方案修改/.test(cleanText)) hasPlanOrGradReq = true;
    if (/图谱/.test(cleanText)) hasGraph = true;
  }

  // 如果单条已是标准 "+" 格式且无跨任务合并需求，直接采用
  if (schoolTasks.length === 1 && rawSnippets.length === 1) {
    return rawSnippets[0];
  }

  const parts: string[] = [];
  if (colleges.length > 0) {
    const count = explicitMajorCount && explicitMajorCount >= colleges.length ? explicitMajorCount : colleges.length;
    const allEndWithMajor = colleges.every((c) => c.endsWith('专业'));
    const suffix =
      count >= 3
        ? `${toChineseCount(count)}大专业建设`
        : allEndWithMajor
        ? '建设'
        : '专业建设';
    parts.push(`${colleges.join('、')}${suffix}`);
  } else if (explicitMajorCount) {
    parts.push(`${toChineseCount(explicitMajorCount)}大智慧专业建设`);
  } else {
    parts.push('智慧专业建设');
  }

  const extras: string[] = [];
  if (hasSpecialtyAgent) extras.push('专业智能体搭建');
  if (hasGraph) extras.push('专业图谱搭建');
  if (hasPlanOrGradReq) extras.push('毕业要求与建设方案完善');

  return extras.length > 0 ? `${parts.join('')}+${extras.join('+')}` : parts.join('');
}

/**
 * 针对「3. 学科引擎建设」按学校提取学科名称与大模型申报动作，自动合成为精炼月报句式
 * 示例输出：机械工程学科引擎建设+学科大模型申报
 */
function synthesizeEngineForSchool(school: string, schoolTasks: Task[]): string {
  const disciplines: string[] = [];
  let explicitEngineCount: string | null = null;
  let hasLlmApply = false;
  let hasDataset = false;
  const directFormattedList: string[] = [];

  for (const t of schoolTasks) {
    const rawText = (t.title || '').replace(/#\S+/g, '').trim();
    let cleanText = rawText;
    for (const { alias } of SORTED_SCHOOL_ALIASES) {
      cleanText = cleanText.replace(new RegExp(escapeRegExp(alias), 'gi'), ' ');
    }
    if (school && school !== OTHER_SCHOOL_LABEL) {
      cleanText = cleanText.replace(new RegExp(escapeRegExp(school), 'g'), ' ');
    }

    const cleaned = cleanSchoolActionNote(t.title || '', [school]);
    if (/学科引擎/.test(cleaned) && cleaned.includes('+') && !/专业建设/.test(cleaned)) {
      if (!directFormattedList.includes(cleaned)) {
        directFormattedList.push(cleaned);
      }
    }

    const countMatch = cleanText.match(/([0-9一二三四五六七八九十]+大)学科引擎/);
    if (countMatch) {
      explicitEngineCount = countMatch[1];
    }

    const clauses = cleanText.split(/[、，,。；;\s与和及+“”"（）()]+/);
    for (const clause of clauses) {
      const discMatch = clause.match(/([\u4e00-\u9fa5]{2,8}?)(?:学科引擎|学科大模型)/);
      if (discMatch) {
        const d = discMatch[1]
          .replace(/^(?:推进|完成|开展|申报|搭建)/, '')
          .trim();
        if (
          d.length >= 2 &&
          !/^(?:各大|大|个|相关|高校|建设|搭建|申报)/.test(d) &&
          !/(?:建设|申报|搭建|推进|完成|引擎|模型)$/.test(d) &&
          !disciplines.includes(d)
        ) {
          disciplines.push(d);
        }
      }
    }

    if (/大模型申报|学科大模型|模型申报|申报/.test(cleanText)) hasLlmApply = true;
    if (/数据集|语料|知识库/.test(cleanText)) hasDataset = true;
  }

  if (schoolTasks.length === 1 && directFormattedList.length === 1) {
    return directFormattedList[0];
  }

  let mainPart = '学科引擎建设';
  if (disciplines.length > 0) {
    mainPart = `${disciplines.join('、')}学科引擎建设`;
  } else if (explicitEngineCount) {
    mainPart = `${explicitEngineCount}学科引擎建设`;
  }

  const extras: string[] = [];
  if (hasLlmApply) extras.push('学科大模型申报');
  if (hasDataset) extras.push('学科数据集构建');

  return extras.length > 0 ? `${mainPart}+${extras.join('+')}` : mainPart;
}

/**
 * 主入口：将选定月份区间内的零散任务一键聚合成结构化月报数据（零外部 API）
 */
export function aggregateTasksToMonthlyReport(
  allTasks: Task[],
  monthRange: { start: Date; end: Date },
  options: { includeCompleted: boolean; includeDue: boolean }
): MonthlyReportData {
  const monthTasks = allTasks.filter((t) =>
    isTaskInDateRange(t, monthRange.start, monthRange.end, options)
  );

  const monthTaskIdSet = new Set(monthTasks.map((t) => t.id));
  // 利用全量历史任务构建「课程->学校」反推字典
  const courseToSchoolMap = buildCourseToSchoolMap(allTasks, monthTaskIdSet);

  // 1. 聚合容器：subSectionId -> school -> { courses, notes, taskIds }
  const subBuckets = new Map<
    MonthlySubSectionId,
    Map<string, { courses: string[]; notes: string[]; taskIds: string[] }>
  >();

  const ensureSubSchool = (subId: MonthlySubSectionId, school: string) => {
    let schoolMap = subBuckets.get(subId);
    if (!schoolMap) {
      schoolMap = new Map();
      subBuckets.set(subId, schoolMap);
    }
    let entry = schoolMap.get(school);
    if (!entry) {
      entry = { courses: [], notes: [], taskIds: [] };
      schoolMap.set(school, entry);
    }
    return entry;
  };

  // 2. 智慧专业与学科引擎按学校分桶：school -> Task[]
  const specialtyBySchool = new Map<string, Task[]>();
  const engineBySchool = new Map<string, Task[]>();

  for (const task of monthTasks) {
    const classification = classifyTaskForMonthly(task);
    const fullText = task.title || '';

    // 处理第一部分：AI课程内容建设
    if (classification.subSections.length > 0) {
      const { schoolCourses, schoolNotes } = extractSchoolCoursePairsFromText(
        fullText,
        courseToSchoolMap
      );

      for (const subId of classification.subSections) {
        const subDef = MONTHLY_SUBSECTIONS.find((s) => s.id === subId);

        schoolCourses.forEach((courses, school) => {
          const bucket = ensureSubSchool(subId, school);
          for (const c of courses) {
            if (!bucket.courses.includes(c)) {
              bucket.courses.push(c);
            }
          }
          if (!bucket.taskIds.includes(task.id)) {
            bucket.taskIds.push(task.id);
          }
        });

        schoolNotes.forEach((note, school) => {
          // 过滤长段落与内部会议/杂事备忘
          if (!note || note.length > 45 || /(?:周会|权限|资源包|必须|讲一下|本方案|维度)/.test(note)) {
            return;
          }
          const bucket = ensureSubSchool(subId, school);
          // 仅当该校尚无具体课程时才保留精炼说明，避免在《课程》后面再挂冗长括号备注
          if (bucket.courses.length === 0) {
            if (!bucket.notes.includes(note)) {
              bucket.notes.push(note);
            }
          }
          if (!bucket.taskIds.includes(task.id)) {
            bucket.taskIds.push(task.id);
          }
        });
      }
    }

    // 处理第二部分：智慧专业建设
    if (classification.isSpecialty) {
      const schools = findSchoolMentionsInLine(task.title || '');
      const uniqueSchools =
        schools.length > 0
          ? Array.from(new Set(schools.map((s) => s.school)))
          : [OTHER_SCHOOL_LABEL];

      for (const sch of uniqueSchools) {
        const list = specialtyBySchool.get(sch) || [];
        list.push(task);
        specialtyBySchool.set(sch, list);
      }
    }

    // 处理第三部分：学科引擎建设
    if (classification.isDisciplineEngine) {
      const schools = findSchoolMentionsInLine(task.title || '');
      const uniqueSchools =
        schools.length > 0
          ? Array.from(new Set(schools.map((s) => s.school)))
          : [OTHER_SCHOOL_LABEL];

      for (const sch of uniqueSchools) {
        const list = engineBySchool.get(sch) || [];
        list.push(task);
        engineBySchool.set(sch, list);
      }
    }
  }

  // 组装第一部分结果（每个子模块内部按课程数量降序排列，把“其他院校”放在末尾）
  const courseGroups: SchoolCourseGroup[] = [];
  for (const sub of MONTHLY_SUBSECTIONS) {
    const schoolMap = subBuckets.get(sub.id);
    if (!schoolMap) continue;

    const entries = Array.from(schoolMap.entries())
      .filter(([, val]) => val.courses.length > 0 || val.notes.length > 0)
      .sort(([schoolA, valA], [schoolB, valB]) => {
        if (schoolA === OTHER_SCHOOL_LABEL) return 1;
        if (schoolB === OTHER_SCHOOL_LABEL) return -1;
        if (valB.courses.length !== valA.courses.length) {
          return valB.courses.length - valA.courses.length;
        }
        return 0;
      });

    for (const [school, val] of entries) {
      courseGroups.push({
        id: `mgrp_${sub.id}_${school}`,
        subSectionId: sub.id,
        school,
        courses: val.courses,
        notes: val.notes,
        sourceTaskIds: val.taskIds,
      });
    }
  }

  // 组装第二部分：智慧专业建设
  const specialtyEntries: SchoolSummaryEntry[] = [];
  specialtyBySchool.forEach((tasksForSchool, school) => {
    specialtyEntries.push({
      id: `msp_${school}`,
      sectionId: 'smart_specialty',
      school,
      content: synthesizeSpecialtyForSchool(school, tasksForSchool),
      sourceTaskIds: tasksForSchool.map((t) => t.id),
    });
  });

  // 组装第三部分：学科引擎建设
  const engineEntries: SchoolSummaryEntry[] = [];
  engineBySchool.forEach((tasksForSchool, school) => {
    engineEntries.push({
      id: `meng_${school}`,
      sectionId: 'discipline_engine',
      school,
      content: synthesizeEngineForSchool(school, tasksForSchool),
      sourceTaskIds: tasksForSchool.map((t) => t.id),
    });
  });

  return {
    courseGroups,
    specialtyEntries,
    engineEntries,
  };
}

/**
 * 辅助解析用户在输入框手动粘贴的一行内容（如 "贵理工《高分子物理》《物理化学1》"），供快速增量归并
 */
export function parseQuickCourseInput(
  rawInput: string,
  allTasks: Task[] = []
): { school: string; courses: string[]; note?: string } {
  const trimmed = rawInput.trim();
  const map = buildCourseToSchoolMap(allTasks);
  const schools = findSchoolMentionsInLine(trimmed);
  const courses = findCourseMentionsInLine(trimmed).map((c) => c.course);

  let school: string | undefined = schools[0]?.school;
  if (!school && courses.length > 0) {
    school = map.get(courses[0]);
  }
  const finalSchool = school || OTHER_SCHOOL_LABEL;

  const note = courses.length === 0 ? cleanSchoolActionNote(trimmed, schools.map((s) => s.school)) : undefined;
  return { school: finalSchool, courses, note };
}

// ============================================================================
// 月报文本格式化输出引擎
// ============================================================================

export interface GenerateMonthlyTextOptions {
  mode?: MonthlyFormatMode;     // 'compact_filled' (默认案例实填模式) | 'full_template' (完整8项模版) | 'markdown'
  showCourseCount?: boolean;    // 是否自动统计并展示 "{N}门课程..."
}

export function formatSchoolCourseGroupLine(
  group: SchoolCourseGroup,
  subDef: MonthlySubSectionDef
): string {
  if (group.customLine && group.customLine.trim()) {
    return group.customLine.trim();
  }

  const coursePart = group.courses.map((c) => `《${c}》`).join('');

  if (coursePart) {
    if (!subDef.isCourseCentric && group.notes.length > 0) {
      return `${group.school}${coursePart}（${group.notes.join('；')}）`;
    }
    return `${group.school}${coursePart}`;
  }

  if (group.notes.length > 0) {
    return `${group.school}：${group.notes.join('；')}`;
  }

  return group.school;
}

export function generateMonthlyReportContent(
  data: MonthlyReportData,
  options: GenerateMonthlyTextOptions = {}
): string {
  const { mode = 'compact_filled', showCourseCount = true } = options;
  const lines: string[] = [];

  const isMarkdown = mode === 'markdown';
  const isFullTemplate = mode === 'full_template';

  // 1. AI课程内容建设
  if (isMarkdown) {
    lines.push('## 1. AI课程内容建设');
  } else if (isFullTemplate) {
    lines.push('1.AI课程内容建设');
  } else {
    lines.push('1. AI课程内容建设');
  }

  let dynamicIndex = 0;
  let hasAnyCourseSub = false;

  for (const sub of MONTHLY_SUBSECTIONS) {
    const groups = data.courseGroups.filter(
      (g) =>
        g.subSectionId === sub.id &&
        (Boolean(g.customLine?.trim()) || g.courses.length > 0 || g.notes.length > 0)
    );

    const totalCourses = groups.reduce((sum, g) => sum + g.courses.length, 0);

    if (!isFullTemplate && groups.length === 0) {
      // 实填精简模式下，跳过无内容的子模块并自动顺延（1）（2）（3）序号
      continue;
    }

    hasAnyCourseSub = true;
    dynamicIndex += 1;
    const seqNum = isFullTemplate ? sub.templateIndex : dynamicIndex;

    const customOverride = data.subSectionTitleOverrides?.[sub.id]?.trim();
    let subHeadingText = '';

    if (customOverride) {
      subHeadingText = customOverride;
    } else if (isFullTemplate) {
      subHeadingText =
        showCourseCount && totalCourses > 0
          ? `${sub.templateTitle}（共${totalCourses}门课程）`
          : sub.templateTitle;
    } else {
      subHeadingText =
        showCourseCount && totalCourses > 0
          ? sub.filledTitleWithCount(totalCourses)
          : sub.filledTitlePlain;
    }

    if (isMarkdown) {
      lines.push(`### （${seqNum}）${subHeadingText}`);
    } else {
      lines.push(`（${seqNum}）${subHeadingText}`);
    }

    if (groups.length === 0) {
      lines.push(isMarkdown ? '- 暂无' : '暂无');
    } else {
      for (const g of groups) {
        const line = formatSchoolCourseGroupLine(g, sub);
        lines.push(isMarkdown ? `- ${line}` : line);
      }
    }
  }

  if (!hasAnyCourseSub && !isFullTemplate) {
    lines.push('暂无本月AI课程建设记录');
  }

  // 2. 智慧专业建设
  if (isMarkdown) {
    lines.push('');
    lines.push('## 2. 智慧专业建设');
  } else if (isFullTemplate) {
    lines.push('2.智慧专业具体建设内容');
  } else {
    lines.push('2. 智慧专业建设');
  }

  if (data.specialtyEntries.length === 0) {
    lines.push(isMarkdown ? '- 暂无' : '暂无');
  } else {
    for (const item of data.specialtyEntries) {
      const formatted = item.school === OTHER_SCHOOL_LABEL
        ? item.content.trim()
        : `${item.school} ${item.content.trim()}`;
      lines.push(isMarkdown ? `- ${formatted}` : formatted);
    }
  }

  // 3. 学科引擎建设
  if (isMarkdown) {
    lines.push('');
    lines.push('## 3. 学科引擎建设');
  } else if (isFullTemplate) {
    lines.push('3.学科引擎具体建设内容');
  } else {
    lines.push('3. 学科引擎建设');
  }

  if (data.engineEntries.length === 0) {
    lines.push(isMarkdown ? '- 暂无' : '暂无');
  } else {
    for (const item of data.engineEntries) {
      const cleanContent = item.content.trim();
      const formatted = item.school === OTHER_SCHOOL_LABEL
        ? cleanContent
        : `${item.school}${cleanContent}`;
      lines.push(isMarkdown ? `- ${formatted}` : formatted);
    }
  }

  return lines.join('\n');
}

/**
 * 复制月报文本到剪贴板（遵循无焦点丢失的无障碍回退策略）
 */
export async function copyMonthlyReportToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const previousFocus = document.activeElement as HTMLElement | null;
    const field = Object.assign(document.createElement('textarea'), { value: text });
    field.setAttribute('readonly', '');
    field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
    document.body.append(field);
    field.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      field.remove();
      previousFocus?.focus({ preventScroll: true });
    }
  }
}

// ============================================================================
// 原始任务数据导出 & AI 整理提示词生成（供用户直接投喂外部 AI 或 Excel 分析）
// ============================================================================

export interface RawExportOptions {
  includeCompleted: boolean;
  includeDue: boolean;
  includeDesc: boolean;
  periodLabel: string;
}

export function getMonthRawTasks(
  allTasks: Task[],
  monthRange: { start: Date; end: Date },
  options: { includeCompleted: boolean; includeDue: boolean }
): Task[] {
  return allTasks
    .filter((t) => isTaskInDateRange(t, monthRange.start, monthRange.end, options))
    .sort((a, b) => {
      const da = a.completedAt || a.dueDate || a.createdAt || '';
      const db = b.completedAt || b.dueDate || b.createdAt || '';
      return da.localeCompare(db);
    });
}

function getTaskDateStr(t: Task): string {
  const raw = t.completed ? t.completedAt || t.dueDate : t.dueDate || t.createdAt;
  if (!raw) return '';
  return raw.slice(0, 10);
}

/**
 * 生成「AI 提示词 + 月报模版 + 本月全部原始任务」文本，粘贴即可让任意 AI 直接输出月报
 */
export function generateAIPromptWithRawTasks(
  tasks: Task[],
  options: RawExportOptions
): string {
  const { includeDesc, periodLabel } = options;

  const taskLines = tasks.map((t, idx) => {
    const status = t.completed ? '已完成' : '未完成/排期';
    const dateStr = getTaskDateStr(t) || '无日期';
    const tagsStr = t.tags && t.tags.length > 0 ? `[${t.tags.join(', ')}] ` : '';
    const descStr =
      includeDesc && t.desc && t.desc.trim()
        ? `\n   备注: ${t.desc.trim().replace(/\r?\n+/g, ' | ').slice(0, 200)}`
        : '';
    return `${idx + 1}. [${status}] (${dateStr}) ${tagsStr}${t.title.trim()}${descStr}`;
  });

  return `你是一个高校智慧课程与AI教学项目月报整理助手。请根据我提供的【${periodLabel} 原始工作任务清单】（共 ${tasks.length} 条），严格按照下面的【月报模版】和【填写案例格式】帮我归纳整理成一份完整、准确、去重后的工作月报。

整理要求：
1. 同一高校在同一建设模块下的多门课程，请合并为一行：高校全称《课程1》《课程2》...，并自动统计该模块去重后的总门数（如“23门课程图谱建设”）。
2. 部分任务可能只写了课程名或简称（如贵理工=贵州理工学院、贵大=贵州大学、民大=贵州民族大学、海医=海南医科大学、贵人文=贵阳人文科技学院、滇池=滇池学院），请结合上下文补全高校全称并归并。
3. 自动过滤内部周会、权限沟通、个人杂事等非对外建设成果，只保留有效业务产出。
4. 若某个子模块本月无内容，可跳过或按模版顺延序号。

【月报标准模版】
1.AI课程内容建设
（1）教育图谱建设：含知识、能力、素质、问题四个图谱
（2）知识碎片库建设
（3）AI工具箱建设
（4）数字人建设
（5）智能体建设、百宝箱建设
（6）AI课程门户建设
（7）AI学伴和知识图谱的发布和雨课堂的应用
（8）培训，答疑等支持
2.智慧专业具体建设内容
3.学科引擎具体建设内容

【输出格式参考案例】
1. AI课程内容建设
（1）23门课程图谱建设
贵州理工学院《高分子物理》《物理化学1》《环境监测》...
（2）23门课程AI工具箱及教学百宝箱建设
...
2. 智慧专业建设
贵州理工学院 材料学院、资环学院、化工学院三大专业建设+专业智能体搭建
3. 学科引擎建设
贵州大学机械工程学科引擎建设+学科大模型申报

【${periodLabel} 原始工作任务清单（共 ${tasks.length} 条）】
${taskLines.length > 0 ? taskLines.join('\n') : '（该时间段内暂无任务记录）'}`;
}

/**
 * 导出纯原始任务清单为 CSV（带 UTF-8 BOM，Excel/WPS 打开不乱码）
 */
export function generateRawTasksCSV(tasks: Task[], includeDesc: boolean): string {
  const escapeCSV = (val: string) => `"${(val || '').replace(/"/g, '""')}"`;
  const headers = includeDesc
    ? ['序号', '状态', '日期', '标签', '任务标题', '详情备注']
    : ['序号', '状态', '日期', '标签', '任务标题'];

  const rows = tasks.map((t, idx) => {
    const base = [
      String(idx + 1),
      t.completed ? '已完成' : '未完成',
      getTaskDateStr(t),
      (t.tags || []).join('、'),
      t.title.trim(),
    ];
    if (includeDesc) {
      base.push((t.desc || '').trim());
    }
    return base.map(escapeCSV).join(',');
  });

  return '\uFEFF' + [headers.map(escapeCSV).join(','), ...rows].join('\n');
}

/**
 * 导出纯原始任务清单为 TXT 文本
 */
export function generateRawTasksTXT(tasks: Task[], options: RawExportOptions): string {
  const lines = [
    `【${options.periodLabel} 原始任务数据导出】共 ${tasks.length} 条`,
    '='.repeat(40),
  ];
  tasks.forEach((t, idx) => {
    const status = t.completed ? '已完成' : '未完成';
    const dateStr = getTaskDateStr(t) || '无日期';
    const tags = t.tags && t.tags.length > 0 ? ` #${t.tags.join(' #')}` : '';
    lines.push(`${idx + 1}. [${status}] [${dateStr}] ${t.title.trim()}${tags}`);
    if (options.includeDesc && t.desc && t.desc.trim()) {
      lines.push(`   备注：${t.desc.trim().replace(/\r?\n/g, ' ')}`);
    }
  });
  return lines.join('\n');
}
