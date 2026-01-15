import React, { useEffect, useMemo, useRef, useState } from "react";
import {API_BASE, JWT_TOKEN} from "../Constants";
import "./MetaDataPanel.css";

// 注入 <base href>，使 HTML 内相对路径资源能在 blob 文档里正确解析
function injectBaseHref(html: string, baseHref: string): string {
  if (!html) return html;
  if (/<base\s[^>]*href=/i.test(html)) return html;
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (m) => `${m}\n<base href="${baseHref.replace(/"/g, "&quot;")}" />`);
  }
  return `<head><base href="${baseHref.replace(/"/g, "&quot;")}" /></head>${html}`;
}

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const escaped = name.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&");
  const match = document.cookie.match(new RegExp("(?:^|; )" + escaped + "=([^;]*)"));
  return match ? decodeURIComponent(match[1]) : null;
}

interface MetaDataPanelProps {
  /** 外部传入的 rag_id（来自 EditPanel 当前页面） */
  ragId?: string | null;
}

/** 增强元数据可视化面板 —— 仅使用外部传入的 ragId，不在组件内自取 */
const MetaDataPanel: React.FC<MetaDataPanelProps> = ({ ragId }) => {
  const [iframeSrc, setIframeSrc] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  // 如果后面启用问答交互可复用以下状态
  const [userQuestion, setUserQuestion] = useState("");
  const [answer, setAnswer] = useState<string>("（请输入提问）");
  const [sending, setSending] = useState(false);

  const prevUrlRef = useRef<string | null>(null);

  const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
  if (!token) {
    throw new Error("未找到 jwt_token，鉴权失败");
  }

  // ① 根据传入 ragId 生成可视化 HTML 接口地址（增强元数据）
  const htmlApi = useMemo(
    () =>
      ragId
        ? `${API_BASE}/api/rag/visualization/${encodeURIComponent(
            ragId
          )}?visualized_type=enhanced_metadata`
        : "",
    [ragId]
  );

  // ② 拉取 HTML → 生成 blob URL → 设置 iframe src
  useEffect(() => {
    if (!htmlApi) {
      // 没有 ragId 时直接清空并结束 loading
      setIframeSrc("");
      setLoading(false);
      setErr(null);
      return;
    }

    let cancelled = false;

    const run = async () => {
      try {
        setLoading(true);
        setErr(null);

        const res = await fetch(htmlApi, {
          method: "GET",
          headers: {
            accept: "text/html,application/json,text/plain,*/*",
            Authorization: `Bearer ${token}`,
          },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const raw = await res.text();
        const processed = injectBaseHref(raw, `${window.location.origin}/`);

        const blob = new Blob([processed], { type: "text/html" });
        const url = URL.createObjectURL(blob);

        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
        prevUrlRef.current = url;
        setIframeSrc(url);
      } catch (e: any) {
        if (!cancelled) setErr(e?.message || String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    run();

    return () => {
      cancelled = true;
      if (prevUrlRef.current) {
        URL.revokeObjectURL(prevUrlRef.current);
        prevUrlRef.current = null;
      }
    };
  }, [htmlApi, token]);

  // （可选）示例发送：如果需要也可改成正式接口
  const handleSend = async () => {
    const q = userQuestion.trim();
    if (!q || !ragId) return;
    setSending(true);
    setAnswer("思考中…");
    try {
      // 示例：没有正式接口时回显
      setAnswer(`（示例回显）${q}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="kb-scope kg-panel">
      <div className="knowledge-graph-panel">
        {/* 图形展示区 */}
        <div className="html-display">
          {!ragId ? (
            <div style={{ display: "grid", placeItems: "center", height: "100%" }}>
              缺少 rag_id，无法加载增强元数据可视化
            </div>
          ) : loading ? (
            <div style={{ display: "grid", placeItems: "center", height: "100%" }}>加载中…</div>
          ) : err ? (
            <div style={{ color: "crimson" }}>加载失败：{err}</div>
          ) : (
            <iframe
              title="enhanced-metadata"
              src={iframeSrc}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              style={{ width: "100%", height: "100%", border: 0, display: "block", background: "#fff" }}
              allow="clipboard-read; clipboard-write"
            />
          )}
        </div>

        {/* 如需开启交互，把下面注释取消即可 */}
        {/*
        <div className="user-input-section">
          <input
            value={userQuestion}
            onChange={(e) => setUserQuestion(e.target.value)}
            placeholder="向增强元数据图谱提问…"
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSend();
            }}
            disabled={!ragId}
          />
          <button className="send-btn" onClick={handleSend} disabled={sending || !ragId}>
            {sending ? "发送中…" : "发送"}
          </button>
        </div>

        <div className="answer-display">
          <p style={{ whiteSpace: "pre-wrap", margin: 0, textAlign: "left", width: "100%" }}>
            {answer}
          </p>
        </div>
        */}
      </div>
    </div>
  );
};

export default MetaDataPanel;
