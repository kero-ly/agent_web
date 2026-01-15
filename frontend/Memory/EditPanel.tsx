import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useParams, useNavigate } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./EditPanel.css";

import MetaDataPanel from "../MetaDataPanel/MetaDataPanel";
import KnowledgeGraphPanel from "../KnowledgeGraphPanel/KnowledgeGraphPanel";
import MCPServer from "../MCPServer/MCPServer";
import { API_BASE, JWT_TOKEN, MEMORY_TO_URL } from "../Constants";

const fixedInstruction = `
你是一位专业的生物医学科研助理。请从以下论文/实验手册片段中提取两项信息：
        
        **实验名称**：识别文中描述的核心实验技术名称（如“Western Blot”、“CRISPR-Cas9 基因编辑”、“单细胞 RNA 测序”等）。
        **实验信息**：包括1.实验环境要求。2.实验装置器具材料。3. 实验步骤，以编号列表形式列出所有具体的实验操作步骤（仅包含可执行的操作，如“加入 1 mL PBS”、“37°C 孵育 2 小时”等），不要包含背景、原理或结果。
        
        要求：
        - 提取的实验名称用<<>>包裹，比如实验名称为xxx，那就显示为<<xxx>>
        - 实验内容不需要使用markdown的语法输出
        - 结果不仅仅包含实验步骤，也包含文本内涉及的实验环境要求，实验装置，实验器具及材料等，需要按类别总结
        - 实验步骤需要总结成几个大的步骤，为这个大的步骤起一个标题，然后在大的步骤内列举小的步骤
        - 实验步骤必须来自原文描述，不要编造。可以详细一点，不要遗漏关键内容
        - 请不要输出无关内容，比如，不要再最后输出：这是我为你总结的实验信息之类的话，也不需要输出注意事项等内容
`;

// 放在组件外面或上方
const TABLE_HTML: string = `
<table border="1">
  <tr>
    <td>R1C1</td>
    <td>R1C2</td>
    <td>R1C3</td>
  </tr>
  <tr>
    <td>R2C1</td>
    <td>R2C2</td>
    <td>R2C3</td>
  </tr>
  <tr>
    <td>R3C1</td>
    <td>R3C2</td>
    <td>R3C3</td>
  </tr>
  <tr>
    <td>R4C1</td>
    <td>R4C2</td>
    <td>R4C3</td>
  </tr>
  <tr>
    <td>R5C1</td>
    <td>R5C2</td>
    <td>R5C3</td>
  </tr>
</table>
`;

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

/* 读取 token（优先 cookie，其次 localStorage） */
function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = document.cookie.match(new RegExp("(?:^|;\\s*)" + escaped + "=([^;]*)"));
  return m ? decodeURIComponent(m[1]) : null;
}

/** 入库三态（把 running 改为 processing） */
type TaskStatus = "processing" | "success" | "failed";

type Task = {
  id: string; // task_id
  description: string; // task_name
  files: string[]; // file_names
  uploadTime: string; // created_at (格式化)
  status: TaskStatus; // processing/success/failed
  progress?: number;
  /** ★ 新增：用于控制下载按钮禁用 */
  knowledgePath?: string; // 后端返回的 knowledge_path
};

type MemoryType = "kb" | "metadata";

type TaskDetail = {
  task_id: string;
  task_name: string;
  file_names: string[];
  memory_type: MemoryType;
  register_instruction?: string | null;
  created_at: string;
  end_at?: string | null;
  status: "processing" | "success" | "failed" | string;
  task_detail?: string | null;
  failed_reason?: string | null;
  /** ★ 详情接口里也可能带这个字段 */
  knowledge_path?: string | null;
};

