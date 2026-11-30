import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  FileText,
  Copy,
  Download,
  Printer,
  RefreshCw,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Check,
  CheckCircle2,
  Edit3,
  BookOpen,
  Filter,
  SunMedium,
  CalendarRange,
  X,
  Hash,
  Sparkles,
  Database,
  Bot,
  FileSpreadsheet,
} from 'lucide-react';
import { Task } from '../types';
import {
  MONTHLY_SUBSECTIONS,
  MonthlySubSectionId,
  MonthlyFormatMode,
  MonthlyReportData,
  MONTHLY_EXAMPLE_DATA,
  SchoolCourseGroup,
  SchoolSummaryEntry,
  getMonthRange,
  getAvailableMonthsWithTaskCounts,
  aggregateTasksToMonthlyReport,
  parseQuickCourseInput,
  generateMonthlyReportContent,
  copyMonthlyReportToClipboard,
  formatSchoolCourseGroupLine,
  findSchoolMentionsInLine,
  getMonthRawTasks,
  generateAIPromptWithRawTasks,
  generateRawTasksCSV,
  generateRawTasksTXT,
} from '../utils/monthlyReportGenerator';
import { downloadReportFile } from '../utils/weeklyReportGenerator';
import { printCurrentReport } from '../utils/clipboardAndExport';
import { format, subMonths, parseISO, startOfDay, endOfDay, isValid } from 'date-fns';

interface MonthlyReportViewProps {
  tasks: Task[];
  onBackToTasks?: () => void;
  onSwitchToDaily?: () => void;
  onSwitchToWeekly?: () => void;
}

// 用于屏幕阅读器重复播报去重（遵循无障碍规范）
let lastLiveStatusMessage = '';

