export interface TagRule {
  tag: string;
  keywords: string[];
  enabled: boolean;
}

export interface MatchedTag {
  tag: string;
  matchedKeyword: string;
}

export const DEFAULT_TAG_RULES: TagRule[] = [
  {
    tag: '工作',
    keywords: ['汇报', '周报', '月报', '日报', '方案', '项目', '客户', '需求', '验收', '上线', '交付'],
    enabled: true,
  },
  {
    tag: '会议',
    keywords: ['会议', '例会', '周会', '启动会', '沟通', '宣讲', '培训', '工作坊', '答疑'],
    enabled: true,
  },
  {
    tag: '学习',
    keywords: ['学习', '课程', '复习', '阅读', '读书', '笔记', '论文', '考试'],
    enabled: true,
  },
  {
    tag: '生活',
    keywords: ['买菜', '健身', '体检', '医院', '快递', '缴费', '机票', '酒店', '聚餐'],
    enabled: true,
  },
  {
    tag: '重要',
    keywords: ['紧急', '重要', '截止', 'DDL', '签字', '报销', '发票', '合同'],
    enabled: true,
  },
];

const STORAGE_KEY_TAG_RULES = 'flashlist_auto_tag_rules';

export function getTagRules(): TagRule[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_TAG_RULES);
    if (saved !== null) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (e) {
    // fallback to default
  }
  return DEFAULT_TAG_RULES;
}

export function saveTagRules(rules: TagRule[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_TAG_RULES, JSON.stringify(rules));
  } catch (e) {
    console.error('Failed to save tag rules to localStorage', e);
  }
}

export function addTagRule(tag: string, keywords: string[] = []): TagRule[] {
  const rules = getTagRules();
  const existingIdx = rules.findIndex(r => r.tag === tag);
  let updatedRules: TagRule[];

  if (existingIdx >= 0) {
    const existing = rules[existingIdx];
    const mergedKeywords = Array.from(new Set([...existing.keywords, ...keywords]));
    updatedRules = [...rules];
    updatedRules[existingIdx] = { ...existing, keywords: mergedKeywords, enabled: true };
  } else {
    const newRule: TagRule = {
      tag,
      keywords,
      enabled: true,
    };
    updatedRules = [...rules, newRule];
  }

  saveTagRules(updatedRules);
  return updatedRules;
}

export function deleteTagRule(tag: string): TagRule[] {
  const rules = getTagRules();
  const updatedRules = rules.filter(r => r.tag !== tag);
  saveTagRules(updatedRules);
  return updatedRules;
}

export function renameTagRule(oldTag: string, newTag: string): TagRule[] {
  const rules = getTagRules();
  const updatedRules = rules.map(r => (r.tag === oldTag ? { ...r, tag: newTag } : r));
  saveTagRules(updatedRules);
  return updatedRules;
}

/**
 * 根据输入文本匹配自动打标规则
 * 支持大小写不敏感匹配，支持一个文本匹配多个不同标签
 */
export function matchTagsFromText(text: string, rules?: TagRule[]): MatchedTag[] {
  if (!text || !text.trim()) return [];
  const activeRules = rules || getTagRules();
  const lowerText = text.toLowerCase();
  const results: MatchedTag[] = [];
  const seenTags = new Set<string>();

  for (const rule of activeRules) {
    if (!rule.enabled) continue;
    for (const kw of rule.keywords) {
      const lowerKw = kw.toLowerCase().trim();
      if (!lowerKw) continue;
      if (lowerText.includes(lowerKw)) {
        if (!seenTags.has(rule.tag)) {
          seenTags.add(rule.tag);
          results.push({ tag: rule.tag, matchedKeyword: kw });
        }
        break; // 该标签已命中，跳过检查该规则下的其他词
      }
    }
  }

  return results;
}
