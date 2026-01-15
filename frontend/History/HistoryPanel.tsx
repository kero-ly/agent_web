import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {API_BASE, JWT_TOKEN} from "../Constants";
import "./HistoryPanel.css";

const PAGE_SIZE = 10;

/** === 数据类型 === */
type Conversation = {
  conversation_id: string;
  title: string;
  user_id: string;
  created_at: string; // e.g. "2025-11-12T19:51:14.272217"
  updated_at: string;
  deleted_at: string | null;
  is_valid: boolean;
  latest_message_id: string | null;
  message_count: number;
};

type Pagination = {
  current_page: number;
  page_size: number;
  total: number;
  pages: number;
};

type ListResponse = {
  code: number;
  message: string;
  data: {
    conversations: Conversation[];
    pagination: Pagination;
  };
};

/** === 工具函数：时间格式化与比较 === */
const formatCreatedAtToSeconds = (raw: string) => {
  // 原始形如 "2025-11-12T19:51:14.272217"
  const [date, time = ""] = raw.split("T");
  const hhmmss = time.slice(0, 8) || "00:00:00";
  return `${date} ${hhmmss}`;
};

const createdAtToMs = (raw: string) => {
  // 仅取到秒，避免微秒/时区差异带来的解析问题
  const [d, t = "00:00:00"] = raw.split("T");
  const [Y, M, D] = d.split("-").map(Number);
  const [h, m, s] = t.slice(0, 8).split(":").map(Number);
  // 使用本地时间构造
  return new Date(Y, (M || 1) - 1, D || 1, h || 0, m || 0, s || 0).getTime();
};

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
  const match = document.cookie.match(new RegExp('(?:^|; )' + escaped + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

const ConversationHistory: React.FC = () => {
  const navigate = useNavigate();

  /** 列表与分页状态 */
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    current_page: 1,
    page_size: PAGE_SIZE,
    total: 0,
    pages: 1,
  });

  const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
  if (!token) {
    throw new Error('未找到 jwt_token，鉴权失败');
  }

  /** 顶部筛选控件（输入态） */
  const [titleInput, setTitleInput] = useState("");
  const [fromInput, setFromInput] = useState<string>(""); // date（天）
  const [toInput, setToInput] = useState<string>("");     // 保留变量以最小改动（不渲染）

  /** 实际生效的筛选条件（点击“搜索”后应用） */
  const [titleQuery, setTitleQuery] = useState("");
  const [fromQuery, setFromQuery] = useState<string>("");
  const [toQuery, setToQuery] = useState<string>("");

  const fetchList = useCallback(
    async (page = pagination.current_page) => {
      setLoading(true);
      setError(null);

      try {
        const url = `${API_BASE}/api/conversations/list?page=${page}&size=${PAGE_SIZE}`;
        const res = await fetch(url, {
          method: "GET",
          headers: {
            accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const json: ListResponse = await res.json();
        if (json.code !== 200) {
          throw new Error(json.message || "获取会话列表失败");
        }

        setConversations(json.data.conversations || []);
        setPagination(json.data.pagination);
      } catch (e: any) {
        setError(e?.message || "请求失败");
      } finally {
        setLoading(false);
      }
    },
    [pagination.current_page]
  );

  /** 首次与翻页时请求 */
  useEffect(() => {
    fetchList(pagination.current_page);
  }, [pagination.current_page, fetchList]);

  /** 关键词搜索（按钮或回车） */
  const onSearchTitle = useCallback(() => {
    setTitleQuery(titleInput.trim());
  }, [titleInput]);

  /** 日期搜索（按钮或回车，仅当天） */
  const onSearchDate = useCallback(() => {
    if (fromInput) {
      const start = `${fromInput}T00:00:00`;
      const end = `${fromInput}T23:59:59`;
      setFromQuery(start);
      setToQuery(end);
    } else {
      setFromQuery("");
      setToQuery("");
    }
  }, [fromInput]);

  /** 旧 onSearch/onReset 保留，避免大改动（UI 不再使用） */
  const onSearch = useCallback(() => {
    setTitleQuery(titleInput.trim());
    if (fromInput) {
      const start = `${fromInput}T00:00:00`;
      const end = `${fromInput}T23:59:59`;
      setFromQuery(start);
      setToQuery(end);
    } else {
      setFromQuery("");
      setToQuery("");
    }
  }, [titleInput, fromInput]);
  const onReset = useCallback(() => {
    setTitleInput("");
    setFromInput("");
    setToInput("");
    setTitleQuery("");
    setFromQuery("");
    setToQuery("");
  }, []);

  /** 过滤当前页数据（前端筛选） */
  const filteredList = useMemo(() => {
    const q = titleQuery.toLowerCase();
    const fromMs = fromQuery ? new Date(fromQuery).getTime() : -Infinity;
    const toMs = toQuery ? new Date(toQuery).getTime() : Infinity;

    return conversations.filter((c) => {
      const byTitle = !q || c.title.toLowerCase().includes(q);
      const ts = createdAtToMs(c.created_at);
      const byTime = ts >= fromMs && ts <= toMs;
      return byTitle && byTime;
    });
  }, [conversations, titleQuery, fromQuery, toQuery]);

  /** 查看详情：携参跳转 */
  const goToDialogue = (item: { conversation_id: string; title: string }) => {
    const q = new URLSearchParams({
      conversation_id: item.conversation_id,
      title: item.title,
    });
    navigate(`/dialogue?${q.toString()}`);
  };

  /** 删除会话 */
  const onDelete = async (id: string) => {
    const ok = window.confirm("确认删除该会话吗？");
    if (!ok) return;

    try {
      setLoading(true);
      const res = await fetch(`${API_BASE}/api/conversation/${id}`, {
        method: "DELETE",
        headers: {
          accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      // 删除后立即刷新：优先刷新当前页；若当前页删空了，再回退一页
      const beforePages = pagination.pages;
      await fetchList(pagination.current_page);

      // 保险：如果总页数变小且当前页超出范围，回到最后一页再拉一次
      if (pagination.current_page > 1 && beforePages > 1) {
        const check = await fetch(
          `${API_BASE}/api/conversations/list?page=1&size=${PAGE_SIZE}`,
          {
            headers: {
              accept: "application/json",
              Authorization: `Bearer ${token}`,
            },
          }
        );
        const checkJson: ListResponse = await check.json();
        const newPages = checkJson?.data?.pagination?.pages || 1;
        if (pagination.current_page > newPages) {
          setPagination((p) => ({ ...p, current_page: newPages }));
        }
      }
    } catch (e: any) {
      setError(e?.message || "删除失败");
    } finally {
      setLoading(false);
    }
  };

  /** 分页跳转 */
  const goPage = (p: number) => {
    if (p < 1 || p > pagination.pages || p === pagination.current_page) return;
    setPagination((prev) => ({ ...prev, current_page: p }));
  };

  const pageNumbers = useMemo(() => {
    const max = pagination.pages || 1;
    const arr = Array.from({ length: max }, (_, i) => i + 1);
    return arr;
  }, [pagination.pages]);

  return (
    <div className="history-page">
      <div className="history-header">
        <h1>历史会话记录</h1>

        <div className="history-toolbar">
          <div className="toolbar-left">
            <div className="search-group">
              <input
                placeholder="会话内容（按标题关键字搜索）"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && onSearchTitle()}
              />
              <button className="btn icon" onClick={onSearchTitle} aria-label="按关键字搜索">🔍</button>
              <div className="time-range">
                <span className="time-label">创建时间</span>
                <input
                  type="date"
                  value={fromInput}
                  onChange={(e) => setFromInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && onSearchDate()}
                />
              </div>
              <button className="btn icon" onClick={onSearchDate} aria-label="按日期搜索">🔍</button>
              {/* 旧按钮移除以满足需求：搜索（文本）与清空 */}
            </div>
          </div>
        </div>
      </div>

      <div className="history-table card">
        <div className="table-head">
          <div className="col title">会话内容</div>
          <div className="col time">发起时间</div>
          <div className="col action">操作</div>
        </div>

        {loading && (
          <div className="table-loading">正在加载...</div>
        )}

        {error && !loading && (
          <div className="table-error">出错了：{error}</div>
        )}

        {!loading && !error && filteredList.length === 0 && (
          <div className="table-empty">暂无数据</div>
        )}

        {!loading &&
          !error &&
          filteredList.map((item) => (
            <div key={item.conversation_id} className="table-row">
              <div className="col title" title={item.title}>
                {item.title}
              </div>
              <div className="col time">
                {formatCreatedAtToSeconds(item.created_at)}
              </div>
              <div className="col action">
                <button
                  className="link"
                  onClick={() =>
                    goToDialogue({
                      conversation_id: item.conversation_id,
                      title: item.title,
                    })
                  }
                >
                  查看详情
                </button>
                <span className="divider">|</span>
                <button
                  className="link danger"
                  onClick={() => onDelete(item.conversation_id)}
                >
                  删除
                </button>
              </div>
            </div>
          ))}
      </div>

      <div className="pagination">
        <button
          className="page-btn"
          onClick={() => goPage(pagination.current_page - 1)}
          disabled={pagination.current_page <= 1}
          aria-label="上一页"
        >
          ‹
        </button>

        {pageNumbers.map((p) => (
          <button
            key={p}
            className={
              p === pagination.current_page ? "page-btn active" : "page-btn"
            }
            onClick={() => goPage(p)}
          >
            {p}
          </button>
        ))}

        <button
          className="page-btn"
          onClick={() => goPage(pagination.current_page + 1)}
          disabled={pagination.current_page >= pagination.pages}
          aria-label="下一页"
        >
          ›
        </button>
      </div>
    </div>
  );
};

export default ConversationHistory;
