import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import { SyncConfig } from '../types/sync';

const STORAGE_KEY_CONFIG = 'flashlist_supabase_config';

// 内置默认云端同步服务配置（用户无需手动配置数据库，直接注册/登录账号即可多端同步）
const DEFAULT_SUPABASE_URL = 'https://wbzwfnzmwcbpwxiazxvb.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_WSe6OSLc8jTTU6wFKTe5QQ_BWlkgU7C';

let clientInstance: SupabaseClient | null = null;
let currentConfig: SyncConfig | null = null;

export function getSupabaseConfig(): SyncConfig {
  if (currentConfig) return currentConfig;

  // 1. 尝试从 localStorage 读取（支持用户自定义覆盖或保留登录邮箱、同步时间）
  try {
    const saved = localStorage.getItem(STORAGE_KEY_CONFIG);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.supabaseUrl && parsed.supabaseAnonKey) {
        currentConfig = parsed;
        return parsed;
      }
    }
  } catch (e) {
    // ignore
  }

  // 2. 尝试从 URL 参数读取 (?sync_url=...&sync_key=...) 方便自定义私有服务器一键导入
  try {
    if (typeof window !== 'undefined' && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      const urlParam = params.get('sync_url');
      const keyParam = params.get('sync_key');
      if (urlParam && keyParam) {
        const autoConfig: SyncConfig = {
          supabaseUrl: urlParam.trim(),
          supabaseAnonKey: keyParam.trim(),
          enabled: true,
          lastSyncedAt: null,
        };
        localStorage.setItem(STORAGE_KEY_CONFIG, JSON.stringify(autoConfig));
        // 清理 URL 参数，保持地址栏干净
        const cleanUrl = window.location.origin + window.location.pathname + window.location.hash;
        window.history.replaceState({}, document.title, cleanUrl);
        currentConfig = autoConfig;
        return autoConfig;
      }
    }
  } catch (e) {
    // ignore
  }

  // 3. 读取环境变量，若未设置则使用内置默认公用配置
  const envUrl = (import.meta as any).env?.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const envKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;

  currentConfig = {
    supabaseUrl: envUrl,
    supabaseAnonKey: envKey,
    enabled: Boolean(envUrl && envKey),
    lastSyncedAt: null,
  };

  return currentConfig;
}

export function saveSupabaseConfig(config: SyncConfig): void {
  const prev = currentConfig;
  const connectionChanged =
    !prev ||
    prev.supabaseUrl !== config.supabaseUrl ||
    prev.supabaseAnonKey !== config.supabaseAnonKey ||
    prev.enabled !== config.enabled;

  currentConfig = { ...config };
  localStorage.setItem(STORAGE_KEY_CONFIG, JSON.stringify(currentConfig));

  // 仅当服务器连接信息变化时才重建 client 实例，避免每次同步/更新元数据泄漏 Realtime WebSocket 和 GoTrue 实例
  if (connectionChanged && clientInstance) {
    try {
      clientInstance.removeAllChannels();
    } catch {
      /* ignore */
    }
    clientInstance = null;
  }
}

export function updateSyncMetadata(updates: {
  lastSyncedAt?: string | null;
  userEmail?: string | null;
}): void {
  const cfg = getSupabaseConfig();
  const next: SyncConfig = {
    ...cfg,
    ...(updates.lastSyncedAt !== undefined ? { lastSyncedAt: updates.lastSyncedAt } : {}),
    ...(updates.userEmail !== undefined ? { userEmail: updates.userEmail } : {}),
  };
  currentConfig = next;
  localStorage.setItem(STORAGE_KEY_CONFIG, JSON.stringify(next));
}

export function getSupabaseClient(): SupabaseClient | null {
  if (clientInstance) return clientInstance;

  const config = getSupabaseConfig();
  if (!config.supabaseUrl || !config.supabaseAnonKey || !config.enabled) {
    return null;
  }

  try {
    clientInstance = createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        storageKey: 'flashlist_auth_token',
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
    return clientInstance;
  } catch (err) {
    console.error('初始化 Supabase 客户端失败:', err);
    return null;
  }
}

export async function getCurrentUser(): Promise<User | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data } = await client.auth.getSession();
    return data?.session?.user ?? null;
  } catch {
    return null;
  }
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<{ success: boolean; user?: User | null; hasSession?: boolean; message: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, message: '请先配置并保存 Supabase URL 和 Anon Key' };
  }
  try {
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      return { success: false, message: `登录失败: ${error.message}` };
    }
    updateSyncMetadata({ userEmail: data.user?.email || email.trim() });
    return {
      success: true,
      user: data.user,
      hasSession: Boolean(data.session),
      message: `已成功登录账号：${data.user?.email}`,
    };
  } catch (e: any) {
    return { success: false, message: `登录异常: ${e.message || String(e)}` };
  }
}

export async function signUpWithEmail(
  email: string,
  password: string
): Promise<{ success: boolean; user?: User | null; hasSession?: boolean; message: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, message: '请先配置并保存 Supabase URL 和 Anon Key' };
  }
  try {
    const { data, error } = await client.auth.signUp({
      email: email.trim(),
      password,
    });
    if (error) {
      return { success: false, message: `注册失败: ${error.message}` };
    }
    // Supabase 在开启邮箱验证且邮箱已注册时，会返回空 identities 且无 session
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return {
        success: false,
        hasSession: false,
        message: '该邮箱已注册，请直接切换到「登录」模式输入密码登录。',
      };
    }
    if (data.session) {
      updateSyncMetadata({ userEmail: data.user?.email || email.trim() });
      return {
        success: true,
        user: data.user,
        hasSession: true,
        message: '注册并登录成功！你的专属加密同步账号已激活。',
      };
    }
    return {
      success: true,
      user: data.user,
      hasSession: false,
      message: '注册成功！请前往邮箱查收验证邮件并点击确认链接，确认后返回此处登录即可。',
    };
  } catch (e: any) {
    return { success: false, message: `注册异常: ${e.message || String(e)}` };
  }
}

export async function signOutAccount(): Promise<void> {
  const client = getSupabaseClient();
  if (client) {
    try {
      client.removeAllChannels();
      await client.auth.signOut();
    } catch {
      // ignore
    }
  }
  updateSyncMetadata({ userEmail: null, lastSyncedAt: null });
}

export async function testSupabaseConnection(
  url: string,
  anonKey: string
): Promise<{ success: boolean; message: string }> {
  try {
    // 禁用持久化和自动刷新，避免测试其他服务器时干扰当前已登录用户的 flashlist_auth_token
    const testClient = createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const { error } = await testClient.from('tasks').select('id').limit(1);

    if (error) {
      if (
        error.code === '42P01' ||
        error.code === 'PGRST205' ||
        error.message?.includes('does not exist') ||
        error.message?.includes('schema cache')
      ) {
        return {
          success: false,
          message:
            '连接到 Supabase 成功，但未找到 tasks 数据表！请切换到上方「初始化 SQL」复制并在 Supabase SQL Editor 中运行。',
        };
      }
      return {
        success: false,
        message: `连接失败: ${error.message} (${error.code || ''})`,
      };
    }

    return {
      success: true,
      message: '测试连接成功！数据表正常且就绪。',
    };
  } catch (e: any) {
    return {
      success: false,
      message: `网络或参数错误: ${e.message || String(e)}`,
    };
  }
}