/* 简单的日期格式化：YYYY-MM-DD HH:mm */
function fmtDateTime(iso: string): string {
  if (!iso) return "";
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}`;
  try {
    const d = new Date(iso);
    const p = (n: number) => String(n).padStart(2, "0");
    if (!isNaN(d.getTime())) {
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
    }
  } catch {}
  return iso;
}

function guessFileType(name: string): string {
  const ext = (name.split(".").pop() || "").toLowerCase();
  if (["xlsx", "xls", "csv"].includes(ext)) return "excel";
  if (["md", "markdown"].includes(ext)) return "markdown";
  if (["doc", "docx"].includes(ext)) return "word";
  if (["ppt", "pptx"].includes(ext)) return "ppt";
  if (ext === "pdf") return "pdf";
  if (ext === "json") return "json";
  if (ext === "txt") return "text";
  return ext || "file";
}

const PAGE_SIZE = 10;

type SimpleTool = { id: string; title: string; desc: string; tag: string; icon: string };
const PLATFORM_TOOLS: SimpleTool[] = [
  { id: "platform:vector_retrieval", title: "向量检索", desc: "平台内置能力：向量检索。", tag: "#平台工具", icon: "🛠️" },
  { id: "platform:text_cleaning", title: "文本清洗", desc: "平台内置能力：文本清洗。", tag: "#平台工具", icon: "🛠️" },
  { id: "platform:ocr", title: "OCR 识别", desc: "平台内置能力：OCR 识别。", tag: "#平台工具", icon: "🛠️" },
  { id: "platform:content_moderation", title: "内容审核", desc: "平台内置能力：内容审核。", tag: "#平台工具", icon: "🛠️" },
  { id: "platform:multimodal", title: "多模态识别", desc: "平台内置能力：多模态识别。", tag: "#平台工具", icon: "🛠️" },
];
const A2A_TOOLS: SimpleTool[] = [
  { id: "a2a:send_mail", title: "邮件发送", desc: "与外部系统之间的自动化动作：邮件发送。", tag: "#A2A", icon: "🔗" },
  { id: "a2a:calendar_write", title: "日程写入", desc: "与外部系统之间的自动化动作：日程写入。", tag: "#A2A", icon: "🔗" },
  { id: "a2a:crm_sync", title: "客户系统同步", desc: "与外部系统之间的自动化动作：客户系统同步。", tag: "#A2A", icon: "🔗" },
];

const DEFAULT_AGENT_CONFIG = `agent_config:
	agent_id: "knowledge_extract"
	base_url: "http://10.50.93.218:9055"
	timeout: 3600`;

const MemoryEditor: React.FC = () => {
  const navigate = useNavigate();

  const params = useParams<{ ragId?: string }>();
  const location = useLocation();
  const queryRagId = new URLSearchParams(location.search).get("rag_id");
  const ragId = params.ragId || queryRagId || "";

  const [ragName, setRagName] = useState<string>("加载中…");
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"graph" | "meta">("graph");
  const activeMemoryType: MemoryType = activeTab === "graph" ? "kb" : "metadata";

  const [previewOpen, setPreviewOpen] = useState(false);

  const [toolsOpen, setToolsOpen] = useState(false);
  const [toolTab, setToolTab] = useState<"platform" | "mcp" | "a2a">("mcp");
  const [toolQuery, setToolQuery] = useState("");

  const [tasks, setTasks] = useState<Task[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [taskErr, setTaskErr] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [showInstructionModal, setShowInstructionModal] = useState(false);
  const [ingestInstruction, setIngestInstruction] = useState("");
  const [showAgentConfigModal, setShowAgentConfigModal] = useState(false);
  const [agentConfig, setAgentConfig] = useState<string>(DEFAULT_AGENT_CONFIG);
  const [fileNameFilter, setFileNameFilter] = useState("");
  const [dataTypeFilter, setDataTypeFilter] = useState<string>("全部");
  const [selectedMap, setSelectedMap] = useState<Record<string, boolean>>({});
  const [selectedMetaMap, setSelectedMetaMap] = useState<Record<string, { name: string }>>({});
  const [modalInstructionDisabled, setModalInstructionDisabled] = useState(false);

  const [modalMemoryType, setModalMemoryType] = useState<MemoryType>("kb");
  const [serverFiles, setServerFiles] = useState<{ id: string; name: string; type: string; uploadTime: string }[]>([]);
  const [serverPage, setServerPage] = useState(1);
  const [serverTotalPages, setServerTotalPages] = useState(1);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [fileErr, setFileErr] = useState<string | null>(null);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailErr, setDetailErr] = useState<string | null>(null);
  const [detail, setDetail] = useState<TaskDetail | null>(null);

  const [submitting, setSubmitting] = useState(false);

  const [enabledMCP, setEnabledMCP] = useState<Record<string, boolean>>({});
  const [enabledPlatform, setEnabledPlatform] = useState<Record<string, boolean>>({});
  const [enabledA2A, setEnabledA2A] = useState<Record<string, boolean>>({});

  const [downloading, setDownloading] = useState<Record<string, boolean>>({});

  const destroyedRef = useRef(false);
  const pollingMapRef = useRef<Record<string, boolean>>({});

  // ★ 修正：在挂载时将 destroyedRef 设为 false，卸载时再设为 true
  useEffect(() => {
    destroyedRef.current = false;
    return () => {
      destroyedRef.current = true;
      pollingMapRef.current = {};
    };
  }, []);

  /* 拉取 rag 详情：标题展示 rag_name */
  useEffect(() => {
    if (!ragId) {
      setRagName("未命名");
      return;
    }
    const token = (JWT_TOKEN as string) !== "" ? JWT_TOKEN : getCookie("jwt_token");
    if (!token) {
      setRagName("未命名");
      return;
    }
    localStorage.setItem("rag_id", ragId);

    const controller = new AbortController();
    fetch(`${API_BASE}/api/rag/${encodeURIComponent(ragId)}`, {
      method: "GET",
      headers: {
        accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
      signal: controller.signal,
    })
      .then((res) => res.json())
      .then((json) => {
        const name = json?.data?.rag_name;
        const finalName = name ? String(name) : "未命名";
        setRagName(finalName);
        localStorage.setItem("rag_name", finalName);
      })
      .catch(() => setRagName("未命名"));
    return () => controller.abort();
  }, [ragId]);

  /* ===== 任务列表：后端拉取（包含 knowledge_path） ===== */
  const loadTasks = async () => {
    if (!ragId) {
      setTasks([]);
      return;
    }
    const token = (JWT_TOKEN as string) !== "" ? JWT_TOKEN : getCookie("jwt_token");
    setLoadingTasks(true);
    setTaskErr(null);
    try {
      const url = `${API_BASE}/api/rag/${encodeURIComponent(
        ragId
      )}/tasks?page=1&size=${PAGE_SIZE}&memory_type=${activeMemoryType}`;
      const res = await fetch(url, {
        method: "GET",
        headers: {
          accept: "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const json = await res.json();
      if (!res.ok || json?.code !== 200) {
        throw new Error(json?.message || `获取任务失败（${res.status}）`);
      }
      const list = Array.isArray(json?.data?.tasks) ? json.data.tasks : [];
      const mapped: Task[] = list.map((t: any) => ({
        id: String(t?.task_id || ""),
        description: String(t?.task_name || "知识入库任务"),
        files: Array.isArray(t?.file_names) ? t.file_names.map(String) : [],
        uploadTime: fmtDateTime(String(t?.created_at || "")),
        status: ((s: string): TaskStatus => {
          const S = (s || "").toLowerCase();
          if (S === "success" || S === "failed") return S as TaskStatus;
          return "processing";
        })(t?.status),
        /** ★ 新增：谨慎转换，避免把 undefined 变成 "undefined" */
        knowledgePath: typeof t?.knowledge_path === "string" ? t.knowledge_path : "",
      }));
      setTasks(mapped);
    } catch (e: any) {
      setTaskErr(e?.message || "加载失败");
      setTasks([]);
    } finally {
      setLoadingTasks(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, [ragId, activeMemoryType]);

  /* ====== 任务状态轮询（同步 knowledge_path） ====== */
  const statusTextMap: Record<TaskStatus, string> = {
    processing: "任务执行中",
    success: "任务完成",
    failed: "任务失败",
  };
  const statusClassMap: Record<TaskStatus, string> = {
    processing: "is-processing",
    success: "is-success",
    failed: "is-failed",
  };

  const startPollingTask = (taskId: string) => {
    if (!taskId) return;
    if (pollingMapRef.current[taskId]) return;
    pollingMapRef.current[taskId] = true;

    const token = (JWT_TOKEN as string) !== "" ? JWT_TOKEN : getCookie("jwt_token");
    const tick = async () => {
      if (destroyedRef.current || !pollingMapRef.current[taskId]) return;
      try {
        const res = await fetch(`${API_BASE}/api/rag_task/${encodeURIComponent(taskId)}`, {
          method: "GET",
          headers: {
            accept: "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
        const json = await res.json();
        if (res.ok && json?.code === 200) {
          const s = String(json?.data?.status || "").toLowerCase();
          const kpath =
            typeof json?.data?.knowledge_path === "string" ? json.data.knowledge_path : undefined;
          if (s === "success" || s === "failed") {
            pollingMapRef.current[taskId] = false;
          }
          setTasks((prev) =>
            prev.map((t) =>
              t.id === taskId
                ? {
                    ...t,
                    status: (s === "success" || s === "failed" ? s : "processing") as TaskStatus,
                    ...(kpath !== undefined ? { knowledgePath: kpath } : {}),
                  }
                : t
            )
          );
          if (s === "success" || s === "failed") return;
        }
      } catch {
        // 忽略错误
      }
      if (!destroyedRef.current && pollingMapRef.current[taskId]) {
        setTimeout(tick, 5000);
      }
    };
    tick();
  };

  useEffect(() => {
    tasks.forEach((t) => {
      if (t.status === "processing") startPollingTask(t.id);
    });
  }, [tasks]);

  /* ====== 文件列表：按 memory_type 拉取（弹窗） ====== */
  const fetchServerFiles = async (page = 1, memoryType: MemoryType = modalMemoryType) => {
    const token = (JWT_TOKEN as string) !== "" ? JWT_TOKEN : getCookie("jwt_token");
    setLoadingFiles(true);
    setFileErr(null);
    try {
      const url = `${API_BASE}/api/file-system/files?page=${page}&size=${PAGE_SIZE}&memory_type=${encodeURIComponent(
        memoryType
      )}`;
      const res = await fetch(url, {
        method: "GET",
        headers: {
          accept: "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const json = await res.json();
      if (!res.ok || json?.code !== 200) {
        throw new Error(json?.message || `请求失败 (${res.status})`);
      }
      const files = Array.isArray(json?.data?.files) ? json.data.files : [];
      const pagination = json?.data?.pagination || {};
      const uiRows = files.map((f: any) => ({
        id: String(f?.file_id || ""),
        name: String(f?.file_name || ""),
        type: String(f?.file_type || f?.file_extension || ""),
        uploadTime: fmtDateTime(String(f?.created_at || "")),
      }));
      setServerFiles(uiRows);
      setServerPage(Number(pagination?.page) || page);
      setServerTotalPages(Number(pagination?.pages) || 1);
    } catch (e: any) {
      setFileErr(e?.message || "加载失败");
      setServerFiles([]);
      setServerPage(1);
      setServerTotalPages(1);
    } finally {
      setLoadingFiles(false);
    }
  };

  const shownFiles = useMemo(() => {
    const nameQ = fileNameFilter.trim().toLowerCase();
    return serverFiles.filter((f) => {
      const matchName = !nameQ || f.name.toLowerCase().includes(nameQ);
      const matchType = dataTypeFilter === "全部" || f.type === dataTypeFilter;
      return matchName && matchType;
    });
  }, [serverFiles, fileNameFilter, dataTypeFilter]);

  const toggleSelect = (row: { id: string; name: string }, checked: boolean) => {
    setSelectedMap((prev) => ({ ...prev, [row.id]: checked }));
    setSelectedMetaMap((prev) => {
      const next = { ...prev };
      if (checked) next[row.id] = { name: (row as any).name };
      else delete next[row.id];
      return next;
    });
  };
  const selectedCount = useMemo(
    () => Object.values(selectedMap).filter(Boolean).length,
    [selectedMap]
  );
  const selectedNames = useMemo(
    () =>
      Object.keys(selectedMap)
        .filter((id) => selectedMap[id])
        .map((id) => selectedMetaMap[id]?.name || "(未知文件)"),
    [selectedMap, selectedMetaMap]
  );
  const selectedIds = useMemo(
    () => Object.keys(selectedMap).filter((id) => selectedMap[id]),
    [selectedMap]
  );

  const closeModal = () => {
    setShowModal(false);
    setIngestInstruction("");
    setFileNameFilter("");
    setDataTypeFilter("全部");
    setSelectedMap({});
    setSelectedMetaMap({});
    setModalInstructionDisabled(false);
    setFileErr(null);
    setServerFiles([]);
    setServerPage(1);
    setServerTotalPages(1);
    setSubmitting(false);
  };

  const confirmIngest = async () => {
    if (selectedIds.length === 0) return;
    if (!ragId) {
      alert("缺少 rag_id，无法注册任务");
      return;
    }
    const token = (JWT_TOKEN as string) !== "" ? JWT_TOKEN : getCookie("jwt_token");
    if (!token) {
      alert("未登录或缺少令牌，无法注册任务");
      return;
    }

    const payload = {
      file_ids: selectedIds,
      memory_type: modalMemoryType,
      register_instruction: modalMemoryType === "kb" ? (ingestInstruction ?? "") : "",
    };

    try {
      setSubmitting(true);
      const res = await fetch(`${API_BASE}/api/rag/${encodeURIComponent(ragId)}/register`, {
        method: "POST",
        headers: {
          accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || json?.code !== 200) {
        throw new Error(json?.message || `注册失败（${res.status}）`);
      }
      const taskId = String(json?.data?.task_id || "");
      alert(json?.message || "注册任务创建成功");

      closeModal();
      await loadTasks();
      if (taskId) startPollingTask(taskId);
    } catch (e: any) {
      alert(e?.message || "注册失败，请稍后重试");
      setSubmitting(false);
    }
  };

  const deleteTask = async (taskId: string) => {
    if (!taskId) return;
    const token = (JWT_TOKEN as string) !== "" ? JWT_TOKEN : getCookie("jwt_token");
    if (!token) {
      alert("未登录或缺少令牌，无法删除任务");
      return;
    }
    try {
      pollingMapRef.current[taskId] = false;

      const res = await fetch(`${API_BASE}/api/rag_task/${encodeURIComponent(taskId)}`, {
        method: "DELETE",
        headers: {
          accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
      const json = await res.json();
      if (!res.ok || json?.code !== 200) {
        throw new Error(json?.message || `删除失败（${res.status}）`);
      }

      if (detail?.task_id === taskId) setDetailOpen(false);

      await loadTasks();
      alert(json?.message || "删除成功");
    } catch (e: any) {
      alert(e?.message || "删除失败，请稍后重试");
    }
  };

  /* 下载知识接口（GET 8005/rag/download_knowledge/{task_id}） */
  const downloadKnowledge = async (taskId: string, taskName?: string, knowledgePath?: string) => {
    // ★ 保护：knowledge_path 为空则不允许下载
    if ((knowledgePath ?? "") === "") {
      alert("任务尚未生成可下载的知识文件。");
      return;
    }

    if (!taskId) return;
    const token = (JWT_TOKEN as string) !== "" ? JWT_TOKEN : getCookie("jwt_token");
    if (!token) {
      alert("未登录或缺少令牌，无法下载");
      return;
    }

    try {
      setDownloading((prev) => ({ ...prev, [taskId]: true }));

      const url = `${API_BASE}/api/rag/download_knowledge/${encodeURIComponent(taskId)}`;
      const res = await fetch(url, {
        method: "GET",
        headers: {
          accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      if (!res.ok) {
        const msg = await res.text().catch(() => "");
        throw new Error(msg || `下载失败（${res.status}）`);
      }

      const blob = await res.blob();
      let filename =
        (() => {
          const cd =
            res.headers.get("Content-Disposition") || res.headers.get("content-disposition");
          if (!cd) return "";
          const m = cd.match(/filename\*?=(?:UTF-8'')?([^;]+)/i);
          if (m) {
            try {
              return decodeURIComponent(m[1].replace(/(^")|("$)/g, ""));
            } catch {
              return m[1].replace(/(^")|("$)/g, "");
            }
          }
          return "";
        })() ||
        `${(taskName || "knowledge").replace(/[\\/:*?"<>|]/g, "_")}-${taskId}.zip`;

      const link = document.createElement("a");
      const objectUrl = URL.createObjectURL(blob);
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      URL.revokeObjectURL(objectUrl);
      document.body.removeChild(link);
    } catch (e: any) {
      alert(e?.message || "下载失败，请稍后重试");
    } finally {
      setDownloading((prev) => ({ ...prev, [taskId]: false }));
    }
  };

  const openPreview = () => {
    if (ragId) localStorage.setItem("rag_id", ragId);
    if (ragName) localStorage.setItem("rag_name", ragName);
    setPreviewOpen(true);
  };
  const closePreview = () => setPreviewOpen(false);

  const openTools = () => setToolsOpen(true);
  const closeTools = () => setToolsOpen(false);

  const renderSimpleToolCard = (
    tool: SimpleTool,
    enabledMap: Record<string, boolean>,
    setEnabledMap: React.Dispatch<React.SetStateAction<Record<string, boolean>>>
  ) => {
    const isEnabled = !!enabledMap[tool.id];
    return (
      <button key={tool.id} className="mcpserver__card" onClick={() => {}}>
        <div className="mcpserver__card-top">
          <div className="mcpserver__card-icon" aria-hidden>
            {tool.icon}
          </div>
          <div className="mcpserver__card-title">{tool.title}</div>
        </div>
        <div className="mcpserver__card-tag">{tool.tag}</div>
        <p className="mcpserver__card-desc">{tool.desc}</p>
        <div className="mcpserver__card-meta mcpserver__status">
          <span className="mcpserver__status-left">{isEnabled ? "已启用" : "未启用"}</span>
          <button
            className={`mcpserver__enable-btn ${isEnabled ? "cancel" : "primary"}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setEnabledMap((prev) => ({ ...prev, [tool.id]: !isEnabled }));
            }}
          >
            {isEnabled ? "取消启用" : "启用"}
          </button>
        </div>
      </button>
    );
  };

  const filteredTasks = useMemo(() => {
    const q = query.trim();
    if (!q) return tasks;
    return tasks.filter(
      (t) =>
        t.description.includes(q) ||
        t.files.join("; ").includes(q) ||
        t.uploadTime.includes(q)
    );
  }, [query, tasks]);

  /* 打开详情：顺手把 knowledge_path 同步到行 */
  const openDetailById = async (taskId: string) => {
    if (!taskId) return;
    const token = (JWT_TOKEN as string) !== "" ? JWT_TOKEN : getCookie("jwt_token");
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailErr(null);
    setDetail(null);
    try {
      const res = await fetch(`${API_BASE}/api/rag_task/${encodeURIComponent(taskId)}`, {
        method: "GET",
        headers: { accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      const json = await res.json();
      if (!res.ok || json?.code !== 200)
        throw new Error(json?.message || `获取详情失败（${res.status}）`);
      const d: TaskDetail = json.data;
      setDetail(d);
      // ★ 同步 knowledge_path 回到列表
      const kpath = typeof d?.knowledge_path === "string" ? d.knowledge_path : undefined;
      if (kpath !== undefined) {
        setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, knowledgePath: kpath } : t)));
      }
    } catch (e: any) {
      setDetailErr(e?.message || "加载失败");
    } finally {
      setDetailLoading(false);
    }
  };
  const closeDetail = () => {
    setDetailOpen(false);
    setDetailErr(null);
    setDetail(null);
  };

  const MetaLikeContent = (
    <>
      <div className="mm-table mm-table--scroll">
        <div className="mm-thead">
          <div className="mm-th col-task">任务名称</div>
          <div className="mm-th col-files">文件名称</div>
          <div className="mm-th col-time">上传时间</div>
          <div className="mm-th col-status">任务状态</div>
          <div className="mm-th col-actions">操作</div>
        </div>

        <div className="mm-tbody">
          {loadingTasks ? (
            <div className="mm-empty">加载中…</div>
          ) : taskErr ? (
            <div className="mm-empty">加载失败：{taskErr}</div>
          ) : filteredTasks.length === 0 ? (
            <div className="mm-empty">暂无数据</div>
          ) : (
            filteredTasks.map((t) => {
              const disabledByKnowledge = (t.knowledgePath ?? "") === ""; // ★ 关键：knowledge_path 为空禁用
              const isDownloading = !!downloading[t.id];
              return (
                <div className="mm-tr" key={t.id}>
                  <div className="mm-td col-task" title={t.description}>
                    {t.description}
                  </div>
                  <div className="mm-td col-files" title={t.files.join("; ")}>
                    {t.files.join("; ")}
                  </div>
                  <div className="mm-td col-time">{t.uploadTime}</div>
                  <div className="mm-td col-status">
                    <span className={`mm-status-badge ${statusClassMap[t.status]}`}>
                      {statusTextMap[t.status]}
                    </span>
                  </div>
                  <div className="mm-td col-actions">
                    <button className="mm-link-btn" onClick={() => openDetailById(t.id)}>查看</button>
                    <button
                      className="mm-link-btn"
                      onClick={() => downloadKnowledge(t.id, t.description, t.knowledgePath)}
                      disabled={disabledByKnowledge || isDownloading}
                      title={
                        disabledByKnowledge
                          ? "暂不可下载（knowledge_path 为空）"
                          : isDownloading
                          ? "下载中…"
                          : "下载"
                      }
                    >
                      {isDownloading ? "下载中…" : "下载"}
                    </button>
                    <button className="mm-link-btn danger" onClick={() => deleteTask(t.id)}>
                      删除
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* 入库弹框 */}
      {showModal && (
        <div className="mm-modal-overlay" role="dialog" aria-modal="true">
          <div className="mm-modal">
            <div className="mm-modal-header">
              <h3 className="mm-modal-title">创建任务</h3>
              <button className="mm-modal-close" aria-label="关闭" onClick={closeModal}>
                ×
              </button>
            </div>

            <div className="mm-modal-body">
              <div className="mm-filter-row">
                <button
                  className="mm-link-btn"
                  title="查看指令详情"
                  aria-label="查看指令详情"
                  onClick={() => setShowInstructionModal(true)}
                >
                  查看指令详情
                </button>
              </div>

              <div className="mm-filter-row">
                <button
                  className="mm-link-btn"
                  title="查看Agent配置"
                  aria-label="查看Agent配置"
                  onClick={() => setShowAgentConfigModal(true)}
                >
                  知识工程Agent配置
                </button>
              </div>

              <div className="mm-filter-row">
                <div className="mm-field">
                  <label className="mm-label" htmlFor="file-name">文件名称</label>
                  <input
                    id="file-name"
                    className="mm-input"
                    placeholder="按文件名过滤（当前页）"
                    value={fileNameFilter}
                    onChange={(e) => setFileNameFilter(e.target.value)}
                  />
                </div>

                <div className="mm-field">
                  <label className="mm-label" htmlFor="data-type">文件类型</label>
                  <select
                    id="data-type"
                    className="mm-select"
                    value={dataTypeFilter}
                    onChange={(e) => setDataTypeFilter(e.target.value)}
                  >
                    <option value="全部">全部</option>
                    {Array.from(new Set(serverFiles.map(f => f.type))).filter(Boolean).map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <span className="mm-selected-hint" aria-live="polite">
                  已选 {selectedCount} 个文件
                </span>
              </div>

              <div className="mm-table mm-table--compact">
                <div className="mm-thead">
                  <div className="mm-th col-name">文件名</div>
                  <div className="mm-th col-type">文件类型</div>
                  <div className="mm-th col-time">上传时间</div>
                  <div className="mm-th col-select">选择</div>
                </div>

                <div className="mm-tbody">
                  {loadingFiles ? (
                    <div className="mm-empty">加载中…</div>
                  ) : fileErr ? (
                    <div className="mm-empty">加载失败：{fileErr}</div>
                  ) : shownFiles.length === 0 ? (
                    <div className="mm-empty">未找到匹配文件</div>
                  ) : (
                    shownFiles.map((f) => (
                      <div className="mm-tr" key={f.id}>
                        <div className="mm-td col-name" title={f.name}>{f.name}</div>
                        <div className="mm-td col-type">{f.type}</div>
                        <div className="mm-td col-time">{f.uploadTime}</div>
                        <div className="mm-td col-select">
                          <input
                            type="checkbox"
                            checked={!!selectedMap[f.id]}
                            onChange={(e) => toggleSelect(f, e.target.checked)}
                            aria-label={`选择 ${f.name}`}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="mm-pagination">
                <button
                  className="mm-link-btn"
                  onClick={() => fetchServerFiles(Math.max(1, serverPage - 1), modalMemoryType)}
                  disabled={serverPage <= 1 || loadingFiles}
                >
                  上一页
                </button>
                <span className="mm-page-info">{serverPage} / {serverTotalPages}</span>
                <button
                  className="mm-link-btn"
                  onClick={() => fetchServerFiles(Math.min(serverTotalPages, serverPage + 1), modalMemoryType)}
                  disabled={serverPage >= serverTotalPages || loadingFiles}
                >
                  下一页
                </button>
              </div>
            </div>

            <div className="mm-modal-footer">
              <button className="mm-link-btn" onClick={closeModal} disabled={submitting}>
                取消
              </button>
              <button
                className="mm-create-btn"
                onClick={confirmIngest}
                disabled={selectedCount === 0 || submitting}
                title={selectedCount === 0 ? "请至少选择一个文件" : ""}
              >
                {submitting ? "提交中…" : "确认创建"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showInstructionModal && (
        <div className="mm-modal-overlay" role="dialog" aria-modal="true">
          <div className="mm-modal mm-modal--instruction">
            <div className="mm-modal-header">
              <h3 className="mm-modal-title">指令详情</h3>
              <button
                className="mm-modal-close"
                aria-label="关闭"
                onClick={() => setShowInstructionModal(false)}
              >
                ×
              </button>
            </div>
            <div className="mm-modal-body mm-modal-body--instruction">
              <div className="mm-instruction-content">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{fixedInstruction}</ReactMarkdown>
              </div>
            </div>
            <div className="mm-modal-footer">
              <button
                className="mm-create-btn"
                onClick={() => setShowInstructionModal(false)}
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}

      {showAgentConfigModal && (
        <div className="mm-modal-overlay" role="dialog" aria-modal="true">
          <div className="mm-modal mm-modal--instruction">
            <div className="mm-modal-header">
              <h3 className="mm-modal-title">Agent 配置</h3>
              <button
                className="mm-modal-close"
                aria-label="关闭"
                onClick={() => setShowAgentConfigModal(false)}
              >
                ×
              </button>
            </div>
            <div className="mm-modal-body mm-modal-body--instruction">
              <textarea
                className="mm-textarea mm-textarea--scroll"
                value={agentConfig}
                onChange={(e) => setAgentConfig(e.target.value)}
                aria-label="Agent 配置内容"
              />
            </div>
            <div className="mm-modal-footer">
              <button
                className="mm-create-btn"
                onClick={() => setShowAgentConfigModal(false)}
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}

    </>
  );

  return (
    <div className="mm-root">
      <div className="mm-topbar">
        <div className="mm-left">
          <h1 className="mm-title">{ragName}</h1>
          <span className="mm-count">
            任务数：<strong>{tasks.length}</strong>
          </span>
        </div>

        <div className="mm-actions">
          <div className="mm-search">
            <SearchIcon className="mm-search-icon" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="mm-search-input"
              placeholder="任务查询"
              aria-label="任务查询"
            />
          </div>

          <button
            className="mm-create-btn"
            onClick={() => {
              const memType: MemoryType = activeMemoryType;
              setModalMemoryType(memType);
              if (memType === "kb") {
                setIngestInstruction(fixedInstruction);
                setModalInstructionDisabled(true);
              } else {
                setIngestInstruction("");
                setModalInstructionDisabled(true);
              }
              setShowModal(true);
              setServerPage(1);
              fetchServerFiles(1, memType);
            }}
          >
            <SparkIcon className="mm-spark" />
            创建任务
          </button>
        </div>
      </div>

      <div className="mm-section-bar"></div>

      <div className="mm-content">{MetaLikeContent}</div>

      {previewOpen && (
        <div className="mm-modal-overlay" role="dialog" aria-modal="true">
          <div className="mm-modal mm-modal--wide">
            <div className="mm-modal-header">
              <h3 className="mm-modal-title">
                {activeTab === "graph" ? "知识图谱 · 可视化预览" : "增强元数据 · 可视化预览"}
              </h3>
              <button className="mm-modal-close" aria-label="关闭" onClick={() => setPreviewOpen(false)}>
                ×
              </button>
            </div>
            <div className="mm-modal-body">
              {activeTab === "graph"
                ? <KnowledgeGraphPanel ragId={ragId} />
                : <MetaDataPanel ragId={ragId} />}
            </div>
            <div className="mm-modal-footer">
              <button className="mm-create-btn mm-preview-close" onClick={() => setPreviewOpen(false)}>
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {toolsOpen && (
        <div className="mm-modal-overlay" role="dialog" aria-modal="true">
          <div className="mm-modal mm-modal--tools">
            <div className="mm-modal-header">
              <h3 className="mm-modal-title">工具配置</h3>
              <button className="mm-modal-close" aria-label="关闭" onClick={() => setToolsOpen(false)}>
                ×
              </button>
            </div>

            <div className="mm-modal-body mm-tools-body">
              <div className="mm-toggle mm-tools-toggle" role="tablist" aria-label="工具类型">
                <button
                  role="tab"
                  aria-selected={toolTab === "platform"}
                  className={`mm-toggle-btn ${toolTab === "platform" ? "is-active" : ""}`}
                  onClick={() => setToolTab("platform")}
                >
                  平台工具
                </button>
                <button
                  role="tab"
                  aria-selected={toolTab === "mcp"}
                  className={`mm-toggle-btn ${toolTab === "mcp" ? "is-active" : ""}`}
                  onClick={() => setToolTab("mcp")}
                >
                  MCP 工具
                </button>
                <button
                  role="tab"
                  aria-selected={toolTab === "a2a"}
                  className={`mm-toggle-btn ${toolTab === "a2a" ? "is-active" : ""}`}
                  onClick={() => setToolTab("a2a")}
                >
                  A2A 工具
                </button>
              </div>

              <div className="mm-search mm-config-search">
                <SearchIcon className="mm-search-icon" />
                <input
                  className="mm-search-input"
                  placeholder={`搜索${toolTab === "platform" ? "平台" : toolTab === "mcp" ? "MCP" : "A2A"}工具`}
                  value={toolQuery}
                  onChange={(e) => setToolQuery(e.target.value)}
                  aria-label="搜索工具"
                />
              </div>

              <div className="mm-tools-content">
                {toolTab === "mcp" && (
                  <MCPServer
                    embedded
                    hideSearchbar
                    query={toolQuery}
                    showAddCard
                    enabledIds={Object.keys(enabledMCP).filter((id) => enabledMCP[id])}
                    onToggleEnable={(id, next) => {
                      setEnabledMCP((prev) => ({ ...prev, [id]: next }));
                    }}
                    onSelect={(item) => {
                      console.log("选中 MCP 工具：", item);
                    }}
                    onAddCustom={() => {
                      setToolsOpen(false);
                      navigate("/mcp");
                    }}
                  />
                )}

                {toolTab === "platform" && (
                  <div className="mm-tools-grid">
                    {PLATFORM_TOOLS
                      .filter(t => {
                        const q = toolQuery.trim().toLowerCase();
                        return !q || (t.title + " " + t.desc + " " + t.tag).toLowerCase().includes(q);
                      })
                      .map(t => renderSimpleToolCard(t, enabledPlatform, setEnabledPlatform))}
                  </div>
                )}

                {toolTab === "a2a" && (
                  <div className="mm-tools-grid">
                    {A2A_TOOLS
                      .filter(t => {
                        const q = toolQuery.trim().toLowerCase();
                        return !q || (t.title + " " + t.desc + " " + t.tag).toLowerCase().includes(q);
                      })
                      .map(t => renderSimpleToolCard(t, enabledA2A, setEnabledA2A))}
                  </div>
                )}
              </div>
            </div>

            <div className="mm-modal-footer">
              <button className="mm-create-btn" onClick={closeTools}>完成</button>
            </div>
          </div>
        </div>
      )}

      {detailOpen && (
        <div className="mm-modal-overlay" role="dialog" aria-modal="true">
          <div className="mm-modal mm-modal--wide">
            <div className="mm-modal-header">
              <h3 className="mm-modal-title">任务详情</h3>
              <button className="mm-modal-close" aria-label="关闭" onClick={closeDetail}>×</button>
            </div>

            <div className="mm-modal-body as-detail">
              {detailLoading ? (
                <div className="mm-empty">加载中…</div>
              ) : detailErr ? (
                <div className="mm-empty">加载失败：{detailErr}</div>
              ) : !detail ? (
                <div className="mm-empty">暂无数据</div>
              ) : (
                <div className="mm-task-view">
                  <div className="mm-task-header">
                    <div className="mm-task-title" title={detail.task_name}>
                      {detail.task_name}
                    </div>
                    <div className="mm-task-meta">
                      <span
                        className={`mm-status-badge ${
                          detail.status === "success"
                            ? "is-success"
                            : detail.status === "failed"
                            ? "is-failed"
                            : "is-processing"
                        }`}
                      >
                        {detail.status === "success"
                          ? "任务完成"
                          : detail.status === "failed"
                          ? "任务失败"
                          : "任务执行中"}
                      </span>
                    </div>
                  </div>

                  <div className="mm-task-grid">
                    <div className="mm-card mm-card--dense">
                      <div className="mm-card-title">任务信息</div>

                      <div className="mm-subtitle mm-subtitle--tight">文件名称</div>

                      {detail.file_names?.length ? (
                        <ul className="mm-file-list mm-file-list--scroll" role="list" aria-label="文件名称">
                          {detail.file_names.map((n, i) => (
                            <li key={i} className="mm-file-item" title={n}>
                              <span className="mm-file-name">{n}</span>
                              <span className="mm-file-type">{guessFileType(n)}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="mm-empty slim">无</div>
                      )}

                      <div className="mm-subtitle mm-subtitle--tight">创建时间</div>
                      <input
                        className="mm-input mm-input--tight"
                        readOnly
                        value={fmtDateTime(detail.created_at) || ""}
                        aria-label="创建时间"
                      />
                    </div>

                    <div className="mm-card mm-card--instr mm-card--dense">
                      <div className="mm-card-title">任务执行情况</div>
                      <textarea
                        className="mm-textarea mm-textarea--scroll"
                        readOnly
                        value={
                          detail.status === "success"
                            ? "向知识工程Agent提交知识提取任务 —— 已完成。\n" +
                              "知识工程Agent创建初始逻辑计划如下：\n" +
                              "ReadPDFDocument -> LLMQuery -> Sink\n" +
                              "知识工程Agent读取优化指令库中的优化指令：【模型替换】【Cascade过滤】【任务分解】【Prompt优化】【文档压缩】【文档分片】【算子融合】…\n" +
                              "流水线优化中，正在从指令库中选取优化指令…\n" +
                              "正在优化…\n" +
                              "优化后的逻辑计划如下：\n" +
                              "ReadPDFDocument -> ParsePDFDocument -> DocumentChunk -> LLMQuery -> Sink\n" +
                              "知识工程Agent正在将作业提交给数据处理引擎…\n" +
                              "数据处理引擎作业已运行结束…\n" +
                              "任务执行成功"
                            : detail.status === "failed"
                            ? "向知识工程Agent提交知识提取任务 —— 已完成。\n" +
                                  "知识工程Agent创建初始逻辑计划如下：\n" +
                                  "ReadPDFDocument -> LLMQuery -> Sink\n" +
                                  "知识工程Agent读取优化指令库中的优化指令：【模型替换】【Cascade过滤】【任务分解】【Prompt优化】【文档压缩】【文档分片】【算子融合】…\n" +
                                  "流水线优化中，正在从指令库中选取优化指令…\n" +
                                  "正在优化…\n" +
                                  "优化后的逻辑计划如下：\n" +
                                  "ReadPDFDocument -> ParsePDFDocument -> DocumentChunk -> LLMQuery -> Sink\n" +
                                  "知识工程Agent正在将作业提交给数据处理引擎…\n" +
                                  "数据处理引擎作业已运行结束…\n" +
                                  "任务执行失败"
                            : "向知识工程Agent提交知识提取任务 —— 已完成。\n" +
                                  "知识工程Agent创建初始逻辑计划如下：\n" +
                                  "ReadPDFDocument -> LLMQuery -> Sink\n" +
                                  "知识工程Agent读取优化指令库中的优化指令：【模型替换】【Cascade过滤】【任务分解】【Prompt优化】【文档压缩】【文档分片】【算子融合】…\n" +
                                  "流水线优化中，正在从指令库中选取优化指令…\n" +
                                  "正在优化…\n" +
                                  "优化后的逻辑计划如下：\n" +
                                  "ReadPDFDocument -> ParsePDFDocument -> DocumentChunk -> LLMQuery -> Sink\n" +
                                  "知识工程Agent正在将作业提交给数据处理引擎…\n" +
                                  "数据处理引擎正在执行作业…"
                        }
                        placeholder="（无）"
                        aria-label="任务执行情况"
                      />
                    </div>
                  </div>

                  <div className="mm-card">
                    <div className="mm-card-header">
                      <div className="mm-card-title">任务详情</div>
                    </div>
                    <div className="mm-detail-statusline">
                      <span
                        className={`mm-status-badge ${
                          detail.status === "success"
                            ? "is-success"
                            : detail.status === "failed"
                            ? "is-failed"
                            : "is-processing"
                        }`}
                      >
                        {detail.status === "success"
                          ? "成功"
                          : detail.status === "failed"
                          ? "失败"
                          : "任务执行中"}
                      </span>
                    </div>
                    <div
                      className="mm-pre mm-pre--md"
                      dangerouslySetInnerHTML={{
                        __html:
                          (detail.task_detail && detail.task_detail.trim()
                            ? detail.task_detail
                            : "<p>无</p>") +
                          (detail.status === "failed" && detail.failed_reason
                            ? `<p>失败原因：${detail.failed_reason}</p>`
                            : ""),
                      }}
                    />
                    {/*<div*/}
                    {/*  className="mm-pre mm-pre--md"*/}
                    {/*  dangerouslySetInnerHTML={{*/}
                    {/*    __html: TABLE_HTML,*/}
                    {/*  }}*/}
                    {/*/>*/}
                  </div>
                </div>
              )}
            </div>

            <div className="mm-modal-footer">
              <button className="mm-create-btn" onClick={closeDetail}>返回</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MemoryEditor;