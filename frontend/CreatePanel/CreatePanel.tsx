import React, { useEffect, useMemo, useRef, useState } from "react";
import {API_BASE, JWT_TOKEN} from "../Constants";
import "./CreatePanel.css";

export type SourceKey = "file" | "crawler" | "api" | "db";
type MemoryType = "kb" | "meta"; // 新增：记忆库类型

// —— 简易类型 —— //
type RagItem = {
  rag_name: string;
  user_id: string;
  rag_id: string;
  created_at: string;
  updated_at?: string | null;
  is_valid: boolean;
};
type ListResp = {
  code: number;
  message: string;
  data: {
    current_page: number;
    page_size: number;
    total: number;
    pages: number;
    data: RagItem[];
  };
};
type CreateResp = {
  code: number;
  message: string;
  data: RagItem;
};
type UploadResp = {
  code: number;
  message: string;
  data: {
    rag_id: string;
    user_id: string;
    file_type: string;
    file_name: string;
    file_extension: string;
    file_path: string;
    rag_file_id: string;
    created_at: string;
    is_valid: boolean;
    status: string; // "processing" 等
  };
};

// —— 图标 —— //
const FolderIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
    <path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h3l2 2h7a2.5 2.5 0 0 1 2.5 2.5V17A2.5 2.5 0 0 1 18 19.5H6A2.5 2.5 0 0 1 3.5 17V7.5Z" stroke="currentColor" strokeWidth="1.5" fill="none"/>
  </svg>
);
const GlobeIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.5"/>
    <ellipse cx="12" cy="12" rx="3.5" ry="9" stroke="currentColor" strokeWidth="1.5"/>
    <path d="M3 12h18" stroke="currentColor" strokeWidth="1.5"/>
  </svg>
);
const ApiIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
    <circle cx="6" cy="12" r="2.5" stroke="currentColor" strokeWidth="1.6"/>
    <circle cx="18" cy="7" r="2.5" stroke="currentColor" strokeWidth="1.6"/>
    <circle cx="18" cy="17" r="2.5" stroke="currentColor" strokeWidth="1.6"/>
    <path d="M8.5 11l7-3M8.5 13l7 3" stroke="currentColor" strokeWidth="1.6"/>
  </svg>
);
const DbIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
    <ellipse cx="12" cy="6" rx="7.5" ry="3.5" stroke="currentColor" strokeWidth="1.5"/>
    <path d="M4.5 6v8c0 1.9 3.4 3.5 7.5 3.5s7.5-1.6 7.5-3.5V6" stroke="currentColor" strokeWidth="1.5"/>
    <path d="M4.5 10.5c0 1.9 3.4 3.5 7.5 3.5s7.5-1.6 7.5-3.5" stroke="currentColor" strokeWidth="1.5"/>
  </svg>
);
const DocumentIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
    <rect x="6" y="3" width="12" height="18" rx="2" stroke="currentColor" strokeWidth="1.5"/>
    <path d="M9 8h6M9 12h6M9 16h4" stroke="currentColor" strokeWidth="1.5"/>
  </svg>
);

/** —— 追加：用于 DB 支持表格的轻量品牌图标（可选） —— **/
const GridIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
    <g stroke="currentColor" strokeWidth="1.5">
      <rect x="4" y="5" width="6" height="6" rx="1"/><rect x="14" y="5" width="6" height="6" rx="1"/>
      <rect x="4" y="13" width="6" height="6" rx="1"/><rect x="14" y="13" width="6" height="6" rx="1"/>
    </g>
  </svg>
);
const LeafIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
    <path d="M19 5c-6 1-10.5 5.5-12 12 6.5-1 11-5.5 12-12Z" stroke="currentColor" strokeWidth="1.5"/>
    <path d="M12 12c1 .5 2 1.5 3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
  </svg>
);

/** —— 追加：DB 支持性字典 —— **/
type DbKey = "mysql" | "presto" | "gaussdb" | "sqlserver" | "oracle" | "hive" | "mongodb" | "opensql";
type DbSupportItem = {
  label: string;
  supported: boolean;
  icon?: React.ComponentType<React.SVGProps<SVGSVGElement>>;
};

