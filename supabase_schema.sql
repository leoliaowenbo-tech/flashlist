-- =======================================================
-- 闪念清单 (FlashList) Supabase 多用户安全隔离初始化脚本
-- 支持：
-- 1. 邮箱密码安全登录（Row Level Security 严格按用户隔离）
-- 2. 多用户独立主键（不同用户的默认清单 inbox / 标签规则互不冲突）
-- 3. 实时推送 (Supabase Realtime) 零延迟同步到手机与电脑
-- =======================================================

-- 1. 创建任务表 (tasks)
CREATE TABLE IF NOT EXISTS public.tasks (
    id TEXT NOT NULL,
    user_id UUID NOT NULL DEFAULT auth.uid(),
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    completed BOOLEAN DEFAULT FALSE,
    priority TEXT DEFAULT 'p4',
    due_date TEXT,
    due_time TEXT,
    list_id TEXT DEFAULT 'inbox',
    tags JSONB DEFAULT '[]'::jsonb,
    subtasks JSONB DEFAULT '[]'::jsonb,
    pinned BOOLEAN DEFAULT FALSE,
    is_deleted BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    reminder TEXT,
    PRIMARY KEY (user_id, id)
);

ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid();

-- 2. 创建清单分类表 (task_lists)
CREATE TABLE IF NOT EXISTS public.task_lists (
    id TEXT NOT NULL,
    user_id UUID NOT NULL DEFAULT auth.uid(),
    name TEXT NOT NULL,
    color TEXT DEFAULT '#3B82F6',
    icon TEXT,
    folder_id TEXT,
    is_deleted BOOLEAN DEFAULT FALSE,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, id)
);

ALTER TABLE public.task_lists ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid();

-- 3. 创建自动打标规则表 (tag_rules)
CREATE TABLE IF NOT EXISTS public.tag_rules (
    tag TEXT NOT NULL,
    user_id UUID NOT NULL DEFAULT auth.uid(),
    keywords JSONB DEFAULT '[]'::jsonb,
    enabled BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, tag)
);

ALTER TABLE public.tag_rules ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid();

-- 3.5 平滑迁移旧表存量数据并升级为多用户复合主键
DO $$
DECLARE
    first_uid UUID;
BEGIN
    SELECT id INTO first_uid FROM auth.users ORDER BY created_at ASC LIMIT 1;
    IF first_uid IS NOT NULL THEN
        UPDATE public.tasks SET user_id = first_uid WHERE user_id IS NULL;
        UPDATE public.task_lists SET user_id = first_uid WHERE user_id IS NULL;
        UPDATE public.tag_rules SET user_id = first_uid WHERE user_id IS NULL;
    ELSE
        DELETE FROM public.tasks WHERE user_id IS NULL;
        DELETE FROM public.task_lists WHERE user_id IS NULL;
        DELETE FROM public.tag_rules WHERE user_id IS NULL;
    END IF;
END $$;

ALTER TABLE public.tasks ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE public.tasks ALTER COLUMN user_id SET DEFAULT auth.uid();
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_pkey;
ALTER TABLE public.tasks ADD PRIMARY KEY (user_id, id);

ALTER TABLE public.task_lists ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE public.task_lists ALTER COLUMN user_id SET DEFAULT auth.uid();
ALTER TABLE public.task_lists DROP CONSTRAINT IF EXISTS task_lists_pkey;
ALTER TABLE public.task_lists ADD PRIMARY KEY (user_id, id);

ALTER TABLE public.tag_rules ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE public.tag_rules ALTER COLUMN user_id SET DEFAULT auth.uid();
ALTER TABLE public.tag_rules DROP CONSTRAINT IF EXISTS tag_rules_pkey;
ALTER TABLE public.tag_rules ADD PRIMARY KEY (user_id, tag);

-- 4. 开启行级安全策略 (RLS)：严格限制为仅已登录用户可读写自己的数据
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tag_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anon All Tasks" ON public.tasks;
DROP POLICY IF EXISTS "Anon All Task Lists" ON public.task_lists;
DROP POLICY IF EXISTS "Anon All Tag Rules" ON public.tag_rules;
DROP POLICY IF EXISTS "User Isolated Tasks" ON public.tasks;
DROP POLICY IF EXISTS "User Isolated Task Lists" ON public.task_lists;
DROP POLICY IF EXISTS "User Isolated Tag Rules" ON public.tag_rules;

CREATE POLICY "User Isolated Tasks" ON public.tasks
    FOR ALL
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "User Isolated Task Lists" ON public.task_lists
    FOR ALL
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "User Isolated Tag Rules" ON public.tag_rules
    FOR ALL
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

-- 5. 开启 Supabase Realtime 实时推送（手机端一修改，电脑端零延迟响应）
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'tasks'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.tasks;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'task_lists'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.task_lists;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'tag_rules'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.tag_rules;
    END IF;
END $$;

-- 6. 创建索引加速排序与增量同步查询
CREATE INDEX IF NOT EXISTS idx_tasks_updated_at ON public.tasks (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON public.tasks (due_date ASC);
CREATE INDEX IF NOT EXISTS idx_tasks_is_deleted ON public.tasks (is_deleted);
CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON public.tasks (user_id);
