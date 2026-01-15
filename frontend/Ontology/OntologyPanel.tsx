import React, { useMemo, useRef, useState, useEffect } from "react";
import { IconBrain } from "../Icons/Icons";
import { useNavigate } from "react-router-dom";
import {API_BASE, JWT_TOKEN} from "../Constants";
import Visualizer from "./OntologyVisual";
import "./OntologyPanel.css";

const IconPlane = ({ size = 18 }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path d="M3 12l18-8-6 18-3-7-7-3Z" stroke="currentColor" strokeLinejoin="round" />
  </svg>
);

const IconSearch = ({ size = 18 }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none">
    <circle cx="11" cy="11" r="6" stroke="currentColor" strokeWidth="1.6" />
    <path d="M16 16l4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

/** 下拉模型（目前只有一个，抽出来便于后续扩展） */
const models = [{ label: "Qwen2.5–32B", value: "qwen2.5-32b" }];

/* 将任务项的 UI 结构定义成类型，便于状态管理 */
type UITask = { id: string; description: string; time: string };

const toYYMMDDHHmmss = (s: string): string => {
  try {
    const [dPart, tPartAll] = s.split("T");
    const [y, m, d] = dPart.split("-").map((v) => parseInt(v, 10));
    const [hh = "00", mm = "00", ssRaw = "00"] = (tPartAll || "").split(":");
    const ss = (ssRaw || "00").split(".")[0];
    const yy = String(y % 100).padStart(2, "0");
    return `${yy}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")} ${hh.padStart(2, "0")}:${mm.padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  } catch {
    return s;
  }
};

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
  const match = document.cookie.match(new RegExp('(?:^|; )' + escaped + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

const OntologyEditor: React.FC = () => {
  const [query, setQuery] = useState("");
  const [model, setModel] = useState(models[0].value);
  const [output, setOutput] = useState("等待执行输出。");
  const [emptyHint, setEmptyHint] = useState(
    "暂无本体，请点击“新建本体”，创建你的业务知识本体吧！"
  );
  const [deepThinkOn, setDeepThinkOn] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addMode, setAddMode] = useState<"upload" | "prompt" | "er">("upload");
  const [selectedFileName, setSelectedFileName] = useState("");
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [promptText, setPromptText] = useState("");
  const [erInstruction, setErInstruction] = useState("");
  const [erDbAddress, setErDbAddress] = useState("");
  const [erDbUser, setErDbUser] = useState("");
  const [erDbPassword, setErDbPassword] = useState("");
  const [erShowPassword, setErShowPassword] = useState(false);

  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  const [metaSearchInput, setMetaSearchInput] = useState("");
  const [metaSearchKeyword, setMetaSearchKeyword] = useState("");
  const [kgSearchInput, setKgSearchInput] = useState("");
  const [kgSearchKeyword, setKgSearchKeyword] = useState("");
  const [selectedMetaTaskIds, setSelectedMetaTaskIds] = useState<string[]>([]);
  const [selectedKgTaskIds, setSelectedKgTaskIds] = useState<string[]>([]);

  /* 新增：用状态存储从接口拉取到的任务（替代原固定常量） */
  const [metadataTasks, setMetadataTasks] = useState<UITask[]>([]);
  const [kgTasks, setKgTasks] = useState<UITask[]>([]);
  /* 新增：实际文件对象 */
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  /* 新增：显示配置中的 task_ids 与 owl_file_path */
  const [displayTaskIds, setDisplayTaskIds] = useState<string[]>([]);
  const [owlFilePath, setOwlFilePath] = useState<string>("");

  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();

  const clearModalInputs = () => {
    setSelectedFileName("");
    setSelectedFile(null);
    setIsDraggingFile(false);
    setPromptText("");
    setErInstruction("");
    setErDbAddress("");
    setErDbUser("");
    setErDbPassword("");
    setErShowPassword(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const resetConfigModalState = () => {
    setMetaSearchInput("");
    setMetaSearchKeyword("");
    setKgSearchInput("");
    setKgSearchKeyword("");
    setSelectedMetaTaskIds([]);
    setSelectedKgTaskIds([]);
  };

  const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
  if (!token) {
    throw new Error('未找到 jwt_token，鉴权失败');
  }

  const currentModelName = useMemo(
    () => models.find((m) => m.value === model)?.label ?? "",
    [model]
  );

  const filteredMetadataTasks = useMemo(() => {
    const kw = metaSearchKeyword.trim().toLowerCase();
    if (!kw) return metadataTasks;
    return metadataTasks.filter((task) =>
      task.description.toLowerCase().includes(kw)
    );
  }, [metaSearchKeyword, metadataTasks]);

  const filteredKgTasks = useMemo(() => {
    const kw = kgSearchKeyword.trim().toLowerCase();
    if (!kw) return kgTasks;
    return kgTasks.filter((task) =>
      task.description.toLowerCase().includes(kw)
    );
  }, [kgSearchKeyword, kgTasks]);

  const handleCreate = () => {
    // 演示：仅切换空态文案
    setEmptyHint("已创建空白本体，开始添加概念与关系吧～");
    clearModalInputs();
    setIsAddModalOpen(true);
    setAddMode("upload");
  };

  const handleConfig = () => {
    resetConfigModalState();
    setIsConfigModalOpen(true);
    setOutput("已打开“元数据/知识显示配置”（示意）。");
  };

  /* 新增：当页面进入时拉取本体状态 */
  useEffect(() => {
    let aborted = false;
    const headers: HeadersInit = {
      accept: "application/json",
      Authorization: `Bearer ${token}`,
    };
    const url = `${API_BASE}/api/v1/ontology/display-config`;
    (async () => {
      try {
        const res = await fetch(url, { headers });
        const json = await res.json();
        if (aborted) return;
        const owlPath = json?.data?.owl_file_path ?? "";
        const taskIds = Array.isArray(json?.data?.task_ids) ? json.data.task_ids : [];
        if (!owlPath) {
          setEmptyHint("暂无本体，请点击“新建本体”，创建你的业务知识本体吧！");
        } else if (taskIds.length === 0) {
          setEmptyHint("已有本体，暂无绑定知识");
        } else {
          setEmptyHint("已有本体，已绑定知识");
        }
        /* 新增：同步写入显示配置 */
        setOwlFilePath(owlPath);
        setDisplayTaskIds(taskIds);
      } catch {
        // 保持默认文案
      }
    })();
    return () => {
      aborted = true;
    };
  }, [API_BASE, token]);

  /* 新增：当配置弹框打开时，按要求串行/并行拉取 rag_id 与任务列表 */
  useEffect(() => {
    if (!isConfigModalOpen) return;

    let aborted = false;
    const headers: HeadersInit = {
      accept: "application/json",
      Authorization: `Bearer ${token}`,
    };

    const fetchRagId = async (): Promise<string | null> => {
      try {
        const url = `${API_BASE}/api/rag/list?page=1&size=10`;
        const res = await fetch(url, { headers });
        const json = await res.json();
        const ragId: string | undefined =
          json?.data?.data && Array.isArray(json.data.data) && json.data.data[0]?.rag_id;
        return ragId ?? null;
      } catch {
        return null;
      }
    };

    const fetchTasksByType = async (ragId: string, memoryType: "metadata" | "kb"): Promise<UITask[]> => {
      try {
        const url = `${API_BASE}/api/rag/${ragId}/tasks?page=1&size=10&memory_type=${memoryType}`;
        const res = await fetch(url, { headers });
        const json = await res.json();
        const list: any[] = json?.data?.tasks || [];
        return list.map((t) => ({
          id: t?.task_id || "",
          description: t?.task_name || "",
          time: toYYMMDDHHmmss(t?.created_at || ""),
        }));
      } catch {
        return [];
      }
    };

    /* 新增：打开弹框时再次拉取显示配置，确保勾选状态与后端一致 */
    const fetchDisplayConfig = async (): Promise<{ owlPath: string; taskIds: string[] }> => {
      try {
        const url = `${API_BASE}/api/v1/ontology/display-config`;
        const res = await fetch(url, { headers });
        const json = await res.json();
        const owlPath = json?.data?.owl_file_path ?? "";
        const taskIds = Array.isArray(json?.data?.task_ids) ? json.data.task_ids : [];
        return { owlPath, taskIds };
      } catch {
        return { owlPath: "", taskIds: [] };
      }
    };

    (async () => {
      const [cfg, ragId] = await Promise.all([fetchDisplayConfig(), fetchRagId()]);
      if (aborted) return;

      /* 同步最新显示配置 */
      setOwlFilePath(cfg.owlPath);
      setDisplayTaskIds(cfg.taskIds);

      if (!ragId) {
        setMetadataTasks([]);
        setKgTasks([]);
        /* 没有任务也要清空选中 */
        setSelectedMetaTaskIds([]);
        setSelectedKgTaskIds([]);
        return;
      }

      const [meta, kb] = await Promise.all([
        fetchTasksByType(ragId, "metadata"),
        fetchTasksByType(ragId, "kb"),
      ]);
      if (aborted) return;

      setMetadataTasks(meta);
      setKgTasks(kb);

      /* 新增：根据 display-config.task_ids 预勾选 */
      const preSelectedMeta = meta.filter(t => cfg.taskIds.includes(t.id)).map(t => t.id);
      const preSelectedKg = kb.filter(t => cfg.taskIds.includes(t.id)).map(t => t.id);
      setSelectedMetaTaskIds(preSelectedMeta);
      setSelectedKgTaskIds(preSelectedKg);
    })();

    return () => {
      aborted = true;
    };
  }, [isConfigModalOpen, API_BASE, token]);

  const handleRefresh = () => {
    setOutput("已刷新当前本体视图。");
  };

  const handleDownload = async () => {
    if (!owlFilePath) {
      alert("暂无本体文件，无法下载！");
      return;
    }
    try {
      setOutput("开始打包并下载当前本体……");
      const headers: HeadersInit = {
        accept: "application/json",
        Authorization: `Bearer ${token}`,
      };
      const url = `${API_BASE}/api/v1/ontology/download?owl_file_path=${encodeURIComponent(owlFilePath)}`;
      const res = await fetch(url, { headers, method: "GET" });
      if (!res.ok) {
        try {
          const j = await res.json();
          alert(j?.message || "下载失败");
        } catch {
          alert("下载失败");
        }
        return;
      }
      const blob = await res.blob();
      const fileName = (owlFilePath.split("/").pop() || "ontology.owl");
      const a = document.createElement("a");
      const href = URL.createObjectURL(blob);
      a.href = href;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(href);
    } catch {
      alert("下载失败");
    }
  };

  const runDeepThink = () => {
    setDeepThinkOn((prev) => {
      const next = !prev;
      setOutput(next ? `使用「${currentModelName}」深度思考中……（示意）` : "已关闭深度思考。");
      return next;
    });
  };

  const onSend = () => {
    const q = query.trim();
    if (!q) {
      setOutput("请输入要查询的业务知识或数据。");
      inputRef.current?.focus();
      return;
    }
    setOutput(`【查询】${q}\n【模型】${currentModelName}\n（示意输出）`);
  };

  const handleAddCancel = () => {
    clearModalInputs();
    setIsAddModalOpen(false);
  };

  const handleAddConfirm = async () => {
    if (addMode === "upload" && selectedFile) {
      try {
        const form = new FormData();
        form.append("file", selectedFile);
        const headers: HeadersInit = {
          accept: "application/json",
          Authorization: `Bearer ${token}`,
        };
        const res = await fetch(`${API_BASE}/api/v1/ontology/upload`, {
          method: "POST",
          headers,
          body: form,
        });
        const json = await res.json();
        alert(json?.message || "");
        if (json?.code === 200) {
          setEmptyHint("已有本体，暂无绑定知识");
          clearModalInputs();
          setIsAddModalOpen(false);
        }
      } catch {
        alert("上传失败");
      }
      return;
    }
    // 选中“提示词生成”或“E-R图生成”时，“确认”无事发生
  };

  const handleDropZoneClick = () => {
    fileInputRef.current?.click();
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDraggingFile(false);
    const file = event.dataTransfer.files && event.dataTransfer.files[0];
    if (file) {
      setSelectedFileName(file.name);
      setSelectedFile(file);
    }
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isDraggingFile) {
      setIsDraggingFile(true);
    }
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDraggingFile(false);
  };

  const handlePromptGenerate = () => {
    const desc = promptText.trim();
    if (!desc) {
      setOutput("请输入本体描述指令。");
      return;
    }
    setOutput(`根据本体描述生成本体中……（示意）\n【描述】${desc}`);
  };

  const handlePromptDownload = () => {
    setOutput("开始下载本体生成结果（示意）。");
  };

  const handleErGenerate = () => {
    const instr = erInstruction.trim();
    if (!instr) {
      setOutput("请输入提取指令。");
      return;
    }
    setOutput(`根据 E-R 图提取本体中……（示意）\n【指令】${instr}`);
  };

  const handleErDownload = () => {
    setOutput("开始下载基于 E-R 图生成的本体结果（示意）。");
  };

  const handleMetaSearchConfirm = () => {
    setMetaSearchKeyword(metaSearchInput);
  };

  const handleKgSearchConfirm = () => {
    setKgSearchKeyword(kgSearchInput);
  };

  const handleToggleMetaTask = (id: string) => {
    setSelectedMetaTaskIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleToggleKgTask = (id: string) => {
    setSelectedKgTaskIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSelectAllMeta = () => {
    setSelectedMetaTaskIds((prev) =>
      prev.length === metadataTasks.length ? [] : metadataTasks.map((t) => t.id)
    );
  };

  const handleSelectAllKg = () => {
    setSelectedKgTaskIds((prev) =>
      prev.length === kgTasks.length ? [] : kgTasks.map((t) => t.id)
    );
  };

  const handleConfigCancel = () => {
    setIsConfigModalOpen(false);
    resetConfigModalState();
  };

  const handleConfigConfirm = async () => {
    const taskIds = Array.from(new Set([...selectedMetaTaskIds, ...selectedKgTaskIds]));
    try {
      setOutput("正在更新显示配置……");
      const headers: HeadersInit = {
        accept: "application/json",
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      };
      const body = JSON.stringify({
        owl_file_path: owlFilePath,
        task_ids: taskIds,
      });
      const res = await fetch(`${API_BASE}/api/v1/ontology/display-config`, {
        method: "POST",
        headers,
        body,
      });
      let json: any = null;
      try {
        json = await res.json();
      } catch {
        // ignore json parse error
      }
      if (res.ok && (json?.code === 200 || json?.success === true || json?.data)) {
        setDisplayTaskIds(taskIds);
        if (!owlFilePath) {
          setEmptyHint("暂无本体，请点击“新建本体”，创建你的业务知识本体吧！");
        } else if (taskIds.length === 0) {
          setEmptyHint("已有本体，暂无绑定知识");
        } else {
          setEmptyHint("已有本体，已绑定知识");
        }
        setOutput("显示配置已更新。");
      } else {
        const msg = json?.message || "配置更新失败";
        setOutput(msg);
        alert(msg);
      }
    } catch {
      setOutput("配置更新失败");
      alert("配置更新失败");
    } finally {
      setIsConfigModalOpen(false);
      resetConfigModalState();
    }
  };

  const handleFullscreen = () => {
    if (emptyHint === "已有本体，暂无绑定知识") {
      window.open("http://10.50.93.221:5050/static/icbc/er.html", "_blank", "noopener,noreferrer");
    } else if (emptyHint === "已有本体，已绑定知识") {
      window.open("http://10.50.93.221:5050/static/icbc/3in1.html", "_blank", "noopener,noreferrer");
    }
  };

  return (
    <section className="ontology-panel">
      {/* 顶部：标题 + 新建 */}
      <header className="ont-header">
        <h2>本体建模</h2>
        <button className="toggle-btn is-active" onClick={handleCreate}>
          ＋ 新建本体
        </button>
      </header>

      {/* 中部：本体画布/展示区域 */}
      <div className="ont-canvas">
        {/* 右上角操作 */}
        <div className="ont-canvas-top-actions">
          <button className="toggle-btn is-active" onClick={handleFullscreen}>
            ⛶ 全屏
          </button>
          <button className="toggle-btn is-active" onClick={handleConfig}>
            元数据/知识显示配置
          </button>
          <button className="toggle-btn" onClick={handleRefresh} title="刷新">
            <svg className="sb-refresh-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 12a8 8 0 1 1-2.3-5.7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
              <path d="M20 4v4h-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <span>刷新</span>
          </button>
        </div>

        {/* 中间的空态文案/可视化 */}
        <div className="ont-empty">
          {emptyHint === "已有本体，暂无绑定知识" ? (
            <Visualizer visualType="ontology" />
          ) : emptyHint === "已有本体，已绑定知识" ? (
            <Visualizer visualType="3in1" />
          ) : (
            emptyHint
          )}
        </div>

        {/* 右下角下载 */}
        <div className="ont-canvas-bottom-actions">
          <button className="toggle-btn is-active" onClick={handleDownload}>
            下载本体
          </button>
        </div>
      </div>

      {/* 输出框 */}
      <div className="ont-output" aria-live="polite">
        {output}
      </div>

      {/* 底部输入条 */}
      <div className="ont-inputbar">
        <input
          ref={inputRef}
          className="ont-input"
          placeholder="请输入您希望查看的业务知识和数据。"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) onSend();
          }}
        />

        <select
          className="ont-select"
          value={model}
          onChange={(e) => setModel(e.target.value)}
          aria-label="选择模型"
        >
          {models.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>

        <button className={`da-chip-toggle${deepThinkOn ? " is-on" : ""}`} onClick={runDeepThink} aria-pressed={deepThinkOn}>
          <span><IconBrain /></span>
          <span>深度思考</span>
        </button>

        <button className="da-send-button" type="button" aria-label="发送" onClick={onSend}>
          <IconPlane />
        </button>
      </div>

      {isConfigModalOpen && (
        <div className="ont-modal-backdrop">
          <div className="ont-config-modal">
            <div className="ont-config-header">
              <h3 className="ont-config-title">元数据/知识显示配置</h3>
              <button
                type="button"
                className="ont-config-add-link"
                onClick={() => {
                  setIsConfigModalOpen(false);
                  resetConfigModalState();
                  navigate("/manage");
                }}
              >
                新增知识
              </button>
            </div>
            <div className="ont-config-body">
              <div className="ont-config-column">
                <div className="ont-config-column-header">
                  <div className="ont-config-column-title">增强元数据任务</div>
                  <button
                    type="button"
                    className="ont-config-select-all"
                    onClick={handleSelectAllMeta}
                  >
                    全选
                  </button>
                </div>
                <div className="ont-config-search-row">
                  <input
                    className="ont-config-search-input"
                    placeholder="请查找已完成任务"
                    value={metaSearchInput}
                    onChange={(e) => setMetaSearchInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        handleMetaSearchConfirm();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="ont-config-search-icon-btn"
                    onClick={handleMetaSearchConfirm}
                  >
                    <IconSearch size={18} />
                  </button>
                </div>
                <div className="ont-config-table-wrap">
                  <table className="ont-config-table">
                    <thead>
                      <tr>
                        <th>任务描述</th>
                        <th>时间</th>
                        <th>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredMetadataTasks.map((task) => (
                        <tr key={task.id}>
                          <td>{task.description}</td>
                          <td>{task.time}</td>
                          <td className="ont-config-op-cell">
                            <input
                              type="checkbox"
                              checked={selectedMetaTaskIds.includes(task.id)}
                              onChange={() => handleToggleMetaTask(task.id)}
                            />
                          </td>
                        </tr>
                      ))}
                      {filteredMetadataTasks.length === 0 && (
                        <tr>
                          <td colSpan={3} className="ont-config-empty">
                            暂无任务
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="ont-config-column">
                <div className="ont-config-column-header">
                  <div className="ont-config-column-title">知识图谱任务</div>
                  <button
                    type="button"
                    className="ont-config-select-all"
                    onClick={handleSelectAllKg}
                  >
                    全选
                  </button>
                </div>
                <div className="ont-config-search-row">
                  <input
                    className="ont-config-search-input"
                    placeholder="请查找已完成任务"
                    value={kgSearchInput}
                    onChange={(e) => setKgSearchInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        handleKgSearchConfirm();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="ont-config-search-icon-btn"
                    onClick={handleKgSearchConfirm}
                  >
                    <IconSearch size={18} />
                  </button>
                </div>
                <div className="ont-config-table-wrap">
                  <table className="ont-config-table">
                    <thead>
                      <tr>
                        <th>任务描述</th>
                        <th>时间</th>
                        <th>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredKgTasks.map((task) => (
                        <tr key={task.id}>
                          <td>{task.description}</td>
                          <td>{task.time}</td>
                          <td className="ont-config-op-cell">
                            <input
                              type="checkbox"
                              checked={selectedKgTaskIds.includes(task.id)}
                              onChange={() => handleToggleKgTask(task.id)}
                            />
                          </td>
                        </tr>
                      ))}
                      {filteredKgTasks.length === 0 && (
                        <tr>
                          <td colSpan={3} className="ont-config-empty">
                            暂无任务
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
            <div className="ont-modal-footer">
              <button type="button" className="toggle-btn" onClick={handleConfigCancel}>
                取消
              </button>
              <button
                type="button"
                className="toggle-btn is-active"
                onClick={handleConfigConfirm}
              >
                确认
              </button>
            </div>
          </div>
        </div>
      )}

      {isAddModalOpen && (
        <div className="ont-modal-backdrop">
          <div className="ont-modal">
            <div className="ont-modal-header">
              <h3>添加文件</h3>
            </div>

            <div className="ont-modal-tabs">
              <button
                type="button"
                className={`ont-modal-tab${addMode === "upload" ? " is-active" : ""}`}
                onClick={() => {
                  clearModalInputs();
                  setAddMode("upload");
                }}
              >
                <span className="ont-modal-tab-icon">📃</span>
                <span>本体文件上传</span>
              </button>
              <button
                type="button"
                className={`ont-modal-tab${addMode === "prompt" ? " is-active" : ""}`}
                onClick={() => {
                  clearModalInputs();
                  setAddMode("prompt");
                }}
              >
                <span className="ont-modal-tab-icon">📚</span>
                <span>提示词生成</span>
              </button>
              <button
                type="button"
                className={`ont-modal-tab${addMode === "er" ? " is-active" : ""}`}
                onClick={() => {
                  clearModalInputs();
                  setAddMode("er");
                }}
              >
                <span className="ont-modal-tab-icon">🗄️</span>
                <span>E-R图生成</span>
              </button>
            </div>

            <div className="ont-modal-body">
              {addMode === "upload" ? (
                <div
                  className={`ont-upload-dropzone${isDraggingFile ? " is-dragover" : ""}`}
                  onClick={handleDropZoneClick}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                >
                  <div className="ont-upload-icon">️📤</div>
                  <p className="ont-upload-tip">
                    将主要文件拖到此处，或
                    <button
                      type="button"
                      className="ont-upload-link"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDropZoneClick();
                      }}
                    >
                      点击上传
                    </button>
                  </p>
                  <p className="ont-upload-desc">只能上传owl,rdf文件，大小不超过500kb</p>
                  {selectedFileName && (
                    <p className="ont-upload-file-name">已选择：{selectedFileName}</p>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".owl,.rdf"
                    style={{ display: "none" }}
                    onChange={(e) => {
                      const file = e.target.files && e.target.files[0];
                      if (file) {
                        setSelectedFileName(file.name);
                        setSelectedFile(file);
                      } else {
                        setSelectedFileName("");
                        setSelectedFile(null);
                      }
                    }}
                  />
                </div>
              ) : addMode === "prompt" ? (
                <div className="ont-prompt-section">
                  <div className="ont-prompt-label">本体描述</div>
                  <textarea
                    className="ont-prompt-input"
                    placeholder="请输入指令"
                    value={promptText}
                    onChange={(e) => setPromptText(e.target.value)}
                  />
                  <div className="ont-prompt-actions">
                    <button
                      type="button"
                      className="ont-gen-download"
                      onClick={handlePromptDownload}
                    >
                      下载生成结果
                    </button>
                    <button
                      type="button"
                      className="toggle-btn is-active"
                      onClick={handlePromptGenerate}
                    >
                      生成
                    </button>
                  </div>
                </div>
              ) : addMode === "er" ? (
                <div className="ont-er-section">
                  <div className="ont-er-fields">
                    <div className="ont-er-field">
                      <div className="ont-er-field-label">提取指令</div>
                      <input
                        className="ont-big-input"
                        placeholder="请输入"
                        value={erDbAddress}
                        onChange={(e) => setErDbAddress(e.target.value)}
                      />
                    </div>
                    <div className="ont-er-field">
                      <div className="ont-er-field-label">关联数据库地址</div>
                      <input
                        className="ont-er-input"
                        placeholder="请输入"
                        value={erDbAddress}
                        onChange={(e) => setErDbAddress(e.target.value)}
                      />
                    </div>
                    <div className="ont-er-field">
                      <div className="ont-er-field-label">用户名</div>
                      <input
                        className="ont-er-input"
                        placeholder="请输入"
                        value={erDbUser}
                        onChange={(e) => setErDbUser(e.target.value)}
                      />
                    </div>
                    <div className="ont-er-field">
                      <div className="ont-er-field-label">密码</div>
                      <div className="ont-er-password-input-wrap">
                        <input
                          className="ont-er-input ont-er-password-input"
                          type={erShowPassword ? "text" : "password"}
                          placeholder="请输入"
                          value={erDbPassword}
                          onChange={(e) => setErDbPassword(e.target.value)}
                        />
                        <button
                          type="button"
                          className="ont-er-eye-btn"
                          onClick={() => setErShowPassword((prev) => !prev)}
                          aria-label={erShowPassword ? "隐藏密码" : "显示密码"}
                        >
                          👁
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="ont-prompt-actions">
                    <button
                      type="button"
                      className="ont-gen-download"
                      onClick={handleErDownload}
                    >
                      下载生成结果
                    </button>
                    <button
                      type="button"
                      className="toggle-btn is-active"
                      onClick={handleErGenerate}
                    >
                      生成
                    </button>
                  </div>
                </div>
              ) : (
                <div className="ont-modal-placeholder" />
              )}
            </div>

            <div className="ont-modal-footer">
              <button type="button" className="toggle-btn" onClick={handleAddCancel}>
                取消
              </button>
              <button
                type="button"
                className="toggle-btn is-active"
                onClick={handleAddConfirm}
              >
                确认
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default OntologyEditor;