// 可按需扩展/修改
const DB_SUPPORT: Record<DbKey, DbSupportItem> = {
  mysql: { label: "MySQL", supported: true, icon: DbIcon },
  presto: { label: "Presto", supported: false, icon: DbIcon },
  gaussdb: { label: "GaussDB", supported: false, icon: DbIcon },
  sqlserver: { label: "SQL Server", supported: false, icon: DbIcon },
  oracle: { label: "Oracle", supported: false, icon: DbIcon },
  hive: { label: "Hive", supported: false, icon: DbIcon },
  mongodb: { label: "MongoDB", supported: false, icon: DbIcon },
  opensql: { label: "开放湖表", supported: false, icon: DbIcon },
};

/** —— 文件类型约束（根据 memoryType 动态生效） —— **/
const KB_EXTS = [".pdf", ".md", ".markdown", ".json"];
const META_EXTS = [".csv"];
const getAllowedExts = (mt: MemoryType) => (mt === "kb" ? KB_EXTS : META_EXTS);
const extname = (name: string) => {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i).toLowerCase() : "";
};
const filterByExt = (files: File[], allowed: string[]) => {
  const accepted: File[] = [];
  const rejected: File[] = [];
  for (const f of files) {
    const ok = allowed.includes(extname(f.name));
    (ok ? accepted : rejected).push(f);
  }
  return { accepted, rejected };
};

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
  const match = document.cookie.match(new RegExp('(?:^|; )' + escaped + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

const CreatePanel: React.FC = () => {
  // —— 单选数据源 —— //
  const [selectedSource, setSelectedSource] = useState<SourceKey>("file");
  // —— 新增：记忆库类型（互斥：知识库 kb / 增强元数据 meta） —— //
  const [memoryType, setMemoryType] = useState<MemoryType>("kb");

  // —— 文件 & UI 状态 —— //
  const [files, setFiles] = useState<File[]>([]);               // 主文件（必选）
  const [auxFiles, setAuxFiles] = useState<File[]>([]);         // 辅助文件（可选）
  const [instruction, setInstruction] = useState<string>("");   // 用户指令（可选，仅 kb 展示）

  const [uploading, setUploading] = useState(false);
  const [checking, setChecking] = useState(false); // 首次进入检查 RAG
  const [msg, setMsg] = useState<string>("");

  // —— RAG 状态（暂存到 localStorage） —— //
  const [ragId, setRagId] = useState<string | null>(null);
  const [ragName, setRagName] = useState<string>("MyRag"); // 创建时使用，已有则显示为已锁定

  const inputRef = useRef<HTMLInputElement | null>(null);      // 主文件 input
  const auxInputRef = useRef<HTMLInputElement | null>(null);   // 辅助文件 input

  const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
  if (!token) {
    throw new Error('未找到 jwt_token，鉴权失败');
  }

  // —— 进入页面即检查用户是否已有“记忆库”（仅 0 或 1 个） —— //
  useEffect(() => {
    const cached = localStorage.getItem("rag_id");
    const cachedName = localStorage.getItem("rag_name");
    if (cached) setRagId(cached);
    if (cachedName) setRagName(cachedName);

    const check = async () => {
      setChecking(true);
      try {
        const url = `${API_BASE}/api/rag/list?&page=1&size=10`;
        const resp = await fetch(url, {
          method: 'GET',
          headers: {
            'accept': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
        });
        if (!resp.ok) throw new Error(`拉取记忆库失败：HTTP ${resp.status}`);
        const json: ListResp = await resp.json();
        if (json.code !== 200) throw new Error(json.message || "获取记忆库列表失败");

        const total = json.data?.total ?? 0;
        const list = json.data?.data ?? [];
        if (total > 0 && list.length > 0) {
          const first = list[0];
          setRagId(first.rag_id);
          setRagName(first.rag_name || "MyRag");
          localStorage.setItem("rag_id", first.rag_id);
          localStorage.setItem("rag_name", first.rag_name || "MyRag");
          // setMsg(`已检测到记忆库：${first.rag_name}`);
        } else {
          setRagId(null);
          // setMsg("未检测到记忆库，上传时将自动创建。");
        }
      } catch (e: any) {
        setMsg(e?.message || "检查记忆库失败");
      } finally {
        setChecking(false);
      }
    };

    check();
  }, []);

  // —— 数据源 —— //
  const sources = useMemo(
    () => [
      { key: "file" as SourceKey,    label: "文件上传", desc: "上传本地文档文件",    icon: FolderIcon },
      { key: "crawler" as SourceKey, label: "网页抓取", desc: "从网站抓取内容",      icon: GlobeIcon },
      { key: "api" as SourceKey,     label: "API接口",  desc: "通过 API 获取数据",   icon: ApiIcon },
      { key: "db" as SourceKey,      label: "数据库",   desc: "连接数据库读取数据",  icon: DbIcon },
    ],
    []
  );
  const chooseSource = (k: SourceKey) => setSelectedSource(k);

  // —— 当 memoryType 切换时，自动剔除不符合当前类型的文件，并提示 —— //
  useEffect(() => {
    const allowed = getAllowedExts(memoryType);
    if (files.length) {
      const { accepted, rejected } = filterByExt(files, allowed);
      setFiles(accepted);
      if (rejected.length) {
        setMsg(`已切换为「${memoryType === "kb" ? "知识库" : "增强元数据"}」，仅保留允许的文件类型：${allowed.join("、")}。已移除 ${rejected.length} 个不兼容文件。`);
      }
    }
    if (auxFiles.length) {
      const { accepted, rejected } = filterByExt(auxFiles, memoryType === "kb" ? KB_EXTS.concat(META_EXTS) : META_EXTS);
      setAuxFiles(accepted);
      if (rejected.length) {
        setMsg(prev => (prev ? prev + "\n" : "") + `辅助文件中移除了 ${rejected.length} 个不兼容文件。`);
      }
    }
  }, [memoryType]); 

  // —— 主文件 —— //
  const onFileChange: React.ChangeEventHandler<HTMLInputElement> = (e) => {
    const list = Array.from(e.target.files ?? []);
    const { accepted, rejected } = filterByExt(list, getAllowedExts(memoryType));
    setFiles(accepted);
    if (rejected.length) {
      setMsg(`存在不支持的文件类型：仅支持 ${getAllowedExts(memoryType).join("、")}。已忽略 ${rejected.length} 个文件。`);
    }
  };
  const onDrop: React.DragEventHandler<HTMLDivElement> = (e) => {
    e.preventDefault();
    const list = Array.from(e.dataTransfer.files ?? []);
    const { accepted, rejected } = filterByExt(list, getAllowedExts(memoryType));
    if (accepted.length) setFiles(accepted);
    if (rejected.length) {
      setMsg(`存在不支持的文件类型：仅支持 ${getAllowedExts(memoryType).join("、")}。已忽略 ${rejected.length} 个文件。`);
    }
  };
  const onDragOver: React.DragEventHandler<HTMLDivElement> = (e) => e.preventDefault();

  // —— 辅助文件（可选） —— //
  const onAuxFileChange: React.ChangeEventHandler<HTMLInputElement> = (e) => {
    const list = Array.from(e.target.files ?? []);
    const allow = memoryType === "kb" ? KB_EXTS.concat(META_EXTS) : META_EXTS;
    const { accepted, rejected } = filterByExt(list, allow);
    setAuxFiles(accepted);
    if (rejected.length) {
      setMsg(`辅助文件仅支持：${allow.join("、")}。已忽略 ${rejected.length} 个不兼容文件。`);
    }
  };
  const onAuxDrop: React.DragEventHandler<HTMLDivElement> = (e) => {
    e.preventDefault();
    const list = Array.from(e.dataTransfer.files ?? []);
    const allow = memoryType === "kb" ? KB_EXTS.concat(META_EXTS) : META_EXTS;
    const { accepted, rejected } = filterByExt(list, allow);
    if (accepted.length) setAuxFiles(accepted);
    if (rejected.length) {
      setMsg(`辅助文件仅支持：${allow.join("、")}。已忽略 ${rejected.length} 个不兼容文件。`);
    }
  };
  const onAuxDragOver: React.DragEventHandler<HTMLDivElement> = (e) => e.preventDefault();

  const prettySize = (size?: number) => {
    if (typeof size !== "number") return "";
    const units = ["B", "KB", "MB", "GB"] as const;
    let i = 0;
    let s = size;
    while (s >= 1024 && i < units.length - 1) {
      s /= 1024;
      i++;
    }
    return `${s.toFixed(1)} ${units[i]}`;
  };

  // —— 确保有“记忆库”：若无则创建 —— //
  const ensureRag = async (): Promise<string> => {
    if (ragId) return ragId;

    const url = `${API_BASE}/api/rag/create`;
    const body = {
      rag_name: ragName || "MyRag",
    };

    const resp = await fetch(url, {
          method: 'POST',
          headers: {
            'accept': 'application/json',
            "Content-Type": "application/json; charset=utf-8",
            'Authorization': `Bearer ${token}`,
          },
          body: JSON.stringify(body),
        });
    if (!resp.ok) throw new Error(`创建记忆库失败：HTTP ${resp.status}`);
    const json: CreateResp = await resp.json();
    if (json.code !== 200) throw new Error(json.message || "创建记忆库失败");

    const newId = json.data.rag_id;
    const newName = json.data.rag_name || ragName || "MyRag";
    setRagId(newId);
    setRagName(newName);
    localStorage.setItem("rag_id", newId);
    localStorage.setItem("rag_name", newName);
    setMsg(`已创建记忆库：${newName}`);
    return newId;
  };

  // —— 上传：PDF 走 8005（memory_type: kb | metadata 且可带 prompt_file）；其他类型走原 API_BASE —— //
  const uploadFiles = async () => {
    if (!files.length || uploading) return;
    try {
      setUploading(true);
      setMsg("准备上传…");

      const finalRagId = await ensureRag();

      const results: string[] = [];
      for (const f of files) {
        const isPdf = extname(f.name) === ".pdf";

        const form = new FormData();
        form.append("file", f);

        if (isPdf) {
          // PDF 的 memory_type: kb | metadata （UI 的 'meta' 要映射为 'metadata'）
          const pdfMemoryType = memoryType === "meta" ? "metadata" : "kb";
          form.append("memory_type", pdfMemoryType);

          // 可选：把第一个辅助文件作为 prompt_file（若存在）
          if (auxFiles.length > 0) {
            form.append("prompt_file", auxFiles[0]);
          }

          const url = `${API_BASE}/api/rag/${encodeURIComponent(finalRagId)}/upload`;
          form.append("prompt_template", "123");
          const resp = await fetch(url, {
            method: 'POST',
            headers: {
              'accept': 'application/json',
              'Authorization': `Bearer ${token}`,
            },
            body: form,
          });
          if (!resp.ok) {
            results.push(`${f.name} 失败（HTTP ${resp.status}）`);
            continue;
          }
          const json: UploadResp = await resp.json();
          if (json.code === 200) {
            results.push(`${json.data.file_name} ✓ 已接收（${json.data.status}）`);
          } else {
            results.push(`${f.name} 失败（${json.message || "上传失败"}）`);
          }
        } else {
          // 非 PDF：沿用原接口与原有 memory_type（kb | meta）
          let temp = "kb"
          if (memoryType === "meta") temp = "metadata"
          form.append("memory_type", temp);

          const url = `${API_BASE}/api/rag/${encodeURIComponent(finalRagId)}/upload`;
          const resp = await fetch(url, {
            method: 'POST',
            headers: {
              'accept': 'application/json',
              'Authorization': `Bearer ${token}`,
            },
            body: form,
          });
          if (!resp.ok) {
            results.push(`${f.name} 失败（HTTP ${resp.status}）`);
            continue;
          }
          const json: UploadResp = await resp.json();
          if (json.code === 200) {
            results.push(`${json.data.file_name} ✓ 已接收（${json.data.status}）`);
          } else {
            results.push(`${f.name} 失败（${json.message || "上传失败"}）`);
          }
        }
      }

      setMsg(results.join("\n"));
      alert("上传流程完成。\n" + results.join("\n"));
    } catch (e: any) {
      setMsg(e?.message || "上传失败");
      alert(e?.message || "上传失败");
    } finally {
      setUploading(false);
    }
  };

  const removeFileAt = (idx: number) => setFiles(prev => prev.filter((_, i) => i !== idx));
  const removeAuxFileAt = (idx: number) => setAuxFiles(prev => prev.filter((_, i) => i !== idx));

  const clearAll = () => {
    setFiles([]);
    setAuxFiles([]);
    setInstruction("");
  };

  // DB 支持表格的渲染数据（按你想要的顺序）
  const dbEntries = useMemo(() => {
    const order: DbKey[] = ["mysql", "presto", "gaussdb", "hive", "sqlserver", "oracle", "mongodb", "opensql"];
    return order.map(k => ({ key: k, ...DB_SUPPORT[k] }));
  }, []);

  // 动态 accept
  const mainAccept = memoryType === "kb" ? ".pdf,.md,.markdown,.json" : ".csv";
  const auxAccept  = memoryType === "kb" ? ".pdf,.md,.markdown,.json,.csv" : ".csv";

  return (
    <div className="kb-scope create-panel">{/* 作用域容器，启用 kb 主题变量 */}
      <main className="create-main create-compact" aria-label="创建记忆库">
        {/* 顶部状态条：是否已有记忆库 */}
        {/* <section className="create-section">
          <h4>
            记忆库状态
            <span className="create-small-muted">（记忆库包含：知识库 / 增强元数据；用户仅 0 或 1 个）</span>
          </h4>

          <div className="create-rag-status">
            <div className="create-rag-line">
              <span className={"create-badge " + (ragId ? "ok" : "warn")}>
                {checking ? "检查中…" : ragId ? "已存在" : "未创建"}
              </span>
              <span className="create-rag-text">
                {checking ? "正在检测是否已有记忆库…" : msg || (ragId ? `已绑定 rag_id=${ragId}` : "未检测到记忆库")}
              </span>
            </div>

            <div className="create-rag-config">
              <label htmlFor="ragName">记忆库名称</label>
              <input
                id="ragName"
                className="create-input"
                value={ragName}
                onChange={(e) => setRagName(e.target.value)}
                disabled={!!ragId || checking || uploading}
                placeholder="MyRag"
              />
              <span className="create-help">
                {ragId ? "已存在记忆库，名称不可更改（如需更名请在管理页操作）" : "首次上传前将自动创建该名称的记忆库"}
              </span>
            </div>
          </div>
        </section> */}

        {/* 数据源配置（单选） */}
        <section className="create-section">
          <h4>
            数据源配置
            <span className="create-small-muted">选择和配置可用的数据来源</span>
          </h4>
          <div className="create-card-grid" role="radiogroup" aria-label="数据源">
            {sources.map((s) => {
              const Icon = s.icon;
              const active = selectedSource === s.key;
              return (
                <button
                  key={s.key}
                  type="button"
                  className={"create-source-card" + (active ? " active" : "")}
                  onClick={() => chooseSource(s.key)}
                  role="radio"
                  aria-checked={active}
                >
                  <span className="create-radio" aria-hidden="true" />
                  <div className="create-row">
                    <Icon className="create-icon" />
                    <div>
                      <div className="create-source-title">{s.label}</div>
                      <div className="create-source-desc">{s.desc}</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 文件上传配置（仅 file 源展示） */}
        {selectedSource === "file" ? (
          <section className="create-section">
            {/* 标题 + 右侧互斥勾选（知识库 / 增强元数据） */}
            <div className="create-section-header">
              <h4>文件上传配置</h4>
              <div className="create-memory-toggle" role="radiogroup" aria-label="记忆类型选择">
                <button
                  type="button"
                  className={"create-toggle-btn" + (memoryType === "kb" ? " active" : "")}
                  role="radio"
                  aria-checked={memoryType === "kb"}
                  onClick={() => setMemoryType("kb")}
                  title="用于知识库（支持 PDF、Markdown、JSON）"
                >
                  知识库
                </button>
                <button
                  type="button"
                  className={"create-toggle-btn" + (memoryType === "meta" ? " active" : "")}
                  role="radio"
                  aria-checked={memoryType === "meta"}
                  onClick={() => setMemoryType("meta")}
                  title="用于增强元数据（仅支持 CSV）"
                >
                  增强元数据
                </button>
              </div>
            </div>

            <div className={"create-three-grid" + (memoryType === "meta" ? " two-cols" : "")}>
              {/* 左列：主文件（必选） */}
              <div className="create-col-card">
                <div className="create-col-title">文件上传（必选）</div>
                <div
                  className="create-dropzone"
                  onDrop={onDrop}
                  onDragOver={onDragOver}
                  aria-label="主文件拖拽区域"
                >
                  <DocumentIcon className="create-doc" />
                  <p>点击或拖拽文件到此上传</p>
                  <p className="create-sub">
                    {memoryType === "kb" ? "支持 PDF、Markdown、JSON" : "仅支持 CSV"}
                  </p>

                  <div className="create-actions create-actions-inline">
                    <button
                      className="create-btn-outline"
                      onClick={() => inputRef.current?.click()}
                      disabled={uploading}
                    >
                      选择文件
                    </button>
                  </div>

                  <input
                    ref={inputRef}
                    type="file"
                    multiple
                    style={{ display: "none" }}
                    onChange={onFileChange}
                    accept={mainAccept}
                  />
                </div>

                {files.length > 0 && (
                  <ul className="create-files">
                    {files.map((f, i) => (
                      <li key={`${f.name}-${i}`}>
                        <span className="create-file-name" title={f.name}>{f.name}</span>
                        <span className="create-file-size">{prettySize(f.size)}</span>
                        <div className="create-file-actions">
                          <button
                            className="create-file-del"
                            onClick={() => removeFileAt(i)}
                            aria-label={`删除 ${f.name}`}
                            disabled={uploading}
                          >
                            删除
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* 中列：辅助文件（可选） */}
              <div className="create-col-card">
                <div className="create-col-title">辅助文件（可选）</div>
                <div
                  className="create-dropzone create-dropzone-aux"
                  onDrop={onAuxDrop}
                  onDragOver={onAuxDragOver}
                  aria-label="辅助文件拖拽区域"
                >
                  <DocumentIcon className="create-doc" />
                  <p>选择或拖拽辅助文件</p>
                  <p className="create-sub">
                    {memoryType === "kb" ? " " : " "}
                  </p>

                  <div className="create-actions create-actions-inline">
                    <button
                      className="create-btn-outline"
                      onClick={() => auxInputRef.current?.click()}
                      disabled={uploading}
                    >
                      选择辅助文件
                    </button>
                  </div>

                  <input
                    ref={auxInputRef}
                    type="file"
                    multiple
                    style={{ display: "none" }}
                    onChange={onAuxFileChange}
                    accept={auxAccept}
                  />
                </div>

                {auxFiles.length > 0 && (
                  <ul className="create-files">
                    {auxFiles.map((f, i) => (
                      <li key={`aux-${f.name}-${i}`}>
                        <span className="create-file-name" title={f.name}>{f.name}</span>
                        <span className="create-file-size">{prettySize(f.size)}</span>
                        <div className="create-file-actions">
                          <button
                            className="create-file-del"
                            onClick={() => removeAuxFileAt(i)}
                            aria-label={`移除辅助 ${f.name}`}
                            disabled={uploading}
                          >
                            移除
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* 右列：用户指令（仅 kb 展示；meta 模式隐藏） */}
              {memoryType === "kb" && (
                <div className="create-col-card">
                  <div className="create-col-title">用户指令（可选）</div>
                  <textarea
                    className="create-textarea"
                    rows={10}
                    value={instruction}
                    onChange={(e) => setInstruction(e.target.value)}
                    placeholder={
                      "在此输入处理/解析指令，例如：\n• 表格列含义与数据校验规则\n• 需要忽略的段落/章节\n• 文档解析优先级\n（当前不会发送到后端，接口预留）"
                    }
                  />
                  <div className="create-sub" style={{ marginTop: 6 }}>
                    当前不会发送到后端，后续接口就绪后可一并提交。
                  </div>
                </div>
              )}
            </div>

            {/* —— 底部操作区：保持按钮样式类名不变 —— */}
            <div className="create-actions-bottom">
              <button
                className="create-btn-danger"
                onClick={clearAll}
                disabled={uploading}
              >
                清空
              </button>
              <button
                className="create-btn-primary"
                onClick={uploadFiles}
                disabled={!files.length || uploading || checking}
                title={checking ? "正在检查记忆库状态…" : undefined}
              >
                {uploading ? "上传中…" : "上传所选文件"}
              </button>
            </div>

            {/* 实时提示 */}
            {!!msg && <pre className="create-msg create-msg-compact">{msg}</pre>}
          </section>
        ) : selectedSource === "db" ? (
          /** —— 数据库支持性表格 —— **/
          <section className="create-section">
            <table className="create-db-table" aria-label="数据库支持列表">
              <thead>
                <tr>
                  <th>外部数据库</th>
                  <th style={{width:120}}>适配状态</th>
                </tr>
              </thead>
              <tbody>
                {dbEntries.map(({ key, label, supported, icon: Icon }) => (
                  <tr key={key}>
                    <td>
                      <div className="create-db-cell">
                        {Icon ? <Icon className="create-db-icon" /> : <DbIcon className="create-db-icon" />}
                        <span>{label}</span>
                      </div>
                    </td>
                    <td>
                      <span className={"create-badge " + (supported ? "ok" : "warn")}>
                        {supported ? "已支持" : "对接中"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : (
          <section className="create-section">
            <h4>该数据源</h4>
            <div className="create-placeholder">此数据源功能即将开放，当前仅支持「文件上传」。</div>
          </section>
        )}
      </main>
    </div>
  );
};

export default CreatePanel;
