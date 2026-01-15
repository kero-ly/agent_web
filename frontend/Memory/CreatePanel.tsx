import React, { useEffect, useMemo, useRef, useState } from "react";
import {API_BASE, JWT_TOKEN} from "../Constants";
import { useNavigate } from "react-router-dom";
import "./CreatePanel.css";

type MemoryItem = {
  id: string;         // rag_id
  title: string;      // rag_name
  description?: string;
};

type Mode = "create" | "edit";

const DEFAULT_ITEMS: MemoryItem[] = [];

/* 关联库表配置接口 */
const DB_CONFIG_URL = `${API_BASE}/api/v1/ontology/database-config`;

/* 关联库表可选项 */
const DB_TABLE_OPTIONS: string[] = [
  "未选择",
  "changping01.users",
  "changping01.cell_samples",
  "changping01.pseudorvirus_samples",
  "changpingAIDataLake.exp_manuals",
  "changpingAIDataLake.neutralization_experiments",
  "changpingAIDataLake.neutralization_ic50_fit_data",
  "changpingAIDataLake.neutralization_data",
];

const SearchIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" fill="none" />
    <line x1="16.5" y1="16.5" x2="21" y2="21" stroke="currentColor" strokeWidth="1.8" />
  </svg>
);

const SparkIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 2l1.6 4.3L18 8l-4.4 1.7L12 14l-1.6-4.3L6 8l4.4-1.7L12 2Z" fill="currentColor" />
  </svg>
);

/* 读取 token 的小工具（优先 cookie，其次 localStorage） */
function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = document.cookie.match(new RegExp("(?:^|;\\s*)" + escaped + "=([^;]*)"));
  return m ? decodeURIComponent(m[1]) : null;
}

function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

