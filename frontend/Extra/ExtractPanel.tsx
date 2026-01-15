import React, { useMemo, useRef, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {JWT_TOKEN} from "../Constants";
import { useExtractStore } from './ExtractStore';
import OntologyDefinitionEditor, { BackendData } from "./OntologyDefinitionEditor";
import "./ExtractPanel.css";

const API_BASE = "http://10.50.93.221:8001";

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
  const match = document.cookie.match(new RegExp('(?:^|; )' + escaped + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

// 注入 <base href>，使 HTML 内相对路径资源能在 blob 文档里正确解析
function injectBaseHref(html: string, baseHref: string): string {
  if (!html) return html;
  if (/<base\s[^>]*href=/i.test(html)) return html;
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (m) => `${m}\n<base href="${baseHref.replace(/"/g, "&quot;")}" />`);
  }
  return `<head><base href="${baseHref.replace(/"/g, "&quot;")}" /></head>${html}`;
}

const OntologyExtractor: React.FC = () => {
  const [output, setOutput] = useState("等待执行输出。");
  const [emptyHint, setEmptyHint] = useState(
    "暂无本体，请点击“开始提取”，提取你的业务知识本体吧！"
  );
  const [displayHint, setDisplayHint] = useState(
    "暂无本体，请点击“开始提取”，提取你的业务知识本体吧！"
  );
  const [isValidDictJson, setIsValidDictJson] = useState(false);
  const [isEditable, setIsEditable] = useState(false);
  const navigate = useNavigate();

  const token = '';
  // const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
  // if (!token) {
  //   throw new Error('未找到 jwt_token，鉴权失败');
  // }

  // --- 新增：HTML 图展示相关状态 ---
  const [ontHtmlUrl, setOntHtmlUrl] = useState<string>("");
  const [ontHtmlLoading, setOntHtmlLoading] = useState<boolean>(false);
  const [ontHtmlErr, setOntHtmlErr] = useState<string | null>(null);
  const prevUrlRef = useRef<string | null>(null);
  const hasExtracted = useExtractStore((state) => state.hasExtracted);
  const setHasExtracted = useExtractStore((state) => state.setHasExtracted);

  // --- 新增：字典内容加载错误状态（可选） ---
  const [dictErr, setDictErr] = useState<string | null>(null);

  // --- 新增：编辑快照，用于“取消”恢复 ---
  const [displaySnapshot, setDisplaySnapshot] = useState<string>("");

  useEffect(() => {
    return () => {
      if (prevUrlRef.current) {
        URL.revokeObjectURL(prevUrlRef.current);
        prevUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (hasExtracted) {
      handleStartExtract();
    }
  }, []);

  const handleRefresh = () => {
    // 当且仅当正在展示 HTML 图（有 URL、无错误、不在加载中）时，重新拉取可视化接口
    if (ontHtmlUrl && !ontHtmlLoading && !ontHtmlErr) {
      (async () => {
        try {
          setOntHtmlLoading(true);
          setOntHtmlErr(null);
          const res = await fetch(`${API_BASE}/api/v1/ontology/visualization-v2?type=definition`, {
            method: "GET",
            headers: {
              accept: "text/html",
              Authorization: `Bearer ${token}`,
            },
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const raw = await res.text();
          const processed = injectBaseHref(raw, `${window.location.origin}/`);
          const blob = new Blob([processed], { type: "text/html" });
          const url = URL.createObjectURL(blob);
          if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
          prevUrlRef.current = url;
          setOntHtmlUrl(url);
        } catch (e: any) {
          setOntHtmlErr(e?.message || String(e));
        } finally {
          setOntHtmlLoading(false);
        }
      })();
    } else {
      setOutput("已刷新当前本体视图。");
    }
  };

  const handleFullscreen = () => {
    if (!ontHtmlLoading && !ontHtmlErr && ontHtmlUrl) {
      window.open("http://8.92.9.183:8005/static/icbc/er.html", "_blank", "noopener,noreferrer");
    }
  };

  const handleToggleEdit = () => {
    setIsEditable((prev) => {
      // 由只读 -> 编辑：记录快照
      if (!prev) setDisplaySnapshot(displayHint);
      return !prev;
    });
  };

  // --- 修改：确认更新逻辑（PUT 后再 GET 刷新） ---
  const handleConfirmUpdate = async (jsonStr: string) => {
    try {
      setDictErr(null);
      // const payload = JSON.parse(displayHint); // 校验并作为请求体
      const payload = JSON.parse(jsonStr);
      const putRes = await fetch(`${API_BASE}/api/v1/ontology/extract-dict`, {
        method: "PUT",
        headers: {
          accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      if (!putRes.ok) {
        throw new Error(`HTTP ${putRes.status}`);
      }
      // 切换为只读
      setIsEditable(false);

      // 紧接着再次 GET 最新内容并展示
      const getRes = await fetch(`${API_BASE}/api/v1/ontology/extract-dict/v2`, {
        method: "GET",
        headers: {
          accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
      if (!getRes.ok) {
        throw new Error(`HTTP ${getRes.status}`);
      }
      const getJson = await getRes.json();
      const latest = getJson?.data ?? {};
      setDisplayHint(JSON.stringify(latest, null, 2));
      setIsValidDictJson(true);
      handleRefresh();
    } catch (e: any) {
      setDictErr(e?.message || String(e));
      // 失败时保持编辑态，便于用户继续修改
    }
  };

  // --- 新增：取消编辑，恢复快照并切回只读 ---
  const handleCancelEdit = () => {
    setDisplayHint(displaySnapshot);
    setIsEditable(false);
  };

  // --- 新增：开始提取，触发两个并行请求（HTML 图 + 字典） ---
  const handleStartExtract = () => {
    // HTML 图获取
    (async () => {
      try {
        setOntHtmlLoading(true);
        setOntHtmlErr(null);
        const res = await fetch(`${API_BASE}/api/v1/ontology/visualization-v2?type=definition`, {
          method: "GET",
          headers: {
            accept: "text/html",
            Authorization: `Bearer ${token}`,
          },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const raw = await res.text();
        const processed = injectBaseHref(raw, `${window.location.origin}/`);
        const blob = new Blob([processed], { type: "text/html" });
        const url = URL.createObjectURL(blob);
        if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
        prevUrlRef.current = url;
        setOntHtmlUrl(url);
      } catch (e: any) {
        setOntHtmlErr(e?.message || String(e));
      } finally {
        setOntHtmlLoading(false);
      }
    })();

    // 字典内容获取
    (async () => {
      try {
        setDictErr(null);
        const res = await fetch(`${API_BASE}/api/v1/ontology/extract-dict/v2`, {
          method: "GET",
          headers: {
            accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        const data = json?.data ?? {};
        // 进入只读显示模式（未点“编辑”前为只读）
        setDisplayHint(JSON.stringify(data, null, 2));
        setIsValidDictJson(true);
      } catch (e: any) {
        setDictErr(e?.message || String(e));
        setIsValidDictJson(false);
      }
    })();

    setHasExtracted(true);
  };

  // 修改本体配置，点击保存更改后执行此逻辑
  const handleBackendUpdate = (updatedJson: BackendData) => {
    const jsonStr = JSON.stringify(updatedJson, null, 2)
    handleConfirmUpdate(jsonStr);
  };

  const renderOntContent = () => (
    <>
      <div className="ont-canvas-top-actions">
        <button className="toggle-btn" onClick={handleRefresh} title="刷新">
          <svg className="sb-refresh-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20 12a8 8 0 1 1-2.3-5.7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
            <path d="M20 4v4h-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          <span>刷新</span>
        </button>
      </div>

      <div className="ont-empty-extract">
        {ontHtmlLoading ? (
          "加载中…"
        ) : ontHtmlErr ? (
          <span style={{ color: "crimson" }}>加载失败：{ontHtmlErr}</span>
        ) : ontHtmlUrl ? (
          <iframe
            title="ontology-visualization"
            src={ontHtmlUrl}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            style={{ width: "100%", height: "100%", border: 0, display: "block", background: "#fff" }}
            allow="clipboard-read; clipboard-write"
          />
        ) : (
          emptyHint
        )}
      </div>
    </>
  );

  const renderDisContent = () => (
    <>
      {/* <div className="ont-canvas-top-actions">
        <button className={`toggle-btn ${isEditable ? "is-active" : ""}`} onClick={handleToggleEdit}>
          🖋 {isEditable ? "编辑中" : "编辑"}
        </button>
      </div> */}

      <div className="ont-empty">
        {isEditable ? (
          <textarea
            className="ont-empty-input"
            value={displayHint}
            onChange={(e) => setDisplayHint(e.target.value)}
          />
        ) : (
          <span> {dictErr ? `加载失败：${dictErr}` : displayHint} </span>
        )}
      </div>

      {/* {isEditable && (
        <div className="ont-canvas-bottom-actions">
          <button className="toggle-btn" onClick={handleCancelEdit}>
            取消
          </button>
          <button className="toggle-btn is-active" onClick={handleConfirmUpdate}>
            确认更新
          </button>
        </div>
      )} */}

    </>
  );

  return (
    <section className="ontology-panel">
      <header className="ont-header">
        <h2>本体提取</h2>
        <button className="toggle-btn is-active" onClick={handleStartExtract}>
          开始提取
        </button>
      </header>

      <div className="ont-main">
        <div className="ont-canvas-extract">
          {renderOntContent()}
        </div>

        <div className="ont-display">
          {/* {renderDisContent()} */}

          {isValidDictJson ? (
            <OntologyDefinitionEditor initialData={JSON.parse(displayHint)} onSubmit={handleBackendUpdate} />
          ) : (
            renderDisContent()
          )}
        </div>
      </div>

    </section>
  );
};

export default OntologyExtractor;
