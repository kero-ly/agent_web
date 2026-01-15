// Sidebar.tsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {API_BASE, JWT_TOKEN} from "../Constants";
import './Sidebar.css';

type ConversationSummary = {
  conversation_id: string;
  title: string;
};

const ChatIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3.5" y="4.5" width="17" height="13" rx="3" fill="none" stroke="currentColor" strokeWidth="1.5"/>
    <path d="M8 10h8M8 13h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
  </svg>
);

/** 侧栏全局折叠切换图标（左右尖头） */
const ChevronIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M14.5 6.5L9.5 12l5 5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

/** 分区折叠小箭头（默认“>”，展开时旋转为“v”） */
const FoldChevron: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
  const match = document.cookie.match(new RegExp('(?:^|; )' + escaped + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

const LOCAL_KEY = 'sbCollapsed';
const FOLD_EXPLORE_KEY = 'sbFoldExplore';
const FOLD_KB_KEY = 'sbFoldKB';
const FOLD_KNOWLEDGE_KEY = 'sbFoldKnowledge';
const FOLD_RECENT_KEY = 'sbFoldRecent';

const Sidebar: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  // 当前路由与会话，用于“选中态”样式
  const pathname = location.pathname;
  const activeConversationId = useMemo(() => {
    const sp = new URLSearchParams(location.search);
    return sp.get('conversation_id') ?? '';
  }, [location.search]);

  const isPathActive = useCallback((path: string) => {
    // 允许前缀匹配，/graph/xxx 也算在 /graph 下
    return pathname === path || pathname.startsWith(path + '/');
  }, [pathname]);

  // —— 全局侧栏折叠 —— //
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try { return localStorage.getItem(LOCAL_KEY) === '1'; } catch { return false; }
  });

  // —— 分区折叠（默认展开），持久化 —— //
  const [openExplore, setOpenExplore] = useState<boolean>(() => {
    try { return localStorage.getItem(FOLD_EXPLORE_KEY) !== '0'; } catch { return true; }
  });
  const [openKB, setOpenKB] = useState<boolean>(() => {
    try { return localStorage.getItem(FOLD_KB_KEY) !== '0'; } catch { return true; }
  });
  const [openKnowledge, setOpenKnowledge] = useState<boolean>(() => {
    try { return localStorage.getItem(FOLD_KNOWLEDGE_KEY) !== '0'; } catch { return true; }
  });
  const [openRecent, setOpenRecent] = useState<boolean>(() => {
    try { return localStorage.getItem(FOLD_RECENT_KEY) !== '0'; } catch { return true; }
  });

  const setAndStore = (key: string, val: boolean, setter: (v:boolean) => void) => {
    setter(val);
    try { localStorage.setItem(key, val ? '1' : '0'); } catch {}
  };

  const [newChatCount, setNewChatCount] = useState(0);
  const [recentSessions, setRecentSessions] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const listUrl = `${API_BASE}/api/conversations/list`;
  const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
  // if (!token) {
  //   throw new Error('未找到 jwt_token，无法请求会话列表');
  // }

  const goToManage = () => navigate('/manage');
  const goToOntology = () => navigate('/ontology');
  const goToAgent = () => navigate('/agent');
  const goToUpload = () => navigate('/upload');
  const goToUploadData = () => navigate('/upload-data');
  const goToMCP = () => navigate('/mcp');
  const goToChat = () => navigate('/chat');
  const goToHistory = () => navigate('/history');

  const goToEXtract = () => navigate('/extract');
  const goToInstance = () => navigate('/instance');
  const goToAction = () => navigate('/action');
  const goToChatAgent = () => navigate('/agent-chat');
  const goToUpdate = () => navigate('/update');

  const loadConversations = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const res = await fetch(listUrl, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const json = await res.json();

      if (!res.ok || json?.code !== 200) {
        throw new Error(json?.message || '接口返回异常');
      }

      const conversations: ConversationSummary[] =
        (json?.data?.conversations ?? [])
          .slice()
          .sort((a: any, b: any) => {
            const ta = a?.created_at ? Date.parse(a.created_at) : 0;
            const tb = b?.created_at ? Date.parse(b.created_at) : 0;
            return tb - ta;
          })
          .slice(0, 3)
          .map((c: any) => ({
            conversation_id: String(c?.conversation_id ?? ''),
            title: String(c?.title ?? '未命名会话'),
          }));

      setRecentSessions(conversations);
    } catch (e: any) {
      setError(e?.message || '获取会话失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const addNewConversation = () => {
    setNewChatCount((c) => {
      const next = c + 1;
      setRecentSessions((prev) => [
        { conversation_id: `local-${next}`, title: `新对话${next}` },
        ...prev,
      ]);
      return next;
    });
    navigate('/dialogue');
    window.location.reload();
  };

  const goToDialogue = (item: ConversationSummary) => {
    const q = new URLSearchParams({
      conversation_id: item.conversation_id,
      title: item.title,
    });
    navigate(`/dialogue?${q.toString()}`);
  };

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try { localStorage.setItem(LOCAL_KEY, next ? '1' : '0'); } catch {}
      return next;
    });
  };

  return (
    <aside className={`sb-sidebar sidebar ${collapsed ? 'is-collapsed' : ''}`}>
      {/* 全局 折叠/展开把手（始终可见） */}
      <button
        type="button"
        className="sb-collapse-toggle"
        aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'}
        title={collapsed ? '展开侧边栏' : '收起侧边栏'}
        onClick={toggleCollapsed}
      >
        <ChevronIcon className="sb-collapse-icon" />
      </button>

      {/* 折叠时隐藏实际内容，仅保留把手 */}
      <div className="sb-content" aria-hidden={collapsed}>
        <div className="sb-section">
          <button
            type="button"
            className={`sb-pill-btn ${isPathActive('/chat') ? 'is-active' : ''}`}
            onClick={goToChat}
          >
            DataAgent
          </button>
        </div>

        {/* 新对话：默认无背景，悬浮有动效；若你需要“选中态”，可按需加 is-active */}
        <button
          className="sb-primary-btn sb-new-chat"
          onClick={addNewConversation}
        >
          <span className="sb-plus">＋</span> 新对话
        </button>

        {/* —— 探索 —— */}
        <div className="sb-section">
          <div className="sb-section-title">
            <button
              type="button"
              className="sb-title-toggle"
              aria-label={openExplore ? '收起探索' : '展开探索'}
              aria-expanded={openExplore}
              aria-controls="section-explore"
              onClick={() => setAndStore(FOLD_EXPLORE_KEY, !openExplore, setOpenExplore)}
              title={openExplore ? '收起' : '展开'}
            >
              <FoldChevron className={`sb-fold-icon ${openExplore ? 'is-open' : ''}`} />
              <span className="sb-section-label">探索</span>
            </button>
            <div className="sb-section-right" />
          </div>

          <div
            id="section-explore"
            className={`sb-section-body ${openExplore ? 'is-open' : 'is-closed'}`}
            hidden={!openExplore}
          >
            {/*<button*/}
            {/*  type="button"*/}
            {/*  className={`sb-pill-btn ${isPathActive('/agent') ? 'is-active' : ''}`}*/}
            {/*  onClick={goToAgent}*/}
            {/*>*/}
            {/*  案例库*/}
            {/*</button>*/}
            <button
              type="button"
              className={`sb-pill-btn ${isPathActive('/mcp') ? 'is-active' : ''}`}
              onClick={goToMCP}
            >
              工具库
            </button>
          </div>
        </div>

        {/* —— 记忆库 —— */}
        <div className="sb-section">
          <div className="sb-section-title">
            <button
              type="button"
              className="sb-title-toggle"
              aria-label={openKB ? '收起记忆库' : '展开记忆库'}
              aria-expanded={openKB}
              aria-controls="section-kb"
              onClick={() => setAndStore(FOLD_KB_KEY, !openKB, setOpenKB)}
              title={openKB ? '收起' : '展开'}
            >
              <FoldChevron className={`sb-fold-icon ${openKB ? 'is-open' : ''}`} />
              <span className="sb-section-label">数据建模</span>
            </button>
            <div className="sb-section-right" />
          </div>

          <div
            id="section-kb"
            className={`sb-section-body ${openKB ? 'is-open' : 'is-closed'}`}
            hidden={!openKB}
          >
            <button
              type="button"
              className={`sb-pill-btn ${isPathActive('/upload') ? 'is-active' : ''}`}
              onClick={goToUpload}
            >
              数据导入
            </button>
            <button
              type="button"
              className={`sb-pill-btn ${isPathActive('/extract') ? 'is-active' : ''}`}
              onClick={goToEXtract}
            >
              本体提取
            </button>
            <button
              type="button"
              className={`sb-pill-btn ${isPathActive('/instance') ? 'is-active' : ''}`}
              onClick={goToInstance}
            >
              本体实例化
            </button>
            {/*<button*/}
            {/*  type="button"*/}
            {/*  className={`sb-pill-btn ${isPathActive('/action') ? 'is-active' : ''}`}*/}
            {/*  onClick={goToAction}*/}
            {/*>*/}
            {/*  本体Action*/}
            {/*</button>*/}
            {/*<button*/}
            {/*  type="button"*/}
            {/*  className={`sb-pill-btn ${isPathActive('/agent-chat') ? 'is-active' : ''}`}*/}
            {/*  onClick={goToChatAgent}*/}
            {/*>*/}
            {/*  Agent对话*/}
            {/*</button>*/}
            {/*<button*/}
            {/*  type="button"*/}
            {/*  className={`sb-pill-btn ${isPathActive('/update') ? 'is-active' : ''}`}*/}
            {/*  onClick={goToUpdate}*/}
            {/*>*/}
            {/*  本体更新*/}
            {/*</button>*/}
            {/*<button*/}
            {/*  type="button"*/}
            {/*  className={`sb-pill-btn ${isPathActive('/ontology') ? 'is-active' : ''}`}*/}
            {/*  onClick={goToOntology}*/}
            {/*>*/}
            {/*  本体建模*/}
            {/*</button>*/}
            {/*<button*/}
            {/*  type="button"*/}
            {/*  className={`sb-pill-btn ${isPathActive('/manage') ? 'is-active' : ''}`}*/}
            {/*  onClick={goToManage}*/}
            {/*>*/}
            {/*  记忆库管理*/}
            {/*</button>*/}
          </div>
        </div>

        {/* —— 知识工程 —— */}
        <div className="sb-section">
          <div className="sb-section-title">
            <button
              type="button"
              className="sb-title-toggle"
              aria-label={openKnowledge ? '收起知识工程' : '展开知识工程'}
              aria-expanded={openKnowledge}
              aria-controls="section-knowledge"
              onClick={() => setAndStore(FOLD_KNOWLEDGE_KEY, !openKnowledge, setOpenKnowledge)}
              title={openKnowledge ? '收起' : '展开'}
            >
              <FoldChevron className={`sb-fold-icon ${openKnowledge ? 'is-open' : ''}`} />
              <span className="sb-section-label">知识工程</span>
            </button>
            <div className="sb-section-right" />
          </div>

          <div
            id="section-knowledge"
            className={`sb-section-body ${openKnowledge ? 'is-open' : 'is-closed'}`}
            hidden={!openKnowledge}
          >
            <button
              type="button"
              className={`sb-pill-btn ${isPathActive('/upload-data') ? 'is-active' : ''}`}
              onClick={goToUploadData}
            >
              数据导入
            </button>
            <button
              type="button"
              className={`sb-pill-btn ${isPathActive('/manage') ? 'is-active' : ''}`}
              onClick={goToManage}
            >
              知识提取
            </button>
          </div>
        </div>

        {/* —— 最近会话（改为“点击会话” + 固定展示最近三条） —— */}
        <div className="sb-section">
          <div className="sb-section-title">
            <button
              type="button"
              className="sb-title-toggle"
              aria-label="跳转到会话历史"
              title="查看全部会话历史"
              onClick={goToHistory}
            >
              {/*<FoldChevron className="sb-fold-icon" />*/}
              <span className="sb-section-label">会话历史</span>
            </button>
            <div className="sb-section-right">
              <button
                type="button"
                className="sb-refresh-btn"
                title="刷新最近会话"
                onClick={loadConversations}
                disabled={loading}
              >
                <svg className="sb-refresh-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M20 12a8 8 0 1 1-2.3-5.7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
                  <path d="M20 4v4h-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </button>
            </div>
          </div>

          <div
            id="section-recent"
            className="sb-section-body is-open"
            hidden={false}
          >
            <div className="sb-card">
              {loading && <div style={{ padding: 8, fontSize: 12, color: 'var(--muted)' }}>加载中…</div>}
              {!loading && error && <div style={{ padding: 8, fontSize: 12, color: '#d14343' }}>{error}</div>}
              {!loading && !error && (
                <div className="sb-vstack sb-gap-compact">
                  {recentSessions.map((item) => {
                    const isActive = item.conversation_id === activeConversationId;
                    return (
                      <button
                        key={item.conversation_id}
                        className={`sb-item-btn sb-recent-item ${isActive ? 'is-active' : ''}`}
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => goToDialogue(item)}
                        title={item.title}
                      >
                        <ChatIcon className="sb-item-icon" />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {item.title}
                        </span>
                      </button>
                    );
                  })}
                  {recentSessions.length === 0 && (
                    <div style={{ padding: 8, fontSize: 12, color: 'var(--muted)' }}>暂无会话</div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="sb-sidebar-footer">
          <div className="sb-status"><span className="sb-dot" /> 运行中</div>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