const MemoryCreator: React.FC = () => {
  const [items, setItems] = useState<MemoryItem[]>(DEFAULT_ITEMS);
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("create");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dbConfigValue, setDbConfigValue] = useState<string>("未选择");
  const navigate = useNavigate();

  // form state
  const [nameInput, setNameInput] = useState("");
  const [descInput, setDescInput] = useState("");
  const nameRef = useRef<HTMLInputElement | null>(null);

  /* 挂载后拉取 RAG 列表（展示 description） */
  useEffect(() => {
    const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
    if (!token) return;

    const controller = new AbortController();
    const url = `${API_BASE}/api/rag/list?page=1&size=10`;
    fetch(url, {
      method: "GET",
      headers: {
        accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
      signal: controller.signal,
    })
      .then((res) => res.json())
      .then((json) => {
        const rows = json?.data?.data;
        if (json?.code === 200 && Array.isArray(rows)) {
          const mapped: MemoryItem[] = rows.map((r: any) => ({
            id: String(r?.rag_id ?? uid()),
            title: String(r?.rag_name ?? "未命名"),
            // ✅ 显示后端返回的 description（兼容后端可能的命名 rag_description）
            description: typeof r?.description === "string"
              ? r.description
              : (typeof r?.rag_description === "string" ? r.rag_description : ""),
          }));
          setItems(mapped);
        }
      })
      .catch(() => {
        /* 静默失败，保持默认数据 */
      });
    return () => controller.abort();
  }, []);

  // Filtered list by title keyword
  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) return items;
    return items.filter((it) => it.title.toLowerCase().includes(q.toLowerCase()));
  }, [items, query]);

  // 关联库表：获取当前配置
  const fetchDbConfig = () => {
    const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
    if (!token) return;
    fetch(DB_CONFIG_URL, {
      method: "GET",
      headers: {
        accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    })
      .then((res) => res.json())
      .then((json) => {
        const cfg = json?.data?.config;
        if (typeof cfg === "string") {
          const v = DB_TABLE_OPTIONS.includes(cfg) ? cfg : "未选择";
          setDbConfigValue(v);
        } else {
          setDbConfigValue("未选择");
        }
      })
      .catch(() => {
        /* 静默失败，使用默认值“未选择” */
      });
  };

  // 关联库表：更新配置（确认时调用）
  const updateDbConfig = (value: string) => {
    const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
    if (!token) return;
    const bodyValue = DB_TABLE_OPTIONS.includes(value) ? value : "未选择";
    fetch(DB_CONFIG_URL, {
      method: "PUT",
      headers: {
        accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(bodyValue),
    }).catch(() => {
      /* 静默失败，不影响后续逻辑 */
    });
  };

  // Open modal helpers
  const openCreate = () => {
    setMode("create");
    setEditingId(null);
    setNameInput("");
    setDescInput("");
    // 创建项目时，下拉默认为“未选择”，不从接口读取
    setDbConfigValue("未选择");
    setModalOpen(true);
  };

  const openEdit = (id: string) => {
    const target = items.find((x) => x.id === id);
    if (!target) return;
    setMode("edit");
    setEditingId(id);
    setNameInput(target.title);
    setDescInput(target.description || "");
    fetchDbConfig();  // 编辑时仍然从接口获取当前“关联库表”
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
  };

  // ESC to close modal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    if (modalOpen) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  // Focus the first input when modal opens
  useEffect(() => {
    if (modalOpen) {
      setTimeout(() => nameRef.current?.focus(), 0);
    }
  }, [modalOpen]);

  const handleConfirm = () => {
    const title = nameInput.trim();
    if (!title) {
      nameRef.current?.focus();
      return;
    }
    const description = descInput.trim();

    // ✅ 确认时额外更新“关联库表”配置
    updateDbConfig(dbConfigValue);

    if (mode === "create") {
      /* ✅ 创建 RAG：POST /api/rag/create，写入 rag_name + description */
      const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
      const url = `${API_BASE}/api/rag/create`;
      if (token) {
        fetch(url, {
          method: "POST",
          headers: {
            accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ rag_name: title, description }),
        })
          .finally(() => {
            window.location.reload();
          })
          .catch(() => {});
      }
      // 本地先追加，避免刷新前短暂空白
      setItems((prev) => [...prev, { id: uid(), title, description }]);
    } else if (mode === "edit" && editingId) {
      /* ✅ 编辑 RAG：PUT /api/rag/{rag_id}，写入 rag_name + description */
      const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
      if (token) {
        fetch(`${API_BASE}/api/rag/${encodeURIComponent(editingId)}`, {
          method: "PUT",
          headers: {
            accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ rag_name: title, description }),
        })
          .finally(() => {
            window.location.reload();
          })
          .catch(() => {});
      }
      // 本地更新（刷新后会被最新列表覆盖）
      setItems((prev) =>
        prev.map((it) => (it.id === editingId ? { ...it, title, description } : it))
      );
    }
    setModalOpen(false);
  };

  /* 删除：DELETE /api/rag/{rag_id}（保持不变） */
  const handleDelete = (id: string) => {
    const target = items.find((x) => x.id === id);
    if (!target) return;

    if (window.confirm(`确定删除“${target.title}”吗？`)) {
      const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
      if (token) {
        fetch(`${API_BASE}/api/rag/${encodeURIComponent(id)}`, {
          method: "DELETE",
          headers: {
            accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        }).catch(() => {});
      }
      setItems((prev) => prev.filter((it) => it.id !== id));
    }
  };

  return (
    <div className="mm-root">
      {/* Top bar */}
      <div className="mm-topbar">
        <div className="mm-left">
          <h2>项目管理</h2>
        </div>

        <div className="mm-actions">
          <div className="mm-search">
            <SearchIcon className="mm-search-icon" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="mm-search-input"
              placeholder="名称查询"
              aria-label="名称查询"
            />
          </div>

          <button className="mm-create-btn" onClick={openCreate}>
            <SparkIcon className="mm-spark" />
            创建项目
          </button>
        </div>
      </div>

      {/* Cards */}
      <div className="mm-grid">
        {filtered.length === 0 ? (
          <div className="mm-empty">没有匹配的项目</div>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              className="mm-card"
              role="button"
              tabIndex={0}
              onClick={() => navigate(`/edit?rag_id=${encodeURIComponent(item.id)}`)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  navigate(`/edit?rag_id=${encodeURIComponent(item.id)}`);
                }
              }}
            >
              <div className="mm-pin" aria-hidden="true" />
              <h3 className="mm-card-title">{item.title}</h3>
              <div className="mm-desc-box">
                {/* ✅ 展示接口返回的 description */}
                <span className="mm-desc">{item.description || "无描述"}</span>
              </div>

              <div className="mm-card-actions">
                <button
                  className="mm-link"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(item.id);
                  }}
                >
                  删除
                </button>
                <span className="mm-dot">·</span>
                <button
                  className="mm-link"
                  onClick={(e) => {
                    e.stopPropagation();
                    openEdit(item.id);
                  }}
                >
                  编辑
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal */}
      {modalOpen && (
        <div className="mm-modal-backdrop" onClick={closeModal}>
          <div className="mm-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal>
            <h2 className="mm-modal-title">
              {mode === "create" ? "创建项目" : "编辑项目"}
            </h2>

            <div className="mm-form-item">
              <label className="mm-label">项目名称</label>
              <input
                ref={nameRef}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="mm-input"
                placeholder="请输入"
              />
            </div>

            {/* 关联库表下拉列表 */}
            <div className="mm-form-item">
              <label className="mm-label">关联库表</label>
              <select
                className="mm-select"
                value={dbConfigValue}
                onChange={(e) => setDbConfigValue(e.target.value)}
              >
                {DB_TABLE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="mm-form-item">
              <label className="mm-label">项目描述</label>
              <textarea
                value={descInput}
                onChange={(e) => setDescInput(e.target.value)}
                className="mm-textarea"
                placeholder="请输入"
                rows={6}
              />
            </div>

            <div className="mm-modal-actions">
              <button className="mm-btn ghost" onClick={closeModal}>
                取消
              </button>
              <button className="mm-btn primary" onClick={handleConfirm}>
                确认
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MemoryCreator;
