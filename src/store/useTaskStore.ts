import { useState, useEffect, useCallback, useRef } from 'react';
import { Task, TaskList, ViewCategory, Priority } from '../types';
import { SyncStatus } from '../types/sync';
import { isToday, parseISO, format } from 'date-fns';
import {
  matchTagsFromText,
  getTagRules,
  addTagRule,
  deleteTagRule,
  renameTagRule,
  saveTagRules,
  DEFAULT_TAG_RULES,
} from '../utils/tagRecognizer';
import { syncManager } from '../services/syncService';
import { getSupabaseConfig } from '../services/supabase';
import { playTaskCompleteSound, soundManager } from '../utils/sound';

const STORAGE_KEY_TASKS = 'ticktick_clone_tasks';
const STORAGE_KEY_LISTS = 'ticktick_clone_lists';
const STORAGE_KEY_CUSTOM_TAGS = 'ticktick_clone_custom_tags';

const VALID_PRIORITIES = new Set<Priority>(['p1', 'p2', 'p3', 'p4']);

const INITIAL_LISTS: TaskList[] = [
  { id: 'work', name: '工作项目', color: '#3B82F6' },
  { id: 'life', name: '生活日常', color: '#10B981' },
  { id: 'learning', name: '技能进阶', color: '#8B5CF6' },
];

