import React, { useEffect, useMemo, useRef, useState } from "react";
import {API_BASE, JWT_TOKEN} from "../Constants";
import "./OntologyVisual.css";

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

interface VisualProps {
  visualType?: string | null;
}

const Visualizer: React.FC<VisualProps> = ({ visualType }) => {
  const [iframeSrc, setIframeSrc] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const prevUrlRef = useRef<string | null>(null);

  const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
  if (!token) {
    throw new Error("未找到 jwt_token，鉴权失败");
  }

  // ① 根据传入 visualType 生成可视化 HTML 接口地址
  const htmlApi = useMemo(
    () =>
      visualType
        ? `${API_BASE}/api/v1/ontology/visualization?type=${encodeURIComponent(visualType)}`
        : "",
    [visualType]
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
            accept: "text/html",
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

  return (
    <div className="html-display">
      {!visualType ? (
        <div style={{ display: "grid", placeItems: "center", height: "100%" }}>
          缺少 visualType，无法加载可视化视图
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
  );
};

export default Visualizer;
