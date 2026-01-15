import React, { useEffect, useMemo, useRef, useState } from "react";
import {API_BASE, JWT_TOKEN} from "../Constants";
import "./KnowledgeGraphPanel.css";

type DataResp = { response: string };
type ChatResp = { code: number; message: string; data: DataResp };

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

interface KnowledgeGraphPanelProps {
  /** 外部传入的 rag_id（来自 EditPanel 当前页面） */
  ragId?: string | null;
}

/** 知识图谱可视化面板（只使用外部传入的 ragId，不再内部获取） */
const KnowledgeGraphPanel: React.FC<KnowledgeGraphPanelProps> = ({ ragId }) => {
  const [iframeSrc, setIframeSrc] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [userQuestion, setUserQuestion] = useState("");
  const [answer, setAnswer] = useState<string>("（请输入提问）");
  const [sending, setSending] = useState(false);

  const prevUrlRef = useRef<string | null>(null);

  const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
  if (!token) {
    throw new Error("未找到 jwt_token，鉴权失败");
  }

  // ① 根据传入 ragId 生成可视化 HTML 接口地址（知识图谱）
  const htmlApi = useMemo(
    () =>
      ragId
        ? `${API_BASE}/api/rag/visualization/${encodeURIComponent(ragId)}?visualized_type=knowledge_graph`
        : "",
    [ragId]
  );

  // ② 拉取 HTML → 生成 blob URL → 设置 iframe src
  useEffect(() => {
    if (!htmlApi) {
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

  // ③ 发送问题：GET /rag/{rag_id}/chat?prompt=...
  const handleSend = async () => {
    const q = userQuestion.trim();
    if (!q || !ragId) return;

    setSending(true);
    setAnswer("思考中…");

    try {
      const chatUrl = `${API_BASE}/api/rag/${encodeURIComponent(ragId)}/chat?prompt=${encodeURIComponent(q)}`;

      const res = await fetch(chatUrl, {
        method: "GET",
        headers: {
          accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      if (!res.ok) {
        setAnswer(`请求失败：HTTP ${res.status}`);
        return;
      }

      const data: ChatResp = await res.json();
      if (data.code !== 200) {
        setAnswer(data.message || "调用失败");
        return;
      }

      const out =
        data.data.response == null
          ? "（无返回 data）"
          : typeof data.data.response === "string"
          ? data.data.response
          : JSON.stringify(data.data.response, null, 2);

      setAnswer(out);
    } catch (e: any) {
      setAnswer(`错误：${e?.message || String(e)}`);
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
              缺少 rag_id，无法加载知识图谱
            </div>
          ) : loading ? (
            <div style={{ display: "grid", placeItems: "center", height: "100%" }}>加载中…</div>
          ) : err ? (
            <div style={{ color: "crimson" }}>加载失败：{err}</div>
          ) : (
            <iframe
              title="knowledge-graph"
              src={iframeSrc}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              style={{ width: "100%", height: "100%", border: 0, display: "block", background: "#fff" }}
              allow="clipboard-read; clipboard-write"
            />
          )}
        </div>

        {/* 用户输入区（保留原样式） */}
        <div className="user-input-section">
          <input
            value={userQuestion}
            onChange={(e) => setUserQuestion(e.target.value)}
            placeholder="向知识图谱提问…"
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSend();
            }}
            disabled={!ragId}
          />
          <button className="send-btn" onClick={handleSend} disabled={sending || !ragId}>
            {sending ? "发送中…" : "发送"}
          </button>
        </div>

        {/* 答案显示区（保留原样式） */}
        <div className="answer-display">
          <p style={{ whiteSpace: "pre-wrap", margin: 0, textAlign: "left", width: "100%" }}>
            {answer}
          </p>
        </div>
      </div>
    </div>
  );
};

export default KnowledgeGraphPanel;