function normalizeTask(t: Partial<Task>): Task {
  const now = new Date().toISOString();
  return {
    id: t.id || `task_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: typeof t.title === 'string' ? t.title : '',
    desc: typeof t.desc === 'string' ? t.desc : '',
    completed: Boolean(t.completed),
    priority: t.priority && VALID_PRIORITIES.has(t.priority) ? t.priority : 'p4',
    dueDate: typeof t.dueDate === 'string' && t.dueDate ? t.dueDate : undefined,
    dueTime: typeof t.dueTime === 'string' && t.dueTime ? t.dueTime : undefined,
    listId: typeof t.listId === 'string' && t.listId ? t.listId : 'inbox',
    tags: Array.isArray(t.tags) ? t.tags.filter((x): x is string => typeof x === 'string' && Boolean(x)) : [],
    subtasks: Array.isArray(t.subtasks) ? t.subtasks : [],
    createdAt: typeof t.createdAt === 'string' && t.createdAt ? t.createdAt : now,
    updatedAt: typeof t.updatedAt === 'string' && t.updatedAt ? t.updatedAt : now,
    completedAt: typeof t.completedAt === 'string' && t.completedAt ? t.completedAt : undefined,
    reminder: typeof t.reminder === 'string' && t.reminder ? t.reminder : undefined,
    pinned: Boolean(t.pinned),
  };
}

function mergeTasksSafely(prevTasks: Task[], syncedTasks: Task[], syncStartTimeMs: number): Task[] {
  const map = new Map<string, Task>();
  for (const t of syncedTasks) {
    map.set(t.id, normalizeTask(t));
  }
  // 保留同步请求飞行期间在本地新增或更新过的任务
  for (const local of prevTasks) {
    const localTime = new Date(local.updatedAt || 0).getTime();
    const existing = map.get(local.id);
    if (!existing) {
      if (localTime >= syncStartTimeMs) {
        map.set(local.id, local);
      }
    } else {
      const remoteTime = new Date(existing.updatedAt || 0).getTime();
      if (localTime > remoteTime) {
        map.set(local.id, local);
      }
    }
  }
  return Array.from(map.values());
}

function mergeListsSafely(prevLists: TaskList[], syncedLists: TaskList[], syncStartTimeMs: number): TaskList[] {
  const map = new Map<string, TaskList>();
  for (const l of syncedLists) {
    map.set(l.id, l);
  }
  for (const local of prevLists) {
    const localTime = new Date(local.updatedAt || 0).getTime();
    const existing = map.get(local.id);
    if (!existing) {
      if (localTime >= syncStartTimeMs) {
        map.set(local.id, local);
      }
    } else {
      const remoteTime = new Date(existing.updatedAt || 0).getTime();
      if (localTime > remoteTime) {
        map.set(local.id, local);
      }
    }
  }
  return Array.from(map.values());
}

export function useTaskStore() {
  const [tasks, setTasks] = useState<Task[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_TASKS);
    if (saved) {
      try {
        const raw: Partial<Task>[] = JSON.parse(saved);
        if (Array.isArray(raw)) {
          return raw.map(normalizeTask);
        }
      } catch {
        /* ignore */
      }
    }
    return [];
  });

  const [lists, setLists] = useState<TaskList[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_LISTS);
    if (saved) {
      try {
        const parsed: TaskList[] = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        /* ignore */
      }
    }
    return INITIAL_LISTS;
  });

  const [currentView, setCurrentView] = useState<ViewCategory>('today');
  const [currentListId, setCurrentListId] = useState<string | null>(null);
  const [currentTag, setCurrentTag] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [tagRulesVersion, setTagRulesVersion] = useState(0);

  // 同步状态管理
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => syncManager.getStatus());
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => syncManager.getPendingCount());
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => {
    return getSupabaseConfig().lastSyncedAt || null;
  });

  const [customTags, setCustomTags] = useState<string[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_CUSTOM_TAGS);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        /* ignore */
      }
    }
    return [];
  });

  // 持久化存储到本地 localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_TASKS, JSON.stringify(tasks));
    } catch {
      /* ignore */
    }
  }, [tasks]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_LISTS, JSON.stringify(lists));
    } catch {
      /* ignore */
    }
  }, [lists]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM_TAGS, JSON.stringify(customTags));
    } catch {
      /* ignore */
    }
  }, [customTags]);

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const listsRef = useRef(lists);
  listsRef.current = lists;

  const executeFullSync = useCallback(async () => {
    const cfg = getSupabaseConfig();
    if (!cfg.enabled || !cfg.supabaseUrl || !cfg.supabaseAnonKey) {
      setSyncStatus('disconnected');
      return;
    }
    const syncStartMs = Date.now();
    await syncManager.initRealtimeSubscription();
    const res = await syncManager.performFullSync(tasksRef.current, listsRef.current);
    if (res.success) {
      if (res.accountSwitched) {
        setTasks(res.mergedTasks.map(normalizeTask));
        setLists(res.mergedLists.length > 0 ? res.mergedLists : INITIAL_LISTS);
        setSelectedTaskId(null);
      } else {
        setTasks((prev) => mergeTasksSafely(prev, res.mergedTasks, syncStartMs));
        setLists((prev) => mergeListsSafely(prev, res.mergedLists, syncStartMs));
      }
      if (res.syncedAt) {
        setLastSyncedAt(res.syncedAt);
      }
      setTagRulesVersion((v) => v + 1);
    }
  }, []);

  // 初始化 Supabase 实时监听与双向同步
  useEffect(() => {
    syncManager.setCallbacks({
      onRemoteTaskUpsert: (remoteTask: Task) => {
        const normalized = normalizeTask(remoteTask);
        setTasks((prev) => {
          const existingIdx = prev.findIndex((t) => t.id === normalized.id);
          if (existingIdx >= 0) {
            const existing = prev[existingIdx];
            const localTime = new Date(existing.updatedAt || 0).getTime();
            const remoteTime = new Date(normalized.updatedAt || 0).getTime();
            if (remoteTime >= localTime) {
              const updated = [...prev];
              updated[existingIdx] = normalized;
              return updated;
            }
            return prev;
          }
          return [normalized, ...prev];
        });
      },
      onRemoteTaskDelete: (taskId: string) => {
        setTasks((prev) => prev.filter((t) => t.id !== taskId));
        setSelectedTaskId((prevSelected) => (prevSelected === taskId ? null : prevSelected));
      },
      onRemoteListUpsert: (remoteList: TaskList) => {
        setLists((prev) => {
          const existingIdx = prev.findIndex((l) => l.id === remoteList.id);
          if (existingIdx >= 0) {
            const updated = [...prev];
            updated[existingIdx] = remoteList;
            return updated;
          }
          return [...prev, remoteList];
        });
      },
      onRemoteListDelete: (listId: string) => {
        setLists((prev) => prev.filter((l) => l.id !== listId));
        setTasks((prev) =>
          prev.map((t) => (t.listId === listId ? { ...t, listId: 'inbox' } : t))
        );
      },
      onRemoteTagRules: () => {
        setTagRulesVersion((v) => v + 1);
      },
      onStatusChange: (status: SyncStatus, errorMsg?: string, pendingCount?: number) => {
        setSyncStatus(status);
        setSyncError(errorMsg || null);
        if (typeof pendingCount === 'number') {
          setPendingSyncCount(pendingCount);
        }
      },
    });

    executeFullSync();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        executeFullSync();
      }
    };
    const handleOnline = () => {
      executeFullSync();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
    };
  }, [executeFullSync]);

  // 手动触发全量同步
  const triggerSync = useCallback(async () => {
    await executeFullSync();
  }, [executeFullSync]);

  // 退出账号时彻底清空本地状态与缓存，防止同一设备切换账号串数据
  const handleSignOutReset = useCallback(() => {
    syncManager.disconnectAndReset(true);
    setTasks([]);
    setLists(INITIAL_LISTS);
    setCustomTags([]);
    setSelectedTaskId(null);
    setCurrentListId(null);
    setCurrentTag(null);
    setCurrentView('today');
    setLastSyncedAt(null);
    setSyncError(null);
    setPendingSyncCount(0);
    saveTagRules(DEFAULT_TAG_RULES);
    setTagRulesVersion((v) => v + 1);
    try {
      localStorage.removeItem(STORAGE_KEY_TASKS);
      localStorage.removeItem(STORAGE_KEY_LISTS);
      localStorage.removeItem(STORAGE_KEY_CUSTOM_TAGS);
    } catch {
      /* ignore */
    }
  }, []);

  // 获取所有标签（依赖 tagRulesVersion 确保云端拉取/修改规则后实时刷新）
  void tagRulesVersion;
  const allTags = Array.from(
    new Set([
      ...customTags,
      ...getTagRules().map((r) => r.tag),
      ...tasks.flatMap((t) => (Array.isArray(t.tags) ? t.tags : [])).filter(Boolean),
    ])
  ).sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));

  const addTag = (tagName: string, keywords?: string[]) => {
    const clean = tagName.trim().replace(/^#/, '');
    if (!clean) return;
    setCustomTags((prev) => (prev.includes(clean) ? prev : [...prev, clean]));

    if (keywords && keywords.length > 0) {
      const updated = addTagRule(clean, keywords);
      setTagRulesVersion((v) => v + 1);
      syncManager.pushTagRules(updated);
    }
  };

  const deleteTag = (tagName: string) => {
    setCustomTags((prev) => prev.filter((t) => t !== tagName));
    const updatedRules = deleteTagRule(tagName);
    setTagRulesVersion((v) => v + 1);
    syncManager.pushTagRules(updatedRules);

    const now = new Date().toISOString();
    const changedTasks: Task[] = [];
    const nextTasks = tasksRef.current.map((t) => {
      if (!t.tags.includes(tagName)) return t;
      const updated: Task = {
        ...t,
        tags: t.tags.filter((tag) => tag !== tagName),
        updatedAt: now,
      };
      changedTasks.push(updated);
      return updated;
    });
    setTasks(nextTasks);
    changedTasks.forEach((t) => syncManager.pushTask(t));

    if (currentView === 'tag' && currentTag === tagName) {
      setCurrentView('today');
      setCurrentTag(null);
    }
  };

  const renameTag = (oldName: string, newName: string) => {
    const cleanNew = newName.trim().replace(/^#/, '');
    if (!cleanNew || cleanNew === oldName) return;

    setCustomTags((prev) => prev.map((t) => (t === oldName ? cleanNew : t)));
    const updatedRules = renameTagRule(oldName, cleanNew);
    setTagRulesVersion((v) => v + 1);
    syncManager.pushTagRules(updatedRules);

    const now = new Date().toISOString();
    const changedTasks: Task[] = [];
    const nextTasks = tasksRef.current.map((t) => {
      if (!t.tags.includes(oldName)) return t;
      const updated: Task = {
        ...t,
        tags: Array.from(new Set(t.tags.map((tag) => (tag === oldName ? cleanNew : tag)))),
        updatedAt: now,
      };
      changedTasks.push(updated);
      return updated;
    });
    setTasks(nextTasks);
    changedTasks.forEach((t) => syncManager.pushTask(t));

    if (currentView === 'tag' && currentTag === oldName) {
      setCurrentTag(cleanNew);
    }
  };

  const addTask = (taskData: Partial<Task> & { title: string }) => {
    const autoMatched = matchTagsFromText(taskData.title).map((m) => m.tag);
    const initialTags =
      taskData.tags || (currentView === 'tag' && currentTag ? [currentTag] : []);
    const combinedTags = Array.from(new Set([...initialTags, ...autoMatched]));

    const targetListId =
      taskData.listId ||
      (currentView === 'list' && currentListId ? currentListId : 'inbox');

    const resolvedDueDate =
      'dueDate' in taskData
        ? taskData.dueDate || undefined
        : format(new Date(), 'yyyy-MM-dd');

    const now = new Date().toISOString();
    const newTask: Task = {
      id: `task_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: taskData.title,
      desc: taskData.desc || '',
      completed: false,
      priority: taskData.priority || 'p4',
      dueDate: resolvedDueDate,
      dueTime: taskData.dueTime,
      listId: targetListId,
      tags: combinedTags,
      subtasks: taskData.subtasks || [],
      pinned: taskData.pinned || false,
      createdAt: now,
      updatedAt: now,
    };

    setTasks((prev) => [newTask, ...prev]);
    if (typeof window !== 'undefined' && window.innerWidth >= 768) {
      setSelectedTaskId(newTask.id);
    }

    syncManager.pushTask(newTask);
    return newTask;
  };

  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => soundManager.isEnabled());

  const toggleSound = () => {
    const next = soundManager.toggle();
    setSoundEnabledState(next);
    return next;
  };

  const updateTask = (id: string, updates: Partial<Task>) => {
    const target = tasksRef.current.find((t) => t.id === id);
    if (!target) return;

    const justCompleted = updates.completed === true && !target.completed;
    let updatedTags = updates.tags !== undefined ? updates.tags : target.tags;
    if (updates.title && updates.title !== target.title) {
      const newAutoMatched = matchTagsFromText(updates.title).map((m) => m.tag);
      updatedTags = Array.from(new Set([...(updatedTags || []), ...newAutoMatched]));
    }

    const now = new Date().toISOString();
    const updatedTaskObj: Task = {
      ...target,
      ...updates,
      tags: updatedTags,
      updatedAt: now,
    };
    if (updates.completed !== undefined) {
      updatedTaskObj.completedAt = updates.completed ? now : undefined;
    }

    setTasks((prev) => prev.map((t) => (t.id === id ? updatedTaskObj : t)));

    if (justCompleted) {
      playTaskCompleteSound();
    }
    syncManager.pushTask(updatedTaskObj);
  };

  const autoTagAllTasks = () => {
    const now = new Date().toISOString();
    const changedTasks: Task[] = [];
    const nextTasks = tasksRef.current.map((task) => {
      const matched = matchTagsFromText(task.title).map((m) => m.tag);
      if (matched.length > 0) {
        const merged = Array.from(new Set([...(task.tags || []), ...matched]));
        if (merged.length !== (task.tags || []).length) {
          const updated: Task = {
            ...task,
            tags: merged,
            updatedAt: now,
          };
          changedTasks.push(updated);
          return updated;
        }
      }
      return task;
    });
    setTasks(nextTasks);
    setTagRulesVersion((v) => v + 1);
    changedTasks.forEach((t) => syncManager.pushTask(t));
    syncManager.pushTagRules(getTagRules());
  };

  const toggleTaskCompletion = (id: string) => {
    const target = tasksRef.current.find((t) => t.id === id);
    if (!target) return;

    const nextCompleted = !target.completed;
    const now = new Date().toISOString();
    const updatedTaskObj: Task = {
      ...target,
      completed: nextCompleted,
      completedAt: nextCompleted ? now : undefined,
      updatedAt: now,
    };

    setTasks((prev) => prev.map((t) => (t.id === id ? updatedTaskObj : t)));

    if (nextCompleted) {
      playTaskCompleteSound();
    }
    syncManager.pushTask(updatedTaskObj);
  };

  const toggleTaskPin = (id: string) => {
    const target = tasksRef.current.find((t) => t.id === id);
    if (!target) return;

    const updatedTaskObj: Task = {
      ...target,
      pinned: !target.pinned,
      updatedAt: new Date().toISOString(),
    };

    setTasks((prev) => prev.map((t) => (t.id === id ? updatedTaskObj : t)));
    syncManager.pushTask(updatedTaskObj);
  };

  const deleteTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    if (selectedTaskId === id) {
      setSelectedTaskId(null);
    }
    syncManager.deleteTask(id);
  };

  const addList = (name: string, color: string = '#3B82F6') => {
    const newList: TaskList = {
      id: `list_${Date.now()}`,
      name,
      color,
      updatedAt: new Date().toISOString(),
    };
    setLists((prev) => [...prev, newList]);
    syncManager.pushList(newList);
    return newList;
  };

  const updateList = (listId: string, updates: Partial<TaskList>) => {
    const target = listsRef.current.find((l) => l.id === listId);
    if (!target) return;

    const updatedListObj: TaskList = {
      ...target,
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    setLists((prev) => prev.map((l) => (l.id === listId ? updatedListObj : l)));
    syncManager.pushList(updatedListObj);
  };

  const deleteList = (listId: string) => {
    const now = new Date().toISOString();
    const movedTasks: Task[] = [];
    const nextTasks = tasksRef.current.map((t) => {
      if (t.listId !== listId) return t;
      const moved: Task = { ...t, listId: 'inbox', updatedAt: now };
      movedTasks.push(moved);
      return moved;
    });

    setLists((prev) => prev.filter((l) => l.id !== listId));
    setTasks(nextTasks);

    if (currentListId === listId) {
      setCurrentView('inbox');
      setCurrentListId(null);
    }

    movedTasks.forEach((t) => syncManager.pushTask(t));
    syncManager.deleteList(listId);
  };

  const filteredTasks = tasks.filter((t) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const match =
        t.title.toLowerCase().includes(q) ||
        (t.desc && t.desc.toLowerCase().includes(q)) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q));
      if (!match) return false;
    }

    if (currentView === 'inbox') {
      return t.listId === 'inbox';
    }
    if (currentView === 'today') {
      if (!t.dueDate) return false;
      try {
        const d = parseISO(t.dueDate);
        return isToday(d);
      } catch {
        return false;
      }
    }
    if (currentView === 'upcoming') {
      return Boolean(t.dueDate);
    }
    if (currentView === 'list' && currentListId) {
      return t.listId === currentListId;
    }
    if (currentView === 'tag' && currentTag) {
      return t.tags.includes(currentTag);
    }
    return true;
  });

  const selectedTask = tasks.find((t) => t.id === selectedTaskId) || null;

  return {
    tasks,
    lists,
    currentView,
    currentListId,
    currentTag,
    selectedTaskId,
    selectedTask,
    searchQuery,
    allTags,
    filteredTasks,
    syncStatus,
    syncError,
    pendingSyncCount,
    lastSyncedAt,
    soundEnabled,
    toggleSound,
    playTaskCompleteSound,
    setCurrentView,
    setCurrentListId,
    setCurrentTag,
    setSelectedTaskId,
    setSearchQuery,
    addTask,
    updateTask,
    autoTagAllTasks,
    toggleTaskCompletion,
    toggleTaskPin,
    deleteTask,
    addList,
    updateList,
    deleteList,
    addTag,
    deleteTag,
    renameTag,
    triggerSync,
    handleSignOutReset,
  };
}