export const MonthlyReportView: React.FC<MonthlyReportViewProps> = ({
  tasks,
  onBackToTasks,
  onSwitchToDaily,
  onSwitchToWeekly,
}) => {
  // 月份偏移 (0: 本月, -1: 上月, 1: 下月)
  const [monthOffset, setMonthOffset] = useState<number>(0);
  const [baseDate] = useState<Date>(new Date());

  // 自定义考勤/月报起止日期区间（如上月25日~本月25日）
  const [useCustomRange, setUseCustomRange] = useState<boolean>(false);
  const [customStart, setCustomStart] = useState<string>(
    format(subMonths(new Date(), 1), 'yyyy-MM-dd')
  );
  const [customEnd, setCustomEnd] = useState<string>(format(new Date(), 'yyyy-MM-dd'));

  // 任务纳入筛选条件
  const [includeCompleted, setIncludeCompleted] = useState<boolean>(true);
  const [includeDue, setIncludeDue] = useState<boolean>(true);

  // 月报排版选项
  const [formatMode, setFormatMode] = useState<MonthlyFormatMode>('compact_filled');
  const [showCourseCount, setShowCourseCount] = useState<boolean>(true);
  const [isExampleMode, setIsExampleMode] = useState<boolean>(false);

  // 结构化月报状态
  const [reportData, setReportData] = useState<MonthlyReportData>({
    courseGroups: [],
    specialtyEntries: [],
    engineEntries: [],
  });

  // 自由编辑预览状态
  const [isDirectEditing, setIsDirectEditing] = useState<boolean>(false);
  const [hasManualEdits, setHasManualEdits] = useState<boolean>(false);
  const [editedText, setEditedText] = useState<string>('');
  const [activeMobileTab, setActiveMobileTab] = useState<'organize' | 'preview'>('preview');

  // 复制与通知反馈状态（复用单一定时器，避免连续点击定时器堆叠）
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 各子模块快速新增输入状态
  const [subInputs, setSubInputs] = useState<Record<string, string>>({});
  const [specialtyInput, setSpecialtyInput] = useState<string>('');
  const [engineInput, setEngineInput] = useState<string>('');

  // 单行内联编辑状态
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupLine, setEditingGroupLine] = useState<string>('');
  const [editingSummaryId, setEditingSummaryId] = useState<string | null>(null);
  const [editingSummarySchool, setEditingSummarySchool] = useState<string>('');
  const [editingSummaryContent, setEditingSummaryContent] = useState<string>('');

  // 原始数据导出 & AI 整理提示词弹窗状态
  const [showRawExportModal, setShowRawExportModal] = useState<boolean>(false);
  const [rawIncludeDesc, setRawIncludeDesc] = useState<boolean>(false);
  const [rawOnlyCompleted, setRawOnlyCompleted] = useState<boolean>(false);
  const [rawPromptCopied, setRawPromptCopied] = useState<boolean>(false);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMsg(msg);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 3000);
  };

  // 计算近 12 个月每个月的任务数，方便下拉快速选择有数据的月份
  const availableMonths = useMemo(() => {
    return getAvailableMonthsWithTaskCounts(tasks, { includeCompleted, includeDue });
  }, [tasks, includeCompleted, includeDue]);

  // 当前选定月份起止时间
  const currentMonthInfo = useMemo(() => {
    if (useCustomRange && customStart && customEnd) {
      try {
        const s = startOfDay(parseISO(customStart));
        const e = endOfDay(parseISO(customEnd));
        if (isValid(s) && isValid(e)) {
          return {
            start: s,
            end: e,
            displayLabel: `自定义区间 (${customStart} ~ ${customEnd})`,
            shortLabel: `${customStart}_至_${customEnd}`,
          };
        }
      } catch {
        // fallback to monthOffset
      }
    }
    const r = getMonthRange(baseDate, monthOffset);
    return {
      start: r.start,
      end: r.end,
      displayLabel: r.displayLabel,
      shortLabel: `${r.year}年${r.month}月`,
    };
  }, [baseDate, monthOffset, useCustomRange, customStart, customEnd]);

  // 扫描并按高校自动聚合当月任务
  const scanAndAggregate = () => {
    const aggregated = aggregateTasksToMonthlyReport(tasks, currentMonthInfo, {
      includeCompleted,
      includeDue,
    });
    setReportData(aggregated);
    setIsDirectEditing(false);
    setHasManualEdits(false);
    setIsExampleMode(false);
  };

  useEffect(() => {
    if (!isExampleMode) {
      scanAndAggregate();
    }
  }, [
    currentMonthInfo.start.getTime(),
    currentMonthInfo.end.getTime(),
    includeCompleted,
    includeDue,
    tasks,
  ]);

  // 联动生成右侧预览文本（退出自由编辑时保留手动改动）
  useEffect(() => {
    if (!hasManualEdits) {
      const text = generateMonthlyReportContent(reportData, {
        mode: formatMode,
        showCourseCount,
      });
      setEditedText(text);
    }
  }, [reportData, formatMode, showCourseCount, hasManualEdits]);

  // 切换月份
  const handleChangeMonthOffset = (newOffset: number) => {
    setUseCustomRange(false);
    setIsExampleMode(false);
    setMonthOffset(newOffset);
    const target = availableMonths.find((m) => m.offset === newOffset);
    if (target) {
      showToast(`已切换至 ${target.shortLabel}，扫描到 ${target.taskCount} 项原始任务`);
    }
  };

  // 一键载入标准实填案例（使用 structuredClone 深拷贝，防止编辑污染常量）
  const handleLoadExample = () => {
    setIsExampleMode(true);
    setReportData(structuredClone(MONTHLY_EXAMPLE_DATA));
    setFormatMode('compact_filled');
    setShowCourseCount(true);
    setIsDirectEditing(false);
    setHasManualEdits(false);
    showToast('已载入月报标准实填案例（按高校自动归并演示）');
  };

  // 向第 1 部分某个子模块快速添加“学校+课程”，若学校已存在则自动合并去重课程
  const handleAddCourseGroupInput = (subId: MonthlySubSectionId) => {
    const raw = (subInputs[subId] || '').trim();
    if (!raw) return;

    const { school, courses, note } = parseQuickCourseInput(raw, tasks);

    setReportData((prev) => {
      const existingIdx = prev.courseGroups.findIndex(
        (g) => g.subSectionId === subId && g.school === school && !g.customLine
      );

      if (existingIdx >= 0) {
        const target = prev.courseGroups[existingIdx];
        const mergedCourses = Array.from(new Set([...target.courses, ...courses]));
        const mergedNotes =
          note && !target.notes.includes(note) ? [...target.notes, note] : target.notes;
        const nextGroups = [...prev.courseGroups];
        nextGroups[existingIdx] = {
          ...target,
          courses: mergedCourses,
          notes: mergedNotes,
        };
        return { ...prev, courseGroups: nextGroups };
      }

      const newGroup: SchoolCourseGroup = {
        id: `custom_mgrp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        subSectionId: subId,
        school,
        courses,
        notes: note ? [note] : [],
        sourceTaskIds: [],
      };

      return {
        ...prev,
        courseGroups: [...prev.courseGroups, newGroup],
      };
    });

    setSubInputs((prev) => ({ ...prev, [subId]: '' }));
    setIsDirectEditing(false);
    setHasManualEdits(false);
  };

  // 移除某学校下的单门课程（若该校已无课程且无备注则移除整行）
  const handleRemoveSingleCourse = (groupId: string, courseToRemove: string) => {
    setReportData((prev) => {
      const nextGroups = prev.courseGroups
        .map((g) => {
          if (g.id !== groupId) return g;
          return {
            ...g,
            customLine: undefined,
            courses: g.courses.filter((c) => c !== courseToRemove),
          };
        })
        .filter((g) => g.courses.length > 0 || g.notes.length > 0 || Boolean(g.customLine));

      return { ...prev, courseGroups: nextGroups };
    });
    setIsDirectEditing(false);
    setHasManualEdits(false);
  };

  // 删除整个学校条目
  const handleDeleteCourseGroup = (groupId: string) => {
    setReportData((prev) => ({
      ...prev,
      courseGroups: prev.courseGroups.filter((g) => g.id !== groupId),
    }));
    setIsDirectEditing(false);
    setHasManualEdits(false);
  };

  // 保存第一部分学校整行自定义编辑（同时尝试重新解析学校与《课程》保持门数统计准确）
  const handleSaveGroupLineEdit = (groupId: string) => {
    const trimmed = editingGroupLine.trim();
    if (trimmed) {
      const parsed = parseQuickCourseInput(trimmed, tasks);
      setReportData((prev) => ({
        ...prev,
        courseGroups: prev.courseGroups.map((g) => {
          if (g.id !== groupId) return g;
          if (parsed.courses.length > 0) {
            return {
              ...g,
              school: parsed.school,
              courses: parsed.courses,
              customLine: undefined,
            };
          }
          return {
            ...g,
            customLine: trimmed,
          };
        }),
      }));
    }
    setEditingGroupId(null);
    setEditingGroupLine('');
    setIsDirectEditing(false);
    setHasManualEdits(false);
  };

  // 添加第 2 部分（智慧专业）或第 3 部分（学科引擎）条目
  const handleAddSummaryEntry = (sectionId: 'smart_specialty' | 'discipline_engine') => {
    const raw = (sectionId === 'smart_specialty' ? specialtyInput : engineInput).trim();
    if (!raw) return;

    const mentions = findSchoolMentionsInLine(raw);
    let school = mentions[0]?.school || '其他及待归属院校';
    let content = raw;
    if (mentions.length > 0) {
      content = raw.slice(mentions[0].end).replace(/^[\s：:、，,]+/, '').trim() || raw;
    }

    const newEntry: SchoolSummaryEntry = {
      id: `custom_sum_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sectionId,
      school,
      content,
      sourceTaskIds: [],
    };

    setReportData((prev) => {
      if (sectionId === 'smart_specialty') {
        return { ...prev, specialtyEntries: [...prev.specialtyEntries, newEntry] };
      }
      return { ...prev, engineEntries: [...prev.engineEntries, newEntry] };
    });

    if (sectionId === 'smart_specialty') setSpecialtyInput('');
    else setEngineInput('');
    setIsDirectEditing(false);
    setHasManualEdits(false);
  };

  const handleDeleteSummaryEntry = (
    sectionId: 'smart_specialty' | 'discipline_engine',
    id: string
  ) => {
    setReportData((prev) => {
      if (sectionId === 'smart_specialty') {
        return {
          ...prev,
          specialtyEntries: prev.specialtyEntries.filter((e) => e.id !== id),
        };
      }
      return {
        ...prev,
        engineEntries: prev.engineEntries.filter((e) => e.id !== id),
      };
    });
    setIsDirectEditing(false);
    setHasManualEdits(false);
  };

  const handleSaveSummaryEdit = (
    sectionId: 'smart_specialty' | 'discipline_engine',
    id: string
  ) => {
    if (editingSummaryContent.trim()) {
      const updater = (list: SchoolSummaryEntry[]) =>
        list.map((item) =>
          item.id === id
            ? {
                ...item,
                school: editingSummarySchool.trim() || item.school,
                content: editingSummaryContent.trim(),
              }
            : item
        );

      setReportData((prev) =>
        sectionId === 'smart_specialty'
          ? { ...prev, specialtyEntries: updater(prev.specialtyEntries) }
          : { ...prev, engineEntries: updater(prev.engineEntries) }
      );
    }
    setEditingSummaryId(null);
    setIsDirectEditing(false);
    setHasManualEdits(false);
  };

  // 一键复制（无焦点丢失、无禁用态锁死、带屏幕阅读器实时状态播报）
  const handleCopy = async () => {
    const textToCopy =
      hasManualEdits || isDirectEditing
        ? editedText
        : generateMonthlyReportContent(reportData, { mode: formatMode, showCourseCount });

    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    const ok = await copyMonthlyReportToClipboard(textToCopy);

    setCopyState(ok ? 'copied' : 'failed');
    let announce = ok ? '已复制月报' : '复制失败';
    if (announce === lastLiveStatusMessage) {
      announce += '\u00A0';
    }
    lastLiveStatusMessage = announce;
    setLiveAnnouncement(announce);

    showToast(
      ok
        ? '月报全文已复制到剪贴板！可直接粘贴至 Word / 飞书 / 微信汇报'
        : '复制失败，请手动全选右侧预览文本进行复制'
    );

    copyTimerRef.current = setTimeout(() => {
      setCopyState('idle');
      setLiveAnnouncement('');
    }, 2200);
  };

  // 导出文件
  const handleExportFile = (ext: 'txt' | 'md') => {
    const content =
      ext === 'md'
        ? generateMonthlyReportContent(reportData, { mode: 'markdown', showCourseCount })
        : hasManualEdits || isDirectEditing
        ? editedText
        : generateMonthlyReportContent(reportData, { mode: formatMode, showCourseCount });

    const safeLabel = currentMonthInfo.shortLabel.replace(/[\s\(\)~:]+/g, '_');
    const filename = `${safeLabel}_工作月报.${ext}`;
    const mime =
      ext === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8';
    downloadReportFile(filename, content, mime);
    showToast(`已导出 ${filename}`);
  };

  // 统计汇总指标
  const stats = useMemo(() => {
    const uniqueSchools = new Set<string>();
    let totalCourseMentions = 0;

    for (const g of reportData.courseGroups) {
      if (g.school) uniqueSchools.add(g.school);
      totalCourseMentions += g.courses.length;
    }
    for (const s of reportData.specialtyEntries) {
      if (s.school) uniqueSchools.add(s.school);
    }
    for (const e of reportData.engineEntries) {
      if (e.school) uniqueSchools.add(e.school);
    }

    const totalBlocks =
      reportData.courseGroups.length +
      reportData.specialtyEntries.length +
      reportData.engineEntries.length;

    return {
      schoolCount: uniqueSchools.size,
      totalCourseMentions,
      totalBlocks,
    };
  }, [reportData]);

  // 找出有历史任务的月份供空状态一键跳转
  const nonEmptyMonths = useMemo(
    () => availableMonths.filter((m) => m.taskCount > 0).slice(0, 3),
    [availableMonths]
  );

  // 原始数据导出弹窗中的任务列表与 AI 提示词文本
  const rawMonthTasks = useMemo(() => {
    return getMonthRawTasks(tasks, currentMonthInfo, {
      includeCompleted: true,
      includeDue: !rawOnlyCompleted,
    });
  }, [tasks, currentMonthInfo, rawOnlyCompleted]);

  const aiPromptPreviewText = useMemo(() => {
    return generateAIPromptWithRawTasks(rawMonthTasks, {
      includeCompleted: true,
      includeDue: !rawOnlyCompleted,
      includeDesc: rawIncludeDesc,
      periodLabel: currentMonthInfo.shortLabel,
    });
  }, [rawMonthTasks, rawOnlyCompleted, rawIncludeDesc, currentMonthInfo.shortLabel]);

  const handleCopyAIPrompt = async () => {
    const ok = await copyMonthlyReportToClipboard(aiPromptPreviewText);
    if (ok) {
      setRawPromptCopied(true);
      showToast('已复制【AI 整理指令 + 月报模版 + 当月全部原始任务】，直接粘贴给任意 AI 即可！');
      setTimeout(() => setRawPromptCopied(false), 2500);
    } else {
      showToast('复制失败，请手动全选下方预览复制');
    }
  };

  const handleDownloadRaw = (kind: 'csv' | 'txt' | 'json') => {
    const safeLabel = currentMonthInfo.shortLabel.replace(/[\s\(\)~:]+/g, '_');
    if (kind === 'csv') {
      const csv = generateRawTasksCSV(rawMonthTasks, rawIncludeDesc);
      downloadReportFile(`${safeLabel}_原始任务数据.csv`, csv, 'text/csv;charset=utf-8');
    } else if (kind === 'txt') {
      const txt = generateRawTasksTXT(rawMonthTasks, {
        includeCompleted: true,
        includeDue: !rawOnlyCompleted,
        includeDesc: rawIncludeDesc,
        periodLabel: currentMonthInfo.shortLabel,
      });
      downloadReportFile(`${safeLabel}_原始任务清单.txt`, txt, 'text/plain;charset=utf-8');
    } else {
      const payload = rawMonthTasks.map((t) => ({
        title: t.title,
        completed: t.completed,
        date: t.completedAt || t.dueDate || t.createdAt,
        tags: t.tags,
        ...(rawIncludeDesc ? { desc: t.desc || '' } : {}),
      }));
      downloadReportFile(
        `${safeLabel}_原始任务数据.json`,
        JSON.stringify(payload, null, 2),
        'application/json;charset=utf-8'
      );
    }
    showToast(`已导出 ${safeLabel}_原始任务数据.${kind}`);
  };

  return (
    <div className="flex-1 min-h-0 min-w-0 flex flex-col bg-slate-50 overflow-hidden text-slate-800 relative print:overflow-visible print:bg-white">
      {/* 顶部工具与周期导航栏 */}
      <header className="bg-white border-b border-slate-200 px-3 py-1.5 shrink-0 flex items-center justify-between flex-wrap gap-1.5 shadow-2xs min-w-0 print:hidden">
        {/* 左侧：日报 / 周报 / 月报 一体化切换器 */}
        <div className="flex items-center gap-2 shrink-0">
          {(onSwitchToDaily || onSwitchToWeekly) && (
            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200/80 mr-1">
              {onSwitchToDaily && (
                <button
                  type="button"
                  onClick={onSwitchToDaily}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
                  title="切换到工作日报"
                >
                  <SunMedium size={13} className="text-amber-500" />
                  <span>日报</span>
                </button>
              )}
              {onSwitchToWeekly && (
                <button
                  type="button"
                  onClick={onSwitchToWeekly}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
                  title="切换到工作周报"
                >
                  <FileText size={13} className="text-blue-500" />
                  <span>周报</span>
                </button>
              )}
              <button
                type="button"
                className="flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-white text-indigo-600 shadow-xs"
              >
                <CalendarRange size={13} className="text-indigo-600" />
                <span>月报</span>
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold text-slate-800 whitespace-nowrap">月报导出</span>
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-600 border border-indigo-100 whitespace-nowrap hidden xl:inline">
              按校智能归并 · 免API
            </span>
          </div>
        </div>

        {/* 中间：月份选择器与自定义周期 */}
        <div className="flex items-center gap-1 bg-slate-100/90 p-0.5 rounded-xl border border-slate-200/80 shrink-0">
          <button
            type="button"
            onClick={() => handleChangeMonthOffset(monthOffset - 1)}
            className="p-1 min-w-6 min-h-6 flex items-center justify-center hover:bg-white rounded-lg text-slate-600 transition-colors"
            aria-label="上一个月"
            title="上一个月"
          >
            <ChevronLeft size={14} />
          </button>

          <div className="flex items-center gap-1 px-1 text-xs font-medium text-slate-700">
            <Calendar size={13} className="text-indigo-600 shrink-0" />
            <select
              value={useCustomRange ? 'custom' : monthOffset}
              onChange={(e) => {
                const val = e.target.value;
                if (val === 'custom') {
                  setUseCustomRange(true);
                  setIsExampleMode(false);
                } else {
                  handleChangeMonthOffset(Number(val));
                }
              }}
              className="bg-white border border-slate-200 text-xs font-medium text-slate-800 rounded-lg px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-indigo-500 shadow-2xs cursor-pointer max-w-[145px] truncate"
              title="选择需要汇总的月份"
            >
              {!useCustomRange && !availableMonths.some((m) => m.offset === monthOffset) && (
                <option value={monthOffset}>{currentMonthInfo.displayLabel}</option>
              )}
              {availableMonths.map((m) => (
                <option key={m.offset} value={m.offset}>
                  {m.displayLabel}
                </option>
              ))}
              <option value="custom">📅 自定义考勤/月报区间...</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => handleChangeMonthOffset(monthOffset + 1)}
            className="p-1 min-w-6 min-h-6 flex items-center justify-center hover:bg-white rounded-lg text-slate-600 transition-colors"
            aria-label="下一个月"
            title="下一个月"
          >
            <ChevronRight size={14} />
          </button>

          {(monthOffset !== 0 || useCustomRange) && (
            <button
              type="button"
              onClick={() => handleChangeMonthOffset(0)}
              className="text-[11px] px-1.5 py-0.5 bg-white hover:bg-indigo-50 text-indigo-600 font-medium rounded-lg shadow-2xs border border-slate-200 transition-colors shrink-0"
            >
              本月
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setUseCustomRange(!useCustomRange);
              setIsExampleMode(false);
            }}
            className={`text-[11px] px-1.5 py-0.5 rounded-lg border transition-colors shrink-0 ${
              useCustomRange
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
            title="支持按 25日~次月25日 等跨月周期统计"
          >
            自定义
          </button>
        </div>

        {/* 右侧：统计开关、案例演示、刷新、复制 */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              const next = !showCourseCount;
              setShowCourseCount(next);
              setHasManualEdits(false);
              setIsDirectEditing(false);
              showToast(next ? '已开启子标题课程总门数自动统计' : '已切换为不显示课程总门数');
            }}
            className={`flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-lg border transition-all ${
              showCourseCount
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700 shadow-2xs'
                : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
            }`}
            title="自动统计每个模块去重后的课程总数（如：23门课程图谱建设）"
          >
            <Hash size={13} className={showCourseCount ? 'text-indigo-600' : 'text-slate-400'} />
            <span className="hidden xl:inline">
              {showCourseCount ? '门数统计:开' : '门数统计:关'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleLoadExample}
            className={`flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-lg border transition-colors ${
              isExampleMode
                ? 'bg-amber-100 text-amber-900 border-amber-300 font-bold'
                : 'text-amber-700 bg-amber-50 hover:bg-amber-100/80 border-amber-200'
            }`}
            title="预览真实填写案例效果"
          >
            <BookOpen size={13} className="text-amber-600 shrink-0" />
            <span>{isExampleMode ? '案例中' : '填写案例'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowRawExportModal(true)}
            className="flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100/80 transition-colors whitespace-nowrap"
            title="导出当月原始任务数据，或一键复制模版+任务丢给外部 AI 整理"
          >
            <Database size={13} className="text-emerald-600 shrink-0" />
            <span>数据导出/AI</span>
          </button>

          <button
            type="button"
            onClick={scanAndAggregate}
            className="p-1.5 min-w-6 min-h-6 flex items-center justify-center text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors"
            aria-label="重新扫描当月任务并按学校归并"
            title="重新扫描当月任务并按学校归并"
          >
            <RefreshCw size={13} />
          </button>

          <span className="relative inline-flex items-center">
            <button
              type="button"
              onClick={handleCopy}
              data-copied={copyState === 'copied' ? '' : undefined}
              data-failed={copyState === 'failed' ? '' : undefined}
              className={`flex items-center gap-1 px-2.5 py-1 min-h-6 text-xs font-semibold rounded-lg shadow-xs transition-all ${
                copyState === 'copied'
                  ? 'bg-emerald-600 text-white'
                  : copyState === 'failed'
                  ? 'bg-red-600 text-white'
                  : 'bg-indigo-600 text-white hover:bg-indigo-700 active:scale-95'
              }`}
            >
              {copyState === 'copied' ? (
                <Check size={13} aria-hidden="true" />
              ) : (
                <Copy size={13} aria-hidden="true" />
              )}
              <span>
                {copyState === 'copied'
                  ? '已复制'
                  : copyState === 'failed'
                  ? '重试复制'
                  : '复制月报'}
              </span>
            </button>
            {/* 屏幕阅读器无障碍实时播报区（使用 opacity 控制可见度而非 display:none） */}
            <span
              role="status"
              className="sr-only opacity-0 pointer-events-none"
            >
              {liveAnnouncement}
            </span>
          </span>

          {onBackToTasks && (
            <button
              type="button"
              onClick={onBackToTasks}
              className="text-xs px-2 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors hidden 2xl:block"
            >
              返回待办
            </button>
          )}
        </div>
      </header>

      {/* 填写案例状态提示栏 */}
      {isExampleMode && (
        <div className="bg-amber-50 border-b border-amber-200 px-3 py-1.5 shrink-0 flex items-center justify-between text-xs text-amber-900">
          <div className="flex items-center gap-1.5">
            <Sparkles size={13} className="text-amber-600 shrink-0" />
            <span className="text-[11px]">
              当前正在预览<strong>【标准月报填写案例】</strong>（自动统计门数、按学校聚合同类课程）
            </span>
          </div>
          <button
            type="button"
            onClick={scanAndAggregate}
            className="px-2 py-0.5 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-medium rounded shadow-2xs transition-colors shrink-0"
          >
            切回当月真实任务
          </button>
        </div>
      )}

      {/* 自定义日期区间设置栏 */}
      {useCustomRange && (
        <div className="bg-indigo-50/60 border-b border-indigo-100 px-3 py-1.5 shrink-0 flex items-center flex-wrap gap-2 text-xs text-indigo-900">
          <span className="font-medium flex items-center gap-1 text-[11px]">
            <Filter size={12} />
            自定义月报统计区间：
          </span>
          <input
            type="date"
            value={customStart}
            onChange={(e) => setCustomStart(e.target.value)}
            className="px-2 py-1 bg-white border border-indigo-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
          <span>至</span>
          <input
            type="date"
            value={customEnd}
            onChange={(e) => setCustomEnd(e.target.value)}
            className="px-2 py-1 bg-white border border-indigo-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
          <button
            type="button"
            onClick={scanAndAggregate}
            className="px-2.5 py-1 bg-indigo-600 text-white rounded font-medium hover:bg-indigo-700"
          >
            按该区间聚合
          </button>
        </div>
      )}

      {/* 手机端双栏切换 Tab */}
      <div className="md:hidden flex border-b border-slate-200 bg-white shrink-0 print:hidden">
        <button
          type="button"
          onClick={() => setActiveMobileTab('preview')}
          className={`flex-1 py-2 text-xs font-medium border-b-2 text-center transition-colors ${
            activeMobileTab === 'preview'
              ? 'border-indigo-600 text-indigo-600 font-semibold'
              : 'border-transparent text-slate-500'
          }`}
        >
          月报预览与导出
        </button>
        <button
          type="button"
          onClick={() => setActiveMobileTab('organize')}
          className={`flex-1 py-2 text-xs font-medium border-b-2 text-center transition-colors ${
            activeMobileTab === 'organize'
              ? 'border-indigo-600 text-indigo-600 font-semibold'
              : 'border-transparent text-slate-500'
          }`}
        >
          按校课程归并管理 ({stats.schoolCount}校 · {stats.totalCourseMentions}门次)
        </button>
      </div>

      {/* 主工作区：左侧按校归并工作台 + 右侧实时排版预览 */}
      <div className="flex-1 min-h-0 min-w-0 flex overflow-hidden print:overflow-visible">
        {/* 左侧：按学校与模块聚合管理面板 */}
        <div
          className={`w-full md:w-[48%] lg:w-[46%] min-h-0 min-w-0 border-r border-slate-200 bg-white flex flex-col overflow-hidden print:hidden ${
            activeMobileTab === 'organize' ? 'flex' : 'hidden md:flex'
          }`}
        >
          {/* 左侧统计与筛选栏 */}
          <div className="p-2.5 px-3 border-b border-slate-100 bg-slate-50/70 shrink-0 flex items-center justify-between text-xs flex-wrap gap-2">
            <div className="flex items-center gap-2 text-slate-600">
              <span className="font-semibold text-slate-800">
                共覆盖 {stats.schoolCount} 所高校
              </span>
              <span className="text-slate-300">|</span>
              <span className="text-[11px] text-indigo-600 font-medium">
                归并 {stats.totalCourseMentions} 门次课程
              </span>
            </div>

            <div className="flex items-center gap-2.5 text-[11px] text-slate-500">
              <label className="flex items-center gap-1 cursor-pointer hover:text-slate-700">
                <input
                  type="checkbox"
                  checked={includeCompleted}
                  onChange={(e) => setIncludeCompleted(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>已完成</span>
              </label>
              <label className="flex items-center gap-1 cursor-pointer hover:text-slate-700">
                <input
                  type="checkbox"
                  checked={includeDue}
                  onChange={(e) => setIncludeDue(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>本月排期</span>
              </label>
            </div>
          </div>

          {/* 空数据引导区 */}
          {stats.totalBlocks === 0 && !isExampleMode && (
            <div className="m-3 p-4 bg-amber-50/80 border border-amber-200 rounded-xl text-center text-xs text-amber-900 space-y-2 shrink-0">
              <p className="font-semibold text-amber-800">
                💡 当前月份（{currentMonthInfo.displayLabel}）暂无可归并的任务记录
              </p>
              <p className="text-slate-500 text-[11px]">
                您可以直接点击查看【填写案例】，在下方任意板块手动录入学校与课程，或跳转至有任务的月份：
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleLoadExample}
                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-medium transition-colors shadow-2xs"
                >
                  一键载入填写案例效果
                </button>
                {nonEmptyMonths.map((m) => (
                  <button
                    type="button"
                    key={m.offset}
                    onClick={() => handleChangeMonthOffset(m.offset)}
                    className="px-2.5 py-1 bg-white hover:bg-indigo-600 hover:text-white border border-amber-200 rounded-lg text-indigo-700 font-medium transition-colors shadow-2xs"
                  >
                    {m.shortLabel} ({m.taskCount}项)
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 三大核心板块结构化编辑列表 */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4">
            {/* ==================== 1. AI课程内容建设 ==================== */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-md bg-indigo-600 text-white flex items-center justify-center text-[11px] font-bold">
                    1
                  </span>
                  <span>AI课程内容建设（8大标准子项 · 按高校去重归并）</span>
                </h3>
              </div>

              {MONTHLY_SUBSECTIONS.map((sub) => {
                const groups = reportData.courseGroups.filter((g) => g.subSectionId === sub.id);
                const subCourseCount = groups.reduce((acc, g) => acc + g.courses.length, 0);

                return (
                  <div
                    key={sub.id}
                    className="border border-slate-200/90 rounded-xl bg-white shadow-2xs overflow-hidden"
                  >
                    {/* 子模块标头 */}
                    <div className="px-3 py-2 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[11px] font-bold text-indigo-600 shrink-0">
                          （{sub.templateIndex}）
                        </span>
                        <span
                          className="text-xs font-bold text-slate-800 truncate"
                          title={sub.templateTitle}
                        >
                          {sub.templateTitle}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                            groups.length > 0
                              ? 'bg-indigo-100 text-indigo-700'
                              : 'bg-slate-100 text-slate-400'
                          }`}
                        >
                          {subCourseCount > 0
                            ? `${groups.length}校 · ${subCourseCount}门课`
                            : `${groups.length} 项`}
                        </span>
                      </div>
                    </div>

                    {/* 子模块内各高校课程列表 */}
                    <div className="p-2.5 space-y-2">
                      {groups.length === 0 ? (
                        <div className="text-[11px] text-slate-400 py-1 px-2 bg-slate-50/70 rounded-lg">
                          {formatMode === 'compact_filled'
                            ? '本月暂无对应课程（精简实填模式下将自动隐藏并顺延后续序号）'
                            : '本月暂无对应课程（完整模版模式下输出“暂无”）'}
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {groups.map((grp) => (
                            <div
                              key={grp.id}
                              className="group p-2 rounded-lg bg-slate-50/80 hover:bg-slate-100/80 border border-slate-200/70 transition-all text-xs"
                            >
                              {editingGroupId === grp.id ? (
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    autoFocus
                                    value={editingGroupLine}
                                    onChange={(e) => setEditingGroupLine(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) handleSaveGroupLineEdit(grp.id);
                                      if (e.key === 'Escape') setEditingGroupId(null);
                                    }}
                                    className="flex-1 px-2 py-1 bg-white border border-indigo-500 rounded text-xs focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleSaveGroupLineEdit(grp.id)}
                                    className="px-2 py-1 bg-indigo-600 text-white rounded text-xs hover:bg-indigo-700"
                                  >
                                    保存
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingGroupId(null)}
                                    className="p-1 text-slate-400 hover:text-slate-600"
                                  >
                                    <X size={13} />
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <div className="flex items-center justify-between gap-2 mb-1">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200/70 font-semibold text-[11px] truncate">
                                        🏫 {grp.school}
                                      </span>
                                      {grp.courses.length > 0 && (
                                        <span className="text-[10px] text-slate-400 shrink-0">
                                          {grp.courses.length} 门
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex items-center gap-1 shrink-0 opacity-80 group-hover:opacity-100">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingGroupId(grp.id);
                                          setEditingGroupLine(
                                            formatSchoolCourseGroupLine(grp, sub)
                                          );
                                        }}
                                        className="p-1 text-slate-400 hover:text-indigo-600 rounded"
                                        title="编辑该校整行内容"
                                      >
                                        <Edit3 size={12} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteCourseGroup(grp.id)}
                                        className="p-1 text-slate-400 hover:text-red-500 rounded"
                                        title="移除该校记录"
                                      >
                                        <Trash2 size={12} />
                                      </button>
                                    </div>
                                  </div>

                                  {/* 课程胶囊标签区 */}
                                  {grp.customLine ? (
                                    <div className="text-slate-700 leading-relaxed break-words">
                                      {grp.customLine}
                                    </div>
                                  ) : (
                                    <div className="flex flex-wrap items-center gap-1">
                                      {grp.courses.map((courseName) => (
                                        <span
                                          key={courseName}
                                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[11px] text-slate-700"
                                        >
                                          <span>《{courseName}》</span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleRemoveSingleCourse(grp.id, courseName)
                                            }
                                            className="text-slate-300 hover:text-red-500 ml-0.5"
                                            title={`移除《${courseName}》`}
                                          >
                                            <X size={10} />
                                          </button>
                                        </span>
                                      ))}
                                      {grp.notes.map((n, idx) => (
                                        <span
                                          key={idx}
                                          className="text-[11px] text-slate-600 bg-amber-50/70 border border-amber-200/60 px-1.5 py-0.5 rounded"
                                        >
                                          {n}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* 快速补充：输入“XX大学《课程名称》”回车自动识别学校并合并 */}
                      <div className="flex items-center gap-1.5 pt-0.5 min-w-0">
                        <input
                          type="text"
                          placeholder={`+ 输入如“XX大学《课程名称》”自动归并...`}
                          value={subInputs[sub.id] || ''}
                          onChange={(e) =>
                            setSubInputs({ ...subInputs, [sub.id]: e.target.value })
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) handleAddCourseGroupInput(sub.id);
                          }}
                          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:bg-white placeholder:text-slate-400"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddCourseGroupInput(sub.id)}
                          disabled={!subInputs[sub.id]?.trim()}
                          className="px-2.5 py-1.5 bg-slate-100 hover:bg-indigo-600 hover:text-white text-slate-600 text-xs font-medium rounded-lg disabled:opacity-40 transition-colors flex items-center gap-1 shrink-0"
                        >
                          <Plus size={13} />
                          <span>归并</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ==================== 2. 智慧专业具体建设内容 ==================== */}
            <div className="border border-slate-200/90 rounded-xl bg-white shadow-2xs overflow-hidden">
              <div className="px-3.5 py-2.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-md bg-emerald-600 text-white flex items-center justify-center text-[11px] font-bold">
                    2
                  </span>
                  <span className="text-xs font-bold text-slate-800">
                    智慧专业具体建设内容
                  </span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-medium">
                  {reportData.specialtyEntries.length} 所高校
                </span>
              </div>

              <div className="p-3 space-y-2">
                {reportData.specialtyEntries.length === 0 ? (
                  <div className="text-[11px] text-slate-400 py-1.5 px-2 bg-slate-50 rounded-lg">
                    暂无智慧专业建设记录，可在下方补充（如：XX大学 XX学院专业建设+专业智能体搭建）
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {reportData.specialtyEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className="group p-2 rounded-lg bg-slate-50/80 hover:bg-slate-100 border border-slate-200/70 text-xs"
                      >
                        {editingSummaryId === entry.id ? (
                          <div className="flex flex-col gap-1.5">
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={editingSummarySchool}
                                onChange={(e) => setEditingSummarySchool(e.target.value)}
                                placeholder="高校名称"
                                className="w-32 px-2 py-1 bg-white border border-indigo-400 rounded text-xs focus:outline-none"
                              />
                              <input
                                type="text"
                                autoFocus
                                value={editingSummaryContent}
                                onChange={(e) => setEditingSummaryContent(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                                    handleSaveSummaryEdit('smart_specialty', entry.id);
                                  }
                                }}
                                placeholder="具体建设内容"
                                className="flex-1 px-2 py-1 bg-white border border-indigo-400 rounded text-xs focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleSaveSummaryEdit('smart_specialty', entry.id)
                                }
                                className="px-2 py-1 bg-indigo-600 text-white rounded text-xs"
                              >
                                保存
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0 leading-relaxed break-words">
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/60 font-semibold text-[11px] mr-1.5">
                                🏫 {entry.school}
                              </span>
                              <span className="text-slate-800 font-medium">
                                {entry.content}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSummaryId(entry.id);
                                  setEditingSummarySchool(entry.school);
                                  setEditingSummaryContent(entry.content);
                                }}
                                className="p-1 text-slate-400 hover:text-indigo-600 rounded"
                                title="修改"
                              >
                                <Edit3 size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteSummaryEntry('smart_specialty', entry.id)
                                }
                                className="p-1 text-slate-400 hover:text-red-500 rounded"
                                title="移除"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-1.5 pt-1 min-w-0">
                  <input
                    type="text"
                    placeholder="+ 输入如：XX大学 XX学院专业建设+专业智能体搭建"
                    value={specialtyInput}
                    onChange={(e) => setSpecialtyInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                        handleAddSummaryEntry('smart_specialty');
                      }
                    }}
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddSummaryEntry('smart_specialty')}
                    disabled={!specialtyInput.trim()}
                    className="px-2.5 py-1.5 bg-slate-100 hover:bg-emerald-600 hover:text-white text-slate-600 text-xs font-medium rounded-lg disabled:opacity-40 transition-colors flex items-center gap-1 shrink-0"
                  >
                    <Plus size={13} />
                    <span>添加</span>
                  </button>
                </div>
              </div>
            </div>

            {/* ==================== 3. 学科引擎具体建设内容 ==================== */}
            <div className="border border-slate-200/90 rounded-xl bg-white shadow-2xs overflow-hidden">
              <div className="px-3.5 py-2.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-md bg-purple-600 text-white flex items-center justify-center text-[11px] font-bold">
                    3
                  </span>
                  <span className="text-xs font-bold text-slate-800">
                    学科引擎具体建设内容
                  </span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 font-medium">
                  {reportData.engineEntries.length} 所高校
                </span>
              </div>

              <div className="p-3 space-y-2">
                {reportData.engineEntries.length === 0 ? (
                  <div className="text-[11px] text-slate-400 py-1.5 px-2 bg-slate-50 rounded-lg">
                    暂无学科引擎建设记录，可在下方补充（如：XX大学XX学科引擎建设+学科大模型申报）
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {reportData.engineEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className="group p-2 rounded-lg bg-slate-50/80 hover:bg-slate-100 border border-slate-200/70 text-xs"
                      >
                        {editingSummaryId === entry.id ? (
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={editingSummarySchool}
                              onChange={(e) => setEditingSummarySchool(e.target.value)}
                              placeholder="高校名称"
                              className="w-32 px-2 py-1 bg-white border border-purple-400 rounded text-xs focus:outline-none"
                            />
                            <input
                              type="text"
                              autoFocus
                              value={editingSummaryContent}
                              onChange={(e) => setEditingSummaryContent(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                                  handleSaveSummaryEdit('discipline_engine', entry.id);
                                }
                              }}
                              placeholder="学科引擎具体建设内容"
                              className="flex-1 px-2 py-1 bg-white border border-purple-400 rounded text-xs focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleSaveSummaryEdit('discipline_engine', entry.id)
                              }
                              className="px-2 py-1 bg-purple-600 text-white rounded text-xs"
                            >
                              保存
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0 leading-relaxed break-words">
                              <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200/60 font-semibold text-[11px] mr-1.5">
                                🏫 {entry.school}
                              </span>
                              <span className="text-slate-800 font-medium">
                                {entry.content}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSummaryId(entry.id);
                                  setEditingSummarySchool(entry.school);
                                  setEditingSummaryContent(entry.content);
                                }}
                                className="p-1 text-slate-400 hover:text-purple-600 rounded"
                                title="修改"
                              >
                                <Edit3 size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteSummaryEntry('discipline_engine', entry.id)
                                }
                                className="p-1 text-slate-400 hover:text-red-500 rounded"
                                title="移除"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-1.5 pt-1 min-w-0">
                  <input
                    type="text"
                    placeholder="+ 输入如：XX大学XX学科引擎建设+学科大模型申报"
                    value={engineInput}
                    onChange={(e) => setEngineInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                        handleAddSummaryEntry('discipline_engine');
                      }
                    }}
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-purple-500 focus:bg-white placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddSummaryEntry('discipline_engine')}
                    disabled={!engineInput.trim()}
                    className="px-2.5 py-1.5 bg-slate-100 hover:bg-purple-600 hover:text-white text-slate-600 text-xs font-medium rounded-lg disabled:opacity-40 transition-colors flex items-center gap-1 shrink-0"
                  >
                    <Plus size={13} />
                    <span>添加</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 右侧：实时月报排版预览与导出 */}
        <div
          className={`flex-1 min-h-0 min-w-0 flex flex-col bg-slate-50 overflow-hidden print:overflow-visible print:bg-white ${
            activeMobileTab === 'preview' ? 'flex' : 'hidden md:flex'
          }`}
        >
          {/* 预览控制栏 */}
          <div className="min-h-11 px-3 py-1.5 bg-white border-b border-slate-200 flex items-center justify-between flex-wrap gap-2 shrink-0 print:hidden">
            <div className="flex items-center gap-1.5 min-w-0">
              <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200/60">
                <button
                  type="button"
                  onClick={() => {
                    setFormatMode('compact_filled');
                    setHasManualEdits(false);
                    setIsDirectEditing(false);
                  }}
                  className={`px-2 py-0.5 text-xs font-medium rounded transition-colors ${
                    formatMode === 'compact_filled' && !isDirectEditing
                      ? 'bg-white text-indigo-600 shadow-2xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="隐藏无内容子项并自动顺延（1）（2）序号，统计各模块课程总门数（与填写案例一致）"
                >
                  实填精简版
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormatMode('full_template');
                    setHasManualEdits(false);
                    setIsDirectEditing(false);
                  }}
                  className={`px-2 py-0.5 text-xs font-medium rounded transition-colors ${
                    formatMode === 'full_template' && !isDirectEditing
                      ? 'bg-white text-indigo-600 shadow-2xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="完整保留模版全部 8 个标准子项标题"
                >
                  完整8项模版
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormatMode('markdown');
                    setHasManualEdits(false);
                    setIsDirectEditing(false);
                  }}
                  className={`px-2 py-0.5 text-xs font-medium rounded transition-colors ${
                    formatMode === 'markdown' && !isDirectEditing
                      ? 'bg-white text-indigo-600 shadow-2xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Markdown
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsDirectEditing(!isDirectEditing)}
                className={`flex items-center gap-1 text-xs px-2 py-1 rounded-lg border transition-colors ${
                  isDirectEditing
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-700 font-semibold'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Edit3 size={12} />
                <span>{isDirectEditing ? '编辑中' : '自由编辑'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleExportFile('txt')}
                className="p-1.5 min-w-6 min-h-6 flex items-center justify-center text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors"
                aria-label="导出为 TXT 纯文本文件"
                title="导出为 .txt 纯文本文件"
              >
                <Download size={13} />
              </button>

              <button
                type="button"
                onClick={() => printCurrentReport()}
                className="p-1.5 min-w-6 min-h-6 flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors"
                aria-label="打印或另存为 PDF"
                title="打印或另存为 PDF"
              >
                <Printer size={13} />
              </button>
            </div>
          </div>

          {/* 预览正文卡片 */}
          <div className="flex-1 min-h-0 flex flex-col p-3 bg-slate-50 print:p-0 print:bg-white print:overflow-visible">
            <div className="flex-1 min-h-0 bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden flex flex-col print:border-0 print:shadow-none print:overflow-visible">
              {isDirectEditing ? (
                <textarea
                  value={editedText}
                  onChange={(e) => {
                    setEditedText(e.target.value);
                    setHasManualEdits(true);
                  }}
                  className="flex-1 min-h-0 w-full p-4 font-mono text-xs leading-relaxed text-slate-800 focus:outline-none resize-none overflow-y-auto"
                  placeholder="可在此自由调整月报全文..."
                />
              ) : (
                <div className="flex-1 min-h-0 min-w-0 p-4 overflow-y-auto overflow-x-hidden select-text font-sans print:overflow-visible print:p-0">
                  <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-loose text-slate-800 tracking-normal">
                    {editedText}
                  </pre>
                </div>
              )}
            </div>

            {/* 底部状态与导出快捷栏 */}
            <div className="mt-2.5 shrink-0 flex items-center justify-between text-xs text-slate-500 px-1 gap-2 print:hidden">
              <span className="text-[11px] text-slate-500 truncate">
                共 {editedText.length} 字符 · 覆盖 {stats.schoolCount} 所高校 · 归并 {stats.totalCourseMentions} 门次课程
              </span>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleExportFile('md')}
                  className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-medium text-xs rounded-lg transition-colors hidden sm:inline-flex items-center gap-1"
                >
                  <Download size={12} />
                  <span>导出 .md</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 min-h-6 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg shadow-xs transition-all active:scale-95 shrink-0"
                >
                  {copyState === 'copied' ? (
                    <Check size={14} aria-hidden="true" />
                  ) : (
                    <Copy size={14} aria-hidden="true" />
                  )}
                  <span>{copyState === 'copied' ? '已复制！' : '复制月报文本'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 原始数据导出 & 投喂 AI 整理弹窗 */}
      {showRawExportModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between shrink-0 bg-slate-50/70">
              <div className="flex items-center gap-2 min-w-0">
                <Bot size={18} className="text-emerald-600 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-800 truncate">
                    原始任务数据导出 & AI 一键整理
                  </h3>
                  <p className="text-[11px] text-slate-500 truncate">
                    {currentMonthInfo.displayLabel} · 共提取 {rawMonthTasks.length} 条任务
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRawExportModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors"
                aria-label="关闭弹窗"
              >
                <X size={16} />
              </button>
            </div>

            {/* 筛选与导出选项 */}
            <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2 bg-white shrink-0 text-xs">
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={rawOnlyCompleted}
                    onChange={(e) => setRawOnlyCompleted(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>仅导出已完成任务</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={rawIncludeDesc}
                    onChange={(e) => setRawIncludeDesc(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>包含任务详情备注</span>
                </label>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleDownloadRaw('csv')}
                  className="flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium transition-colors"
                  title="导出 CSV 表格（Excel / WPS 可直接打开）"
                >
                  <FileSpreadsheet size={13} className="text-emerald-600" />
                  <span>导出 .csv</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadRaw('txt')}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium transition-colors"
                >
                  导出 .txt
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadRaw('json')}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium transition-colors"
                >
                  导出 .json
                </button>
              </div>
            </div>

            {/* AI 提示词 + 原始任务预览区 */}
            <div className="flex-1 min-h-0 p-4 overflow-hidden flex flex-col bg-slate-50/50">
              <div className="text-[11px] text-slate-500 mb-1.5 flex items-center justify-between">
                <span>以下内容已自动附带【月报模版 + 案例格式 + 本月全部任务】，复制后直接发给 DeepSeek / 豆包 / Kimi 即可：</span>
              </div>
              <textarea
                readOnly
                value={aiPromptPreviewText}
                className="flex-1 min-h-[260px] w-full p-3 bg-white border border-slate-200 rounded-xl font-mono text-[11px] leading-relaxed text-slate-700 focus:outline-none resize-none overflow-y-auto select-all"
              />
            </div>

            {/* 底部主操作 */}
            <div className="px-4 py-3 border-t border-slate-100 bg-white flex items-center justify-between shrink-0 gap-2">
              <span className="text-[11px] text-slate-400">
                共 {aiPromptPreviewText.length} 字符 · 含 {rawMonthTasks.length} 条任务
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowRawExportModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  关闭
                </button>
                <button
                  type="button"
                  onClick={handleCopyAIPrompt}
                  className={`flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg shadow-xs transition-all ${
                    rawPromptCopied
                      ? 'bg-emerald-600 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  {rawPromptCopied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{rawPromptCopied ? '已复制，快去粘贴给 AI 吧！' : '一键复制给 AI 整理'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 底部全局操作反馈 Toast */}
      {toastMsg && (
        <div className="fixed bottom-12 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 text-white text-xs font-medium px-4 py-2 rounded-full shadow-2xl flex items-center gap-2 backdrop-blur-sm print:hidden">
          <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
};
