import { format, addDays, startOfWeek, isValid, Day } from 'date-fns';

export interface ParseResult {
  hasDate: boolean;
  hasExplicitDate?: boolean;
  dueDate?: string; // YYYY-MM-DD
  dueTime?: string; // HH:mm
  matchedText?: string;
  cleanTitle: string;
}

const WEEKDAY_MAP: Record<string, Day> = {
  '日': 0, '天': 0, '七': 0,
  '一': 1,
  '二': 2,
  '三': 3,
  '四': 4,
  '五': 5,
  '六': 6,
};

export function parseNaturalDate(input: string): ParseResult {
  if (!input || !input.trim()) {
    return { hasDate: false, hasExplicitDate: false, cleanTitle: input };
  }

  const now = new Date();
  let matchedDate: Date | null = null;
  let hasExplicitDate = false;
  let matchedTimeStr: string | undefined = undefined;
  const matchedSubstrings: string[] = [];

  const text = input;
  let textForTime = input;

  // 1. 相对日期（限制天数上限 3650 天防止 Invalid Date 崩溃）
  const relativeMatch = text.match(/(今天|今日|明天|明日|后天|大后天|(\d{1,4})天后)/);
  if (relativeMatch) {
    const raw = relativeMatch[0];
    if (raw === '今天' || raw === '今日') {
      matchedDate = now;
    } else if (raw === '明天' || raw === '明日') {
      matchedDate = addDays(now, 1);
    } else if (raw === '后天') {
      matchedDate = addDays(now, 2);
    } else if (raw === '大后天') {
      matchedDate = addDays(now, 3);
    } else if (relativeMatch[2]) {
      const days = parseInt(relativeMatch[2], 10);
      if (days >= 0 && days <= 3650) {
        matchedDate = addDays(now, days);
      }
    }
    if (matchedDate && isValid(matchedDate)) {
      hasExplicitDate = true;
      matchedSubstrings.push(raw);
      textForTime = textForTime.replace(raw, ' ');
    } else {
      matchedDate = null;
    }
  }

  // 2. 星期（统一以周一为一周起始日，修正“下周X”多加7天与“本周一”跳下周问题）
  if (!matchedDate) {
    const weekMatch = text.match(/(本周|这周|下周|下星期|星期|周|礼拜)([一二三四五六日天])/);
    if (weekMatch) {
      const prefix = weekMatch[1];
      const dayChar = weekMatch[2];
      const targetDay = WEEKDAY_MAP[dayChar];

      if (targetDay !== undefined) {
        const thisWeekStart = startOfWeek(now, { weekStartsOn: 1 }); // 本周一
        const isoOffset = (targetDay + 6) % 7; // 周一=0 .. 周日=6
        if (prefix.includes('下')) {
          matchedDate = addDays(thisWeekStart, 7 + isoOffset);
        } else if (prefix === '本周' || prefix === '这周') {
          matchedDate = addDays(thisWeekStart, isoOffset);
        } else {
          // 裸写“周X / 星期X”：取今天及之后最近的一个周X
          const currentDay = now.getDay() as Day;
          const dayDiff = (targetDay - currentDay + 7) % 7;
          matchedDate = addDays(now, dayDiff);
        }
        hasExplicitDate = true;
        matchedSubstrings.push(weekMatch[0]);
        textForTime = textForTime.replace(weekMatch[0], ' ');
      }
    }
  }

  // 3. 绝对日期（校验真实月/日，防止 2月30日 溢出为 3月2日）
  if (!matchedDate) {
    const absDateMatch = text.match(/(?:(\d{4})年)?(\d{1,2})月(\d{1,2})[日号]?/);
    if (absDateMatch) {
      const year = absDateMatch[1] ? parseInt(absDateMatch[1], 10) : now.getFullYear();
      const month = parseInt(absDateMatch[2], 10);
      const day = parseInt(absDateMatch[3], 10);
      if (year >= 1970 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        const candidate = new Date(year, month - 1, day);
        if (
          isValid(candidate) &&
          candidate.getFullYear() === year &&
          candidate.getMonth() === month - 1 &&
          candidate.getDate() === day
        ) {
          matchedDate = candidate;
          hasExplicitDate = true;
          matchedSubstrings.push(absDateMatch[0]);
          textForTime = textForTime.replace(absDateMatch[0], ' ');
        }
      }
    }
  }

  // 4. 具体时刻（在剔除日期子串后的文本中搜索，支持多个数字场景如“审核10门课 下午3点开会”）
  const timeRegex =
    /(早上|早晨|上午|中午|下午|晚上|夜里|今晚|明晚)?\s*(\d{1,2})(?:[:：](\d{2})|点(?:半|(\d{1,2})分?)?)/g;
  let timeMatch: RegExpExecArray | null;
  while ((timeMatch = timeRegex.exec(textForTime)) !== null) {
    const fullMatch = timeMatch[0].trim();
    const period = timeMatch[1] || '';
    const rawHour = parseInt(timeMatch[2], 10);
    const afterIndex = timeMatch.index + timeMatch[0].length;
    const trailingText = textForTime.slice(afterIndex);

    // 避免把“3点建议”、“2点要求”、“下午2门课”误判为时间
    if (!period && !fullMatch.includes(':') && !fullMatch.includes('：')) {
      if (/^(?:建议|问题|要求|收获|意见|想法|原因|总结|说明|内容|注意)/.test(trailingText)) {
        continue;
      }
    }

    let minute = 0;
    if (fullMatch.includes('半')) {
      minute = 30;
    } else if (timeMatch[3]) {
      minute = parseInt(timeMatch[3], 10);
    } else if (timeMatch[4]) {
      minute = parseInt(timeMatch[4], 10);
    }

    let hour = rawHour;
    if ((period === '下午' || period === '晚上' || period === '夜里' || period === '今晚' || period === '明晚') && hour >= 1 && hour < 12) {
      hour += 12;
    } else if (period === '中午' && hour >= 1 && hour <= 5) {
      hour += 12;
    } else if ((period === '晚上' || period === '夜里' || period === '今晚' || period === '明晚') && hour === 12) {
      hour = 0;
    }

    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
      continue;
    }

    matchedSubstrings.push(fullMatch);
    matchedTimeStr = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;

    if (!matchedDate) {
      if (period === '明晚') {
        matchedDate = addDays(now, 1);
        hasExplicitDate = true;
      } else if (period === '今晚') {
        matchedDate = now;
        hasExplicitDate = true;
      } else {
        matchedDate = now;
      }
    }
    break;
  }

  if (!matchedDate || !isValid(matchedDate)) {
    return {
      hasDate: false,
      hasExplicitDate: false,
      cleanTitle: input.trim(),
    };
  }

  let cleanTitle = text;
  matchedSubstrings.forEach((sub) => {
    cleanTitle = cleanTitle.replace(sub, ' ');
  });
  cleanTitle = cleanTitle.replace(/\s+/g, ' ').trim();
  if (!cleanTitle) {
    cleanTitle = input.trim();
  }

  const dueDateStr = format(matchedDate, 'yyyy-MM-dd');

  return {
    hasDate: true,
    hasExplicitDate,
    dueDate: dueDateStr,
    dueTime: matchedTimeStr,
    matchedText: matchedSubstrings.join(' '),
    cleanTitle,
  };
}
