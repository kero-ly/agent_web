import React, { useState, useEffect, useMemo } from "react";
import {API_BASE, JWT_TOKEN} from "../Constants";
import { Typography } from 'antd';
import "./UploadPanel.css";

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
  const match = document.cookie.match(new RegExp('(?:^|; )' + escaped + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

const { Text } = Typography;

const UploadPanel: React.FC = () => {
  const [isFileTab, setIsFileTab] = useState(false);
  const [fileType, setFileType] = useState("");
  const [sortMethod, setSortMethod] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isDbModalOpen, setIsDbModalOpen] = useState(false);

  // ⬇️ 新增：数据库配置相关状态
  const [isDbConfigOpen, setIsDbConfigOpen] = useState(false);
  const [selectedDbType, setSelectedDbType] = useState<string>("");

  const [dbConnName, setDbConnName] = useState("");
  const [dbHost, setDbHost] = useState("");
  const [dbPort, setDbPort] = useState("");
  const [dbDatabase, setDbDatabase] = useState("");
  const [dbTableName, setDbTableName] = useState("");
  const [dbUser, setDbUser] = useState("");
  const [dbPwd, setDbPwd] = useState("");
  const [showPwd, setShowPwd] = useState(false); // ⬅️ 新增：密码显隐

  const dbOptions = [
    { name: "MySQL", status: "supported" as const },
    { name: "SQLite", status: "supported" as const },
    { name: "GaussDB", status: "supported" as const },
    { name: "GaussInfra", status: "supported" as const },
    { name: "GaussVector", status: "supported" as const },
    { name: "Presto", status: "pending" as const },
    { name: "Hive", status: "pending" as const },
    { name: "SQL Server", status: "pending" as const },
    { name: "Oracle", status: "pending" as const },
  ];

  const token = 'changpingdata';
  // const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
  if (!token) {
    throw new Error('未找到 jwt_token，鉴权失败');
  }

  // ⬇️ 新增：文件列表状态与工具函数（最小改动）
  type RemoteFileRow = { file_name: string; file_type: string; created_at: string; file_id?: string; };
  const [fileRows, setFileRows] = useState<RemoteFileRow[]>([]);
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
  const fetchFiles = async (page = 1, size = 10) => {
    try {
      const file_list_url = `${API_BASE}/api/file-system/files?page=${page}&size=${size}`;
      const res = await fetch(file_list_url, { method: "GET", headers: { accept: "application/json", Authorization: `Bearer ${token}` } });
      if (!res.ok) { const msg = await res.text().catch(() => ""); throw new Error(msg || "获取文件列表失败"); }
      const data = await res.json();
      const rows: RemoteFileRow[] = (data?.data?.files || []).map((it: any) => ({
        file_name: it?.file_name,
        file_type: it?.file_type,
        created_at: toYYMMDDHHmmss(String(it?.created_at || "")),
        file_id: it?.file_id
      }));
      setFileRows(rows);
    } catch (err: any) {
      console.error(err);
      let msg = "获取文件列表失败";
      try {
        const raw = typeof err?.message === "string" ? err.message : String(err);
        const maybe = JSON.parse(raw);
        msg = maybe?.detail ?? raw;
      } catch {
        msg = err?.message || "获取文件列表失败";
      }
      // alert(msg);
      setFileRows([]);
    }
  };
  useEffect(() => { if (isFileTab) { fetchFiles(1, 10); } }, [isFileTab]);

  // ⬇️ 新增：数据库列表状态与获取
  type RemoteDbRow = { id?: string; name: string; database_type: string; host: string; port: string; database_name: string; table_name?: string; created_at: string; };
  const [dbRows, setDbRows] = useState<RemoteDbRow[]>([]);
  const fetchDbList = async (page = 1, size = 10) => {
    try {
      const db_list_url = `${API_BASE}/api/v1/datasources/?page=${page}&size=${size}&valid_only=false`;
      const res = await fetch(db_list_url, { method: "GET", headers: { accept: "application/json", Authorization: `Bearer ${token}` } });
      if (!res.ok) { const msg = await res.text().catch(() => ""); throw new Error(msg || "获取数据连接失败"); }
      const data = await res.json();
      const rows: RemoteDbRow[] = (data?.data?.items || []).map((it: any) => ({
        id: it?.id,
        name: it?.name,
        database_type: String(it?.connection_params?.database_type || it?.type || ""),
        host: String(it?.connection_params?.host || ""),
        port: String(it?.connection_params?.port || ""),
        database_name: String(it?.connection_params?.database_name || ""),
        table_name: String(it?.connection_params?.table_name || ""),
        created_at: toYYMMDDHHmmss(String(it?.created_at || "")),
      }));
      setDbRows(rows);
    } catch (err: any) {
      console.error(err);
      let msg = "获取数据连接失败";
      try {
        const raw = typeof err?.message === "string" ? err.message : String(err);
        const maybe = JSON.parse(raw);
        msg = maybe?.detail ?? raw;
      } catch {
        msg = err?.message || "获取数据连接失败";
      }
      alert(msg);
      setDbRows([]);
    }
  };
  useEffect(() => { if (!isFileTab) { fetchDbList(1, 10); } }, [isFileTab]);

  // ⬇️ 新增：关键字过滤只在点击搜索或回车后生效
  const [appliedKeyword, setAppliedKeyword] = useState<string>("");

  const handleTabSwitch = (isFile: boolean) => {
    setIsFileTab(isFile);
    // ⬇️ 新增：切换时清空筛选条件（数据类型、排序、关键字与已应用关键字）
    setFileType("");
    setSortMethod("");
    setSearchTerm("");
    setAppliedKeyword("");
  };

  const handleFileTypeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setFileType(e.target.value);
  };

  const handleSortChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSortMethod(e.target.value);
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
  };

  const handleSearchClick = () => {
    setAppliedKeyword(searchTerm.trim());
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      setAppliedKeyword(searchTerm.trim());
    }
  };

  const handleResetFilters = () => { // ⬅️ 新增：重置筛选
    setFileType("");
    setSortMethod("");
    setSearchTerm("");
    setAppliedKeyword("");
  };

  // ⬇️ 新增：类型识别（优先 file_type，否则从扩展名兜底）
  const pickRowType = (r: RemoteFileRow): string => {
    const t = (r.file_type || "").toLowerCase().trim();
    if (t) {
      if (t === "xlsx" || t === "xls") return "excel";
      if (t === "md") return "markdown";
      return t;
    }
    const name = (r.file_name || "").toLowerCase();
    const m = name.match(/\.([a-z0-9]+)$/);
    const ext = (m?.[1] ?? "").trim();
    if (ext === "xlsx" || ext === "xls") return "excel";
    if (ext === "md") return "markdown";
    return ext;
  };

  // ⬇️ 新增：数据库类型显示标准化
  const pickDbType = (r: RemoteDbRow): string => {
    return r.database_type || "";
  };

  // ⬇️ 新增：文件筛选（数据类型 + 关键字）
  const filteredFileRows = useMemo(() => {
    if (!isFileTab) return fileRows;
    let rows = fileRows;
    if (fileType) {
      const target = fileType.toLowerCase();
      rows = rows.filter(r => pickRowType(r) === target);
    }
    if (appliedKeyword) {
      const kw = appliedKeyword.toLowerCase();
      rows = rows.filter(r => (r.file_name || "").toLowerCase().includes(kw));
    }
    return rows;
  }, [fileRows, fileType, appliedKeyword, isFileTab]);

  // ⬇️ 新增：数据库筛选（类型 + 名称关键字）
  const filteredDbRows = useMemo(() => {
    if (isFileTab) return dbRows;
    let rows = dbRows;
    if (fileType) {
      rows = rows.filter(r => pickDbType(r) === fileType);
    }
    if (appliedKeyword) {
      const kw = appliedKeyword.toLowerCase();
      rows = rows.filter(r => (r.name || "").toLowerCase().includes(kw));
    }
    return rows;
  }, [dbRows, fileType, appliedKeyword, isFileTab]);

  const handleUploadClick = () => {
    if (isFileTab) {
      setIsUploadModalOpen(true);
    } else {
      // ⬇️ 新增：进入“导入数据库”前重置编辑态，确保走新增流程
      setEditingDbId(null);
      setIsDbModalOpen(true);
    }
  };

  const handleFilesAdded = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const arr = Array.from(files);
    setPendingFiles((prev) => [...prev, ...arr]);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    handleFilesAdded(e.dataTransfer.files);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleFilesAdded(e.target.files);
    // 允许选择同一文件多次
    e.target.value = "";
  };

  const handleCancelUpload = () => {
    setIsUploadModalOpen(false);
    setIsDragOver(false);
    setPendingFiles([]);
  };

  const handleConfirmUpload = async () => {
    // 仅当选择了文件才执行上传
    if (!pendingFiles || pendingFiles.length === 0) return;
    try {
      const formData = new FormData();
      pendingFiles.forEach((f) => formData.append("files", f));

      const file_upload_url = `${API_BASE}/api/file-system/upload`;

      const res = await fetch(file_upload_url, {
        method: "POST",
        headers: {
          accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      if (!res.ok) {
        console.log("res: ", res);
        const msg = await res.text().catch(() => "");
        throw new Error(msg || "Upload failed");
      }

      setIsUploadModalOpen(false);
      setIsDragOver(false);
      setPendingFiles([]);
      // ⬇️ 新增：上传成功后刷新文件列表
      if (isFileTab) { fetchFiles(1, 10); }
    } catch (err: any) {
      console.error(err);
      let msg = "文件上传失败";
      try {
        const raw = typeof err?.message === "string" ? err.message : String(err);
        const maybe = JSON.parse(raw);
        msg = maybe?.detail ?? raw;   // 优先取 detail
      } catch {
        msg = err?.message || "文件上传失败";
      }
      alert(msg);
    }
  };

  const handleDbCancel = () => {
    setIsDbModalOpen(false);
  };

  const handleDbConfirm = () => {
    // 确认事件按需求留空
    setIsDbModalOpen(false);
  };

  const handleDbSelect = (name: string) => {
    // “已支持”的选择事件暂时置空
  };

  // ⬇️ 新增：打开数据库配置弹框（来自“新增配置”）
  const handleOpenDbConfig = (name: string) => {
    setSelectedDbType(name);
    // ⬇️ 新增：确保新增配置时字段清空且不处于编辑态
    setDbConnName(""); setDbHost(""); setDbPort(""); setDbDatabase(""); setDbTableName(""); setDbUser(""); setDbPwd(""); setEditingDbId(null);
    setIsDbModalOpen(false);
    setIsDbConfigOpen(true);
  };

  // ⬇️ 新增：从配置弹框返回数据库选择弹框
  const handleDbReSelect = () => {
    setIsDbConfigOpen(false);
    setIsDbModalOpen(true);
  };

  // ⬇️ 新增：文件下载
  const handleFileDownload = async (fileId?: string, fileName?: string) => {
    if (!fileId) { alert("缺少文件ID"); return; }
    try {
      const file_download_url = `${API_BASE}/api/file-system/${fileId}/download`;
      const res = await fetch(file_download_url, { method: "GET", headers: { accept: "application/json", Authorization: `Bearer ${token}` } });
      if (!res.ok) { const msg = await res.text().catch(() => ""); throw new Error(msg || "下载失败"); }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      let suggested = fileName || "download";
      const m = disposition.match(/filename\*=UTF-8''([^;]+)|filename="?([^"]+)"?/i);
      if (m) { suggested = decodeURIComponent(m[1] || m[2]); }
      const link = document.createElement("a");
      const objectUrl = URL.createObjectURL(blob);
      link.href = objectUrl;
      link.download = suggested;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (err: any) {
      console.error(err);
      let msg = "文件下载失败";
      try {
        const raw = typeof err?.message === "string" ? err.message : String(err);
        const maybe = JSON.parse(raw);
        msg = maybe?.detail ?? raw;
      } catch {
        msg = err?.message || "文件下载失败";
      }
      alert(msg);
    }
  };

  // ⬇️ 新增：文件删除
  const handleFileDelete = async (fileId?: string) => {
    if (!fileId) { alert("缺少文件ID"); return; }
    if (!window.confirm("确认删除该文件吗？")) return;
    try {
      const file_delete_url = `${API_BASE}/api/file-system/${fileId}`;
      const res = await fetch(file_delete_url, { method: "DELETE", headers: { accept: "application/json", Authorization: `Bearer ${token}` } });
      if (!res.ok) { const msg = await res.text().catch(() => ""); throw new Error(msg || "删除失败"); }
      if (isFileTab) { fetchFiles(1, 10); }
    } catch (err: any) {
      console.error(err);
      let msg = "文件删除失败";
      try {
        const raw = typeof err?.message === "string" ? err.message : String(err);
        const maybe = JSON.parse(raw);
        msg = maybe?.detail ?? raw;
      } catch {
        msg = err?.message || "文件删除失败";
      }
      alert(msg);
    }
  };

  // ⬇️ 新增：编辑/删除（编辑改为实际逻辑）
  const [editingDbId, setEditingDbId] = useState<string | null>(null);

  const fetchDbDetail = async (id: string) => {
    try {
      const detail_url = `${API_BASE}/api/v1/datasources/${id}`;
      const res = await fetch(detail_url, { method: "GET", headers: { accept: "application/json", Authorization: `Bearer ${token}` } });
      if (!res.ok) {
        const msg = await res.text().catch(() => "");
        throw new Error(msg || "获取数据连接详情失败");
      }
      const data = await res.json();
      const d = data?.data || {};
      const cp = d?.connection_params || {};
      const t = String(d?.type || "");
      if (t === "SQLite") {
        setSelectedDbType("SQLite");
        setDbConnName(String(d?.name || ""));
        setDbHost(String(cp?.host || ""));
        setDbPort(""); setDbDatabase(""); setDbTableName(""); setDbUser(""); setDbPwd("");
        setEditingDbId(String(d?.id || id));
        setIsDbConfigOpen(true);
        return;
      }
      setSelectedDbType(String(cp?.database_type || ""));
      setDbConnName(String(d?.name || ""));
      setDbHost(String(cp?.host || ""));
      setDbPort(String(cp?.port || ""));
      setDbDatabase(String(cp?.database_name || ""));
      setDbTableName(String(cp?.table_name || ""));
      setDbUser(String(cp?.username || ""));
      setDbPwd(String(cp?.password || ""));
      setEditingDbId(String(d?.id || id));
      setIsDbConfigOpen(true);
    } catch (err: any) {
      console.error(err);
      let msg = "获取数据连接详情失败";
      try {
        const raw = typeof err?.message === "string" ? err.message : String(err);
        const maybe = JSON.parse(raw);
        msg = maybe?.detail ?? raw;
      } catch {
        msg = err?.message || "获取数据连接详情失败";
      }
      alert(msg);
    }
  };

  const handleDbEdit = (id?: string) => {
    if (!id) { alert("缺少数据连接ID"); return; }
    // ⬇️ 新增：拉取详情并打开配置弹框（编辑模式）
    setIsDbModalOpen(false);
    fetchDbDetail(id);
  };

  const handleDbDelete = async (id?: string) => {
    if (!id) { alert("缺少数据连接ID"); return; }
    if (!window.confirm("确认删除该数据连接吗？")) return;
    try {
      // ⬇️ 修改：调用删除接口 /api/v1/datasources/{id}
      const url = `${API_BASE}/api/v1/datasources/${id}`;
      const res = await fetch(url, {
        method: "DELETE",
        headers: {
          accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) {
        const msg = await res.text().catch(() => "");
        throw new Error(msg || "数据连接删除失败");
      }
      if (!isFileTab) { fetchDbList(1, 10); }
    } catch (err: any) {
      console.error(err);
      let msg = "数据连接删除失败";
      try {
        const raw = typeof err?.message === "string" ? err.message : String(err);
        const maybe = JSON.parse(raw);
        msg = maybe?.detail ?? raw;
      } catch {
        msg = err?.message || "数据连接删除失败";
      }
      alert(msg);
    }
  };

  // ⬇️ 新增：确认保存数据库配置并上传（支持新增/修改）
  const handleDbConfigConfirm = async () => {
    try {
      const isSQLite = selectedDbType === "SQLite";
      if (isSQLite) {
        if (!dbConnName || !dbHost) {
          alert("请完整填写所有字段");
          return;
        }
      } else {
        if (!selectedDbType || !dbConnName || !dbHost || !dbPort || !dbDatabase || !dbTableName || !dbUser || !dbPwd) {
          alert("请完整填写所有字段");
          return;
        }
      }
      const isEditing = !!editingDbId;
      const url = isEditing ? `${API_BASE}/api/v1/datasources/${editingDbId}` : `${API_BASE}/api/v1/datasources/`;
      const method = isEditing ? "PUT" : "POST";
      const payload = isSQLite ? {
        name: dbConnName,
        type: "SQLite",
        description: "",
        connection_params: { host: dbHost }
      } : {
        name: dbConnName,
        type: "RDS",
        description: "",
        connection_params: {
          database_type: selectedDbType,
          host: dbHost,
          port: dbPort,
          database_name: dbDatabase,
          table_name: dbTableName,
          username: dbUser,
          password: dbPwd
        }
      };
      const res = await fetch(url, {
        method,
        headers: {
          accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const msg = await res.text().catch(() => "");
        throw new Error(msg || (isEditing ? "修改数据连接失败" : "创建数据连接失败"));
      }
      setIsDbConfigOpen(false);
      setDbConnName(""); setDbHost(""); setDbPort(""); setDbDatabase(""); setDbTableName(""); setDbUser(""); setDbPwd(""); setSelectedDbType("");
      if (!isFileTab) { fetchDbList(1, 10); }
      setEditingDbId(null);
    } catch (err: any) {
      console.error(err);
      let msg = "创建/修改数据连接失败";
      try {
        const raw = typeof err?.message === "string" ? err.message : String(err);
        const maybe = JSON.parse(raw);
        msg = maybe?.detail ?? raw;
      } catch {
        msg = err?.message || "创建/修改数据连接失败";
      }
      alert(msg);
    }
  };

  return (
    <div className="upload-panel">
      <div className="header">
        <h2>{isFileTab ? "文件库" : "数据库"}</h2>
        <div className="title-toggle">
          <button
            className={`toggle-btn ${!isFileTab ? "is-active" : ""}`}
            onClick={() => handleTabSwitch(false)}
          >
            配置数据源
          </button>
          <button
            className={`toggle-btn ${isFileTab ? "is-active" : ""}`}
            onClick={() => handleTabSwitch(true)}
          >
            配置本体定义
          </button>
        </div>
      </div>
      <div className="import-options">
        <button className="upload-btn" onClick={handleUploadClick}>{isFileTab ? "导入文件" : "导入数据库"}</button>
        <div className="filters">
          <button className="toggle-btn reset-btn" onClick={handleResetFilters}>重置筛选</button>
          <select onChange={handleFileTypeChange} value={fileType} className={fileType ? "active" : ""}>
            <option value="">数据类型</option>
            {isFileTab && (
              <>
                <option value="excel">excel</option>
                <option value="markdown">markdown</option>
                <option value="csv">csv</option>
                <option value="json">json</option>
                <option value="owl">owl</option>
                <option value="pdf">pdf</option>
              </>
            )}
            {!isFileTab && (
              <>
                <option value="MySQL">MySQL</option>
                <option value="SQL Server">SQL Server</option>
              </>
            )}
          </select>
          <div className="search-container">
            <input
              type="text"
              placeholder={isFileTab ? "文件名称" : "数据连接名称"}
              onChange={handleSearchChange}
              onKeyDown={handleSearchKeyDown}
              value={searchTerm}
              className={searchTerm ? "has-value" : ""}  // ⬅️ 新增：有值时文本变黑
            />
            <button className="btn icon" aria-label="按关键字搜索" onClick={handleSearchClick}>🔍</button>
          </div>
        </div>
      </div>

      {isFileTab ? (
        <div className="upload-table">
          <div className="table-head">
            <div className="col title">文件名</div>
            <div className="col type">文件类型</div>
            <div className="col time">上传时间</div>
            <div className="col action">更多操作</div>
          </div>
          {filteredFileRows.length === 0 && (
            <div className="table-row">
              <div className="col title">暂无符合条件的文件</div>
              <div className="col type">-</div>
              <div className="col time">-</div>
              <div className="col action">-</div>
            </div>
          )}
          {filteredFileRows.map((f, i) => (
            <div className="table-row" key={f.file_id || i}>
              <div className="col title">{f.file_name}</div>
              <div className="col type">{f.file_type}</div>
              <div className="col time">{f.created_at}</div>
              <div className="col action">
                {/* <button className="link" onClick={() => handleFileDownload(f.file_id, f.file_name)}>下载</button> */}
                <button className="link danger" onClick={() => handleFileDelete(f.file_id)}>删除</button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="upload-table">
          <div className="table-head">
            <div className="col title">数据连接名称</div>
            <div className="col type">数据库类型</div>
            <div className="col ip">服务器地址</div>
            <div className="col port">端口号</div>
            <div className="col database">数据库名</div>
            <div className="col tableName">表名</div>
            <div className="col time">创建时间</div>
            <div className="col action">更多操作</div>
          </div>
          {filteredDbRows.length === 0 && (
            <div className="table-row">
              <div className="col title">暂无数据连接</div>
              <div className="col type">-</div>
              <div className="col ip">-</div>
              <div className="col port">-</div>
              <div className="col database">-</div>
              <div className="col tableName">-</div>
              <div className="col time">-</div>
              <div className="col action">-</div>
            </div>
          )}
          {filteredDbRows.map((d, i) => (
            <div className="table-row" key={d.id || i}>
              <div className="col title"> <Text ellipsis={{tooltip: d.name}}> {d.name}</Text> </div>
              <div className="col type"> <Text ellipsis={{tooltip: d.database_type}}> {d.database_type}</Text> </div>
              <div className="col ip"> <Text ellipsis={{tooltip: d.host}}> {d.host}</Text> </div>
              <div className="col port"> <Text ellipsis={{tooltip: d.port}}> {d.port}</Text> </div>
              <div className="col database"> <Text ellipsis={{tooltip: d.database_name}}> {d.database_name}</Text> </div>
              <div className="col tableName"> <Text ellipsis={{tooltip: d.table_name}}> {d.table_name}</Text> </div>
              <div className="col time"> <Text ellipsis={{tooltip: d.created_at}}> {d.created_at}</Text> </div>
              <div className="col action">
                <button className="link" onClick={() => handleDbEdit(d.id)}>编辑</button>
                <button className="link danger" onClick={() => handleDbDelete(d.id)}>删除</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {isUploadModalOpen && (
        <div className="upload-modal-backdrop">
          <div className="upload-modal">
            <div className="upload-modal-header">导入本体定义文件</div>
            <div className="upload-modal-body">
              <div
                className={`upload-dropzone ${isDragOver ? "is-dragover" : ""}`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <div className="upload-dropzone-inner">
                  <div className="upload-dropzone-icon">️📤</div>
                  <div className="upload-dropzone-text">
                    将主要文件拖到此处，或
                    <label htmlFor="upload-input-hidden" className="upload-modal-link">点击上传</label>
                  </div>
                  <div className="upload-dropzone-tip">
                    只能上传markdown,csv,json,pdf文件
                  </div>
                </div>
              </div>
              <div className="upload-staging">
                <div className="upload-staging-title">已选择文件</div>
                <div className="upload-staging-list">
                  {pendingFiles.length === 0 && (
                    <div className="upload-staging-empty">暂无文件</div>
                  )}
                  {pendingFiles.map((file, index) => (
                    <div className="upload-staging-item" key={index}>
                      {file.name}
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="upload-modal-footer">
              <button className="toggle-btn" onClick={handleCancelUpload}>取消</button>
              <button className="toggle-btn is-active" onClick={handleConfirmUpload}>确认</button>
            </div>
            <input
              id="upload-input-hidden"
              type="file"
              multiple
              onChange={handleFileInputChange}
              style={{ display: "none" }}
            />
          </div>
        </div>
      )}

      {isDbModalOpen && (
        <div className="db-modal-backdrop">
          <div className="db-modal">
            <div className="db-modal-header">数据连接</div>
            <div className="db-modal-table">
              <div className="db-row db-head">
                <div className="col name">外部数据库</div>
                <div className="col status">适配状态</div>
                <div className="col action">选择</div>
              </div>
              {dbOptions.map((it, i) => {
                const supported = it.status === "supported";
                return (
                  <div className="db-row" key={i}>
                    <div className="col name">{it.name}</div>
                    <div className={`col status ${supported ? "supported" : "pending"}`}>{supported ? "已支持" : "对接中"}</div>
                    <div className="col action">
                      {supported ? (
                        <button className="db-select as-link" onClick={() => handleOpenDbConfig(it.name)}>新增配置</button>
                      ) : (
                        <button className="db-select disabled" disabled>新增配置</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="db-modal-footer">
              <button className="toggle-btn" onClick={handleDbCancel}>取消</button>
              <button className="toggle-btn is-active" onClick={handleDbConfirm}>确认</button>
            </div>
          </div>
        </div>
      )}

      {isDbConfigOpen && (
        <div className="db-config-backdrop">
          <div className="db-config-modal">
            <div className="db-config-header">数据库连接</div>
            <div className="db-config-body">
              <div className="db-config-row">
                <div className="label">数据库类型</div>
                <div className="value">
                  <span className="db-type">{selectedDbType || "-"}</span>
                  <button className="db-config-link" onClick={handleDbReSelect}>返回重选</button>
                </div>
              </div>
              <div className="db-config-row">
                <div className="label">数据连接名称</div>
                <div className="control">
                  <input placeholder="请输入" value={dbConnName} onChange={(e)=>setDbConnName(e.target.value)} />
                </div>
              </div>
              <div className="db-config-row">
                <div className="label">服务器地址</div>
                <div className="control">
                  <input placeholder="请输入" value={dbHost} onChange={(e)=>setDbHost(e.target.value)} />
                </div>
              </div>
              {selectedDbType !== "SQLite" && (
                <>
                  <div className="db-config-row">
                    <div className="label">端口</div>
                    <div className="control">
                      <input placeholder="请输入" value={dbPort} onChange={(e)=>setDbPort(e.target.value)} />
                    </div>
                  </div>
                  <div className="db-config-row">
                    <div className="label">数据库名</div>
                    <div className="control">
                      <input placeholder="请输入" value={dbDatabase} onChange={(e)=>setDbDatabase(e.target.value)} />
                    </div>
                  </div>
                  <div className="db-config-row">
                    <div className="label">表名</div>
                    <div className="control">
                      <input placeholder="请输入" value={dbTableName} onChange={(e)=>setDbTableName(e.target.value)} />
                    </div>
                  </div>
                  <div className="db-config-row">
                    <div className="label">用户名</div>
                    <div className="control">
                      <input placeholder="请输入" value={dbUser} onChange={(e)=>setDbUser(e.target.value)} />
                    </div>
                  </div>
                  <div className="db-config-row">
                    <div className="label">密码</div>
                    <div className="control">
                      <div className="pwd-wrap">
                        <input
                          type={showPwd ? "text" : "password"}
                          placeholder="请输入"
                          value={dbPwd}
                          onChange={(e)=>setDbPwd(e.target.value)}
                        />
                        <button
                          type="button"
                          className="pwd-eye"
                          aria-label={showPwd ? "隐藏密码" : "显示密码"}
                          onClick={()=>setShowPwd(v=>!v)}
                          title={showPwd ? "隐藏密码" : "显示密码"}
                        >👁</button>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
            <div className="db-config-footer">
              <button className="toggle-btn" onClick={()=>setIsDbConfigOpen(false)}>取消</button>
              <button className="toggle-btn is-active" onClick={handleDbConfigConfirm}>确认</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default UploadPanel;
