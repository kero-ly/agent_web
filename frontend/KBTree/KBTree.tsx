import React, { useMemo, useState, useEffect } from "react";
import {API_BASE, JWT_TOKEN} from "../Constants";
import "./KBTree.css";

export type FileItem = {
  id: string;
  name: string;
  type: "CSV" | "Markdown" | "JSON" | "PDF";
  updatedAt: string;
};

type KBTreeProps = {
  data: FileItem[];
  treeQuery: string;
  onTreeQueryChange: (val: string) => void;
  onFileDeleted?: (id: string) => void;
  requestDelete?: (fileId: string) => Promise<void>;
  /** 允许显示的类型：用于“只显示”控制 */
  allowedTypes?: Array<FileItem["type"]>;
};

const CaretIcon: React.FC<{ className?: string }> = ({ className = "" }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 10l5 5 5-5" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />
  </svg>
);

const CsvIcon: React.FC<{ className?: string }> = ({ className = "" }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="3" fill="#ef4444" />
    <text x="7" y="16" fontSize="8" fill="#fff" fontFamily="ui-sans-serif, system-ui">CSV</text>
  </svg>
);
const MdIcon: React.FC<{ className?: string }> = ({ className = "" }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="3" fill="#6366f1" />
    <text x="6.5" y="16" fontSize="8" fill="#fff" fontFamily="ui-sans-serif, system-ui">MD</text>
  </svg>
);
const JsonIcon: React.FC<{ className?: string }> = ({ className = "" }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="3" fill="#10b981" />
    <text x="4.5" y="16" fontSize="8" fill="#fff" fontFamily="ui-sans-serif, system-ui">JSON</text>
  </svg>
);
const PdfIcon: React.FC<{ className?: string }> = ({ className = "" }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="3" fill="#dc2626" />
    <text x="6" y="16" fontSize="8" fill="#fff" fontFamily="ui-sans-serif, system-ui">PDF</text>
  </svg>
);

const MagnifyIcon: React.FC<{ className?: string }> = ({ className = "" }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.6" fill="none" />
    <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
  const match = document.cookie.match(new RegExp('(?:^|; )' + escaped + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

const KBTree: React.FC<KBTreeProps> = ({
  data,
  treeQuery,
  onTreeQueryChange,
  onFileDeleted,
  requestDelete,
  allowedTypes = ["CSV", "Markdown", "JSON", "PDF"],
}) => {
  // 只渲染允许的分组
  const TYPES = allowedTypes;

  const [expanded, setExpanded] = useState<Record<FileItem["type"], boolean>>(() => {
    return TYPES.reduce((acc, t) => {
      acc[t] = true;
      return acc;
    }, {} as Record<FileItem["type"], boolean>);
  });

  const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
  if (!token) {
    throw new Error('未找到 jwt_token，无法请求文件删除');
  }

  // 允许类型变化时，同步修正展开状态键集合
  useEffect(() => {
    setExpanded((prev) => {
      const next: Record<FileItem["type"], boolean> = {} as any;
      TYPES.forEach((t) => (next[t] = prev[t] ?? true));
      return next;
    });
  }, [TYPES.join("|")]);

  const countsByType = useMemo(() => {
    const map = new Map<FileItem["type"], number>();
    TYPES.forEach((t) => map.set(t, 0));
    for (const f of data) if (TYPES.includes(f.type)) map.set(f.type, (map.get(f.type) || 0) + 1);
    return map;
  }, [data, TYPES]);

  const groupedByType = useMemo(() => {
    const kw = treeQuery.trim().toLowerCase();
    const groups = new Map<FileItem["type"], FileItem[]>();
    TYPES.forEach((t) => groups.set(t, []));
    for (const f of data) {
      if (TYPES.includes(f.type) && (!kw || f.name.toLowerCase().includes(kw))) {
        groups.get(f.type)!.push(f);
      }
    }
    return groups;
  }, [data, treeQuery, TYPES]);

  const TypeIcon = (t: FileItem["type"]) =>
    t === "CSV" ? <CsvIcon className="kb-type-ic" /> :
    t === "Markdown" ? <MdIcon className="kb-type-ic" /> :
    t === "JSON" ? <JsonIcon className="kb-type-ic" /> :
    <PdfIcon className="kb-type-ic" />;

  const defaultRequestDelete = async (fileId: string) => {
    const url = `${API_BASE}/api/file-system/${encodeURIComponent(fileId)}`;
    const res = await fetch(url, {
      method: 'DELETE',
      headers: {
        accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`删除失败：${res.status}${text ? " - " + text : ""}`);
    }
  };

  const handleDelete = async (file: FileItem) => {
    const confirmDelete = window.confirm(`确认删除文件: ${file.name} 吗？`);
    if (!confirmDelete) return;
    try {
      await (requestDelete ? requestDelete(file.id) : defaultRequestDelete(file.id));
      onFileDeleted?.(file.id);
    } catch (err) {
      console.error(err);
      alert(`删除失败：${(err as Error).message}`);
    }
  };

  return (
    <div className="kb-tree">
      <div className="kb-tree-search">
        <MagnifyIcon className="kb-search-ic" />
        <input
          className="kb-input"
          placeholder="输入关键词搜索"
          value={treeQuery}
          onChange={(e) => onTreeQueryChange(e.target.value)}
          aria-label="树内搜索"
        />
      </div>

      <ul className="kb-type-list">
        {TYPES.map((t) => {
          const files = groupedByType.get(t)!;
          const opened = expanded[t];
          const toggle = () => setExpanded((s) => ({ ...s, [t]: !s[t] }));

          return (
            <li key={t} className="kb-type-item">
              <button className="kb-type-hd" onClick={toggle} aria-expanded={opened} aria-controls={`kb-files-${t}`}>
                <CaretIcon className={`kb-caret ${opened ? "open" : ""}`} />
                {TypeIcon(t)}
                <span className="kb-type-name">
                  {t} <span className="kb-count">（{countsByType.get(t) || 0}）</span>
                </span>
              </button>

              {opened && (
                <ul id={`kb-files-${t}`} className="kb-file-list">
                  {files.length === 0 ? (
                    <li className="kb-file-empty">无匹配文件</li>
                  ) : (
                    files.map((f) => (
                      <li key={f.id} className="kb-file">
                        <span className="kb-file-text" title={f.name}>{f.name}</span>

                        <button
                          className="kb-file-del"
                          title="删除"
                          aria-label={`删除 ${f.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(f);
                          }}
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="30" height="30">
                            <path d="M232.7 69.9C237.1 56.8 249.3 48 263.1 48L377 48C390.8 48 403 56.8 407.4 69.9L416 96L512 96C529.7 96 544 110.3 544 128C544 145.7 529.7 160 512 160L128 160C110.3 160 96 145.7 96 128C96 110.3 110.3 96 128 96L224 96L232.7 69.9zM128 208L512 208L512 512C512 547.3 483.3 576 448 576L192 576C156.7 576 128 547.3 128 512L128 208zM216 272C202.7 272 192 282.7 192 296L192 488C192 501.3 202.7 512 216 512C229.3 512 240 501.3 240 488L240 296C240 282.7 229.3 272 216 272zM320 272C306.7 272 296 282.7 296 296L296 488C296 501.3 306.7 512 320 512C333.3 512 344 501.3 344 488L344 296C344 282.7 333.3 272 320 272zM424 272C410.7 272 400 282.7 400 296L400 488C400 501.3 410.7 512 424 512C437.3 512 448 501.3 448 488L448 296C448 282.7 437.3 272 424 272z"/>
                          </svg>
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default KBTree;
