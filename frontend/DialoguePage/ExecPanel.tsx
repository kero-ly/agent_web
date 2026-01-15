import React, { useEffect, useMemo, useRef, useState, useCallback, useContext } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {API_BASE, JWT_TOKEN} from "../Constants";
import { ChatContext, StreamData } from "./ChatContext";
import './ExecPanel.css';

const STREAM_URL = `${API_BASE}/api/chat`;

// —— 与 DialoguePanel 对齐的类型 —— //
type Role = 'ai' | 'user';
type UserId = '1';
type Message = {
  user_id: UserId;
  role: Role;
  text?: string;
  agent_id?: string;
  conv_id?: string;
  checkpoint_id?: string;
  listItems?: string[];
  file_upload?: string;
};

function pad(n: number) { return n < 10 ? '0' + n : '' + n; }
function nowHMS() {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
function toDisplayString(val: any): string {
  if (val == null) return "";
  if (typeof val === "string") return val;
  if (typeof val === "number" || typeof val === "boolean" || typeof val === "bigint") return `${val}`;
  if (typeof val === "symbol") return val.description ? `Symbol(${val.description})` : "Symbol()";
  if (typeof val === "function") { try { return val.toString(); } catch {} }
  if (val instanceof ArrayBuffer) { try { return new TextDecoder().decode(new Uint8Array(val)); } catch {} }
  if (ArrayBuffer.isView(val)) { try { return new TextDecoder().decode(val as Uint8Array); } catch {} }
  const seen = new WeakSet();
  try {
    return JSON.stringify(val, (key, value) => {
      if (typeof value === "object" && value !== null) {
        if (seen.has(value)) return "[Circular]";
        seen.add(value);
      }
      return value;
    }, 2);
  } catch {
    try { return Object.prototype.toString.call(val); } catch { return "[Unserializable]"; }
  }
}

// —— 日志分段：plain = 走 <pre>；md = 走 <ReactMarkdown> —— //
type LogSegment = {
  id: number;
  kind: 'plain' | 'md';
  text: string;
};

// —— 新增：气泡结构（每个 execution_msg 一泡；“开始执行”也单独一泡） —— //
type Bubble = {
  id: number;
  segments: LogSegment[];
};

function looksLikeMarkdown(s: string): boolean {
  if (!s) return false;
  const patterns = [
    /^#{1,6}\s/m,
    /```/,
    /\*\*[^*\n]+\*\*/,
    /\[[^\]]+\]\([^)]+\)/,
    /^[\-\*\+]\s+/m,
    /^\d+\.\s+/m,
    /^>\s+/m,
    /\|\s*[^|]+\s*\|/
  ];
  return patterns.some((re) => re.test(s));
}

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
  const match = document.cookie.match(new RegExp('(?:^|; )' + escaped + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

// —— 和 DialoguePanel 一样：用 window 暂存上传文件（一次性消费） —— //
declare global {
  interface Window {
    __DA_UPLOAD_FILES__?: File[];
  }
}
const getAndClearUploadFilesOnce = (): File[] => {
  const arr = Array.isArray(window.__DA_UPLOAD_FILES__) ? window.__DA_UPLOAD_FILES__ : [];
  if (arr && arr.length > 0) {
    const copy = [...arr];
    window.__DA_UPLOAD_FILES__ = undefined;
    return copy;
  }
  return [];
};

export default function ExecPanel() {
  const { subscribeToStream } = useContext(ChatContext);
  const startedRef = useRef(false);

  // —— 兼容保留：旧的扁平 segments（无气泡时作为回退占位） —— //
  const [logText, setLogText] = useState<string>('');
  const [segments, setSegments] = useState<LogSegment[]>([]);
  const segIdRef = useRef<number>(1);

  // —— 新增：气泡列表与“当前气泡”指针 —— //
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const bubbleIdRef = useRef<number>(1);
  const currentBubbleIdRef = useRef<number | null>(null);

  const [activeTab, setActiveTab] = useState<'exec' | 'report'>('exec');

  // —— 新增：文字报告内容（md_msg 渲染用） —— //
  const [reportMd, setReportMd] = useState<string>('');

  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const location = useLocation();
  const [searchParams] = useSearchParams();
  const incomingFromState: Message | undefined = (location.state as any)?.Message;

  const execScrollRef = useRef<HTMLDivElement | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const mdModeRef = useRef<boolean | null>(null);

  // —— 仅在“首次进入该页面或整页刷新后”的第一次开始时清空历史 —— //
  const firstStartAfterMountRef = useRef<boolean>(true);

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      const el = execScrollRef.current;
      if (el) el.scrollTo({ top: el.scrollHeight });
    });
  }, []);

  const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
  // console.log('[Dialogue] jwt_token:', token);
  // if (!token) {
  //   throw new Error('未找到 jwt_token，鉴权失败');
  // }

  // —— 新增：创建一个新气泡，并把“当前气泡”指向它 —— //
  const createNewBubble = useCallback(() => {
    const id = bubbleIdRef.current++;
    setBubbles(prev => prev.concat({ id, segments: [] }));
    currentBubbleIdRef.current = id;
    return id;
  }, []);

  // —— 新增：清空所有输出（兼容原有状态） —— //
  const clearAllOutputs = useCallback(() => {
    setLogText('');
    setSegments([]);
    setBubbles([]);
    setReportMd(''); // —— 新增：清空文字报告 —— //
    segIdRef.current = 1;
    currentBubbleIdRef.current = null;
  }, []);

  // —— 仅在允许清空时才清空（首次进入/刷新后的第一次） —— //
  const maybeClearOnFirstStart = useCallback(() => {
    if (firstStartAfterMountRef.current) {
      clearAllOutputs();
      firstStartAfterMountRef.current = false;
    }
  }, [clearAllOutputs]);

  // —— 改造：append 到“当前气泡”里的最后一个分段（保留逐行/逐块合并逻辑不变） —— //
  const appendLog = useCallback((chunk: string) => {
    // 仍维护旧 logText，兼容你已有的调试需求
    setLogText(prev => prev + chunk);

    if (currentBubbleIdRef.current != null) {
      const targetId = currentBubbleIdRef.current;
      setBubbles(prev => {
        const idx = prev.findIndex(b => b.id === targetId);
        if (idx < 0) return prev;
        const bubble = prev[idx];
        const last = bubble.segments[bubble.segments.length - 1];
        const nextSegments =
          last && last.kind === 'plain'
            ? bubble.segments.slice(0, -1).concat({ ...last, text: last.text + chunk })
            : bubble.segments.concat({ id: segIdRef.current++, kind: 'plain', text: chunk });
        const next = prev.slice();
        next[idx] = { ...bubble, segments: nextSegments };
        return next;
      });
    } else {
      // 回退：无气泡时仍按原方式追加
      setSegments(prev => {
        const last = prev[prev.length - 1];
        if (last && last.kind === 'plain') {
          return prev.slice(0, -1).concat({ ...last, text: last.text + chunk });
        }
        return prev.concat({ id: segIdRef.current++, kind: 'plain', text: chunk });
      });
    }
    scrollToBottom();
  }, [scrollToBottom]);

  const appendMarkdown = useCallback((chunk: string) => {
    if (currentBubbleIdRef.current != null) {
      const targetId = currentBubbleIdRef.current;
      setBubbles(prev => {
        const idx = prev.findIndex(b => b.id === targetId);
        if (idx < 0) return prev;
        const bubble = prev[idx];
        const last = bubble.segments[bubble.segments.length - 1];
        const nextSegments =
          last && last.kind === 'md'
            ? bubble.segments.slice(0, -1).concat({ ...last, text: last.text + chunk })
            : bubble.segments.concat({ id: segIdRef.current++, kind: 'md', text: chunk });
        const next = prev.slice();
        next[idx] = { ...bubble, segments: nextSegments };
        return next;
      });
    } else {
      setSegments(prev => {
        const last = prev[prev.length - 1];
        if (last && last.kind === 'md') {
          return prev.slice(0, -1).concat({ ...last, text: last.text + chunk });
        }
        return prev.concat({ id: segIdRef.current++, kind: 'md', text: chunk });
      });
    }
    scrollToBottom();
  }, [scrollToBottom]);

  // —— 新增：根据 /api/conversation 返回内容渲染历史 execution_msg / md_msg —— //
  const handleConversationLoaded = useCallback((content?: string) => {
    if (!content) return;

    let rawMsgs: any[] | null = null;
    try {
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) {
        rawMsgs = parsed;
      }
    } catch {
      return;
    }
    if (!rawMsgs || rawMsgs.length === 0) return;

    // 历史加载时清空占位，并标记为“已初始化”，后续流式不再自动清空
    clearAllOutputs();
    firstStartAfterMountRef.current = false;

    // —— 新增：找到 index 为 0 的 message，用它的 created_at 和 content 拼接“开始执行”行 —— //
    const firstMsg = rawMsgs.find((item: any) => {
      const idxVal = item?.index;
      if (typeof idxVal === 'number') return idxVal === 0;
      if (typeof idxVal === 'string') {
        const n = Number(idxVal);
        return !Number.isNaN(n) && n === 0;
      }
      return false;
    });

    if (firstMsg) {
      const createdRaw = firstMsg?.created_at;
      let formattedTime = nowHMS();
      if (typeof createdRaw === 'string') {
        const m = createdRaw.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})/);
        if (m) {
          formattedTime = `${m[1]} ${m[2]}`; // 例如 2025-11-12 06:48:35
        }
      }
      const headerContent = String(firstMsg?.content ?? '');
      if (headerContent) {
        createNewBubble();
        appendLog(`[${formattedTime}] ▶ 开始执行：${headerContent}\n\n`);
      }
    }

    rawMsgs.forEach((m: any) => {
      const rawContent = m?.content;
      const text = String(rawContent ?? '');
      const trimmed = text.trim();
      // 仅处理列表形式的 content
      if (!trimmed.startsWith('[{') || !trimmed.endsWith('}]')) return;

      let arr: any[] | null = null;
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          arr = parsed;
        }
      } catch {
        arr = null;
      }
      if (!arr) return;

      arr.forEach((item: any) => {
        const t = item?.type;

        if (t === 'execution_msg') {
          const contentStr = String(item?.content ?? '');
          if (!contentStr) return;

          // 参考原有 execution_msg 逻辑：每条 execution_msg 单独一泡 + md 检测
          createNewBubble();
          const textFull = contentStr.endsWith('\n') ? contentStr : (contentStr + '\n');
          const isMd = looksLikeMarkdown(textFull);
          const parts = textFull.split('\n\n');
          for (let i = 0; i < parts.length; i++) {
            const part = parts[i];
            if (!part && i === parts.length - 1) continue;
            const single_line = part + '\n\n';
            if (isMd) {
              appendMarkdown(single_line);
            } else {
              appendLog(single_line);
            }
          }
        } else if (t === 'md_msg') {
          // —— 新增：历史中的 md_msg → 文字报告 —— //
          const contentStr = String(item?.content ?? '');
          if (!contentStr) return;
          setReportMd(contentStr);
        }
      });
    });
  }, [appendLog, appendMarkdown, clearAllOutputs, createNewBubble]);

  // ===== 订阅流数据（保留原逻辑，加入“仅首次进入可清空”的判断） =====
  const messageQueueRef = useRef<StreamData[]>([]);
  const isProcessingRef = useRef<boolean>(false);
  const bufferRef = useRef<string>('');

  const processMessageQueue = useCallback(async () => {
    if (isProcessingRef.current || messageQueueRef.current.length === 0) return;
    isProcessingRef.current = true;

    while (messageQueueRef.current.length > 0) {
      const data = messageQueueRef.current.shift()!;
      try {
        // ✅ 新增：处理 DialoguePanel 通过 Context 广播的会话历史
        if (data.type === 'conversation_loaded') {
          handleConversationLoaded(data.content);
          continue;
        }

        // ✅ 新增：直接通过 Context 推送的 md_msg（非 SSE 场景） —— //
        if (data.type === 'md_msg') {
          if (data.content) {
            setReportMd(String(data.content));
          }
          continue;
        }

        if (data.type === 'stream_start') {
          if (!startedRef.current) {
            // —— 仅在首次进入/刷新后的第一次“开始执行”才清空历史 —— //
            maybeClearOnFirstStart();
            setError(null);
            setBusy(true);
            mdModeRef.current = null;
            bufferRef.current = '';

            // “开始执行” → 单独一个气泡
            createNewBubble();
            appendLog(`[${nowHMS()}] ▶ 开始执行：${data.content}\n\n`);
            startedRef.current = true;
          }
        } else if (data.type === 'raw_chunk') {
          bufferRef.current += data.content || '';

          while (true) {
            const idx = bufferRef.current.indexOf('\n');
            if (idx < 0) break;

            const rawLine = bufferRef.current.slice(0, idx);
            bufferRef.current = bufferRef.current.slice(idx + 1);

            const trimmed = rawLine.trim();
            if (!trimmed) continue;

            const line = trimmed.startsWith('data: ') ? trimmed.slice(6) : trimmed;

            if (line === '[DONE]') {
              appendLog('\n\n[执行完成]\n');
              continue;
            }

            try {
              const obj = JSON.parse(line);
              const tp = String(obj.type);
              if (tp === 'execution_msg') {
                const contentStr = String(obj.content ?? '');
                if (contentStr) {
                  // 每一个 execution_msg 都开一个“新气泡”
                  createNewBubble();

                  const text = contentStr.endsWith('\n') ? contentStr : (contentStr + '\n');
                  if (mdModeRef.current === null) {
                    mdModeRef.current = looksLikeMarkdown(text);
                  }

                  // 逐行渲染（完全保留你的原逻辑）
                  const lines = text.split('\n\n');
                  for (let i = 0; i < lines.length; i++) {
                    const single_line = lines[i] + '\n\n';
                    await new Promise(resolve => setTimeout(resolve, 30));
                    if (mdModeRef.current) {
                      appendMarkdown(single_line);
                    } else {
                      appendLog(single_line);
                    }
                  }
                }
              } else if (tp === 'md_msg') {
                // —— 新增：流式 SSE 中的 md_msg —— //
                const contentStr = String(obj.content ?? '');
                if (contentStr) {
                  setReportMd(contentStr);
                }
              }
            } catch (e) {
              appendLog(`\n[RAW]\n${line}\n${e}\n`);
            }
          }
        } else if (data.type === 'parse_error') {
          appendLog(`\n[PARSE ERROR]\n${data.content}\n`);

        } else if (data.done) {
          const tail = bufferRef.current.trim();
          if (tail && tail !== '[DONE]') {
            try {
              const obj = JSON.parse(tail);
              const tp = String(obj.type);
              if (tp === 'md_msg') {
                // —— 新增：尾部残留的 md_msg —— //
                const contentStr = String(obj.content ?? '');
                if (contentStr) {
                  setReportMd(contentStr);
                }
              } else if (tp !== 'message_chunk') {
                const content = tail + '\n';
                if (content) {
                  if (mdModeRef.current) appendMarkdown(content);
                  else appendLog(content);
                }
              }
            } catch {
              if (mdModeRef.current) appendMarkdown(`\n[RAW] ${tail}\n`);
              else appendLog(`\n[RAW] ${tail}\n`);
            }
          }
          appendLog('\n[流结束]\n');
          setBusy(false);
          bufferRef.current = '';
          startedRef.current = false;

        } else if (data.error) {
          setError(data.error);
          appendLog(`\n[流式失败] ${data.error}\n`);
          setBusy(false);
          bufferRef.current = '';
          startedRef.current = false;
        }

        await new Promise(resolve => setTimeout(resolve, 10));
      } catch (error) {
        console.error('处理消息时出错:', error);
        appendLog(`\n[处理错误] ${error}\n`);
      }
    }

    isProcessingRef.current = false;
  }, [appendLog, appendMarkdown, maybeClearOnFirstStart, createNewBubble, handleConversationLoaded]);

  useEffect(() => {
    const unsubscribe = subscribeToStream((data: StreamData) => {
      messageQueueRef.current.push(data);
      processMessageQueue();
    });
    return () => {
      unsubscribe();
      messageQueueRef.current = [];
      isProcessingRef.current = false;
      bufferRef.current = '';
    };
  }, [subscribeToStream, processMessageQueue]);

  // —— 路由 state 触发时，首次进入才清空；其余情况保留历史，仅新增“开始执行”气泡 —— //
  useEffect(() => {
    if (incomingFromState?.role === 'user' && incomingFromState.text) {
      // 仅第一次允许清空
      maybeClearOnFirstStart();
      setError(null);
      setBusy(true);
      mdModeRef.current = null;
      bufferRef.current = '';
      createNewBubble(); // 开始执行气泡
      appendLog(`[${nowHMS()}] ▶ 开始执行：${incomingFromState.text}\n\n`);
      startedRef.current = true;
      // ⚠️ 这里不直接发请求，保持与现有架构一致：实际数据由 DialoguePanel 发起后通过 ChatContext 推送到这里
    }
  }, [incomingFromState, appendLog, maybeClearOnFirstStart, createNewBubble]);

  // —— 可选：startStreamingFromMessage（保留结构；改为 multipart/form-data + window.__DA_UPLOAD_FILES__） —— //
  const startStreamingFromMessage = useCallback(async (msg: Message) => {
    const messageText = (msg?.text ?? '').toString().trim();
    const agentId = (msg?.agent_id ?? '').toString().trim();
    const convId = (msg?.conv_id ?? '').toString().trim();
    const checkpointId = (msg?.checkpoint_id ?? '').toString().trim();
    if (!messageText) return;

    if (streamAbortRef.current) { try { streamAbortRef.current.abort(); } catch {} }

    // 仅第一次允许清空历史
    maybeClearOnFirstStart();
    setError(null);
    setBusy(true);
    mdModeRef.current = null;

    const controller = new AbortController();
    streamAbortRef.current = controller;

    try {
      createNewBubble(); // 开始执行气泡
      appendLog(`[${nowHMS()}] ▶ 开始执行：${messageText}\n\n`);

      // ✅ 关键修改：对齐 DialoguePanel —— 使用 multipart/form-data，并附带文件
      const form = new FormData();
      form.append('message', messageText);
      if (agentId) form.append('agent_id', agentId);
      if (convId) form.append('conversation_id', convId);
      if (checkpointId) form.append('checkpoint_id', checkpointId);
      form.append('stream', 'true');

      // 从 window.__DA_UPLOAD_FILES__ 一次性取出文件（与 DialoguePanel 同步）
      const files = getAndClearUploadFilesOnce();
      if (files.length > 0) {
        files.forEach((file) => {
          form.append('file_upload', file, file.name);
        });
      }

      // 可选调试
      console.log('[ExecPanel] multipart/form-data payload:', {
        message: messageText,
        agent_id: agentId || undefined,
        conversation_id: convId || undefined,
        checkpoint_id: checkpointId || undefined,
        files_count: files.length
      });

      const res = await fetch(STREAM_URL, {
        method: 'POST',
        headers: {
          // 注意不要手动设置 Content-Type；浏览器会自动带 boundary
          'Accept': 'text/event-stream',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: form,
        signal: controller.signal
      });
      if (!res.ok || !res.body) throw new Error(`流式接口异常：HTTP ${res.status}`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        while (true) {
          const idx = buffer.indexOf('\n');
          if (idx < 0) break;

          const rawLine = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 1);
          const trimmed = rawLine.trim();
          if (!trimmed) continue;
          const line = trimmed.startsWith('data: ') ? trimmed.slice(6) : trimmed;
          if (line === '[DONE]') { appendLog('\n\n[执行完成]\n'); continue; }

          try {
            const obj = JSON.parse(line);
            const tp = String(obj.type);
            if (tp === 'execution_msg') {
              const contentStr = String(obj.content ?? '');
              if (contentStr) {
                // 每个 execution_msg 新气泡
                createNewBubble();
                const text = contentStr.endsWith('\n') ? contentStr : (contentStr + '\n');
                if (mdModeRef.current === null) mdModeRef.current = looksLikeMarkdown(text);

                const lines = text.split('\n\n');
                for (let i = 0; i < lines.length; i++) {
                  const single_line = lines[i] + '\n\n';
                  await new Promise(resolve => setTimeout(resolve, 30));
                  if (mdModeRef.current) appendMarkdown(single_line);
                  else appendLog(single_line);
                }
              }
            } else if (tp === 'md_msg') {
              // —— 新增：独立调用 startStreamingFromMessage 时的 md_msg —— //
              const contentStr = String(obj.content ?? '');
              if (contentStr) {
                setReportMd(contentStr);
              }
            }
          } catch (e) {
            appendLog(`\n[RAW]\n${line}\n${e}\n`);
          }
        }
      }

      const tail = buffer.trim();
      if (tail && tail !== '[DONE]') {
        try {
          const obj = JSON.parse(tail);
          const tp = String(obj.type);
          if (tp === 'md_msg') {
            const contentStr = String(obj.content ?? '');
            if (contentStr) {
              setReportMd(contentStr);
            }
          } else if (tp !== 'message_chunk') {
            const content = tail + '\n';
            if (content) mdModeRef.current ? appendMarkdown(content) : appendLog(content);
          }
        } catch {
          mdModeRef.current ? appendMarkdown(`\n[RAW] ${tail}\n`) : appendLog(`\n[RAW] ${tail}\n`);
        }
      }
      appendLog('\n[流结束]\n');
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        const msg = err?.message || '未知错误';
        setError(msg);
        appendLog(`\n[流式失败] ${msg}\n`);
      }
    } finally {
      setBusy(false);
      if (streamAbortRef.current === controller) streamAbortRef.current = null;
    }
  }, [appendLog, appendMarkdown, maybeClearOnFirstStart, createNewBubble, token]);

  const statusBadge = useMemo(() => {
    if (busy) return <span className="exec-badge running">运行中</span>;
    if (error) return <span className="exec-badge error">错误</span>;
    return <span className="exec-badge idle">空闲</span>;
  }, [busy, error]);

  return (
    <div className='white-theme'>
      <aside className="exec-panel">
        <div className="exec-header">
          <div className="exec-tabs" role="tablist" aria-label="执行输出与文字报告切换">
            <button
              type="button"
              className={`exec-tab${activeTab === 'exec' ? ' active' : ''}`}
              onClick={() => setActiveTab('exec')}
              role="tab"
              aria-selected={activeTab === 'exec'}
            >
              执行面板
            </button>
            <button
              type="button"
              className={`exec-tab${activeTab === 'report' ? ' active' : ''}`}
              onClick={() => setActiveTab('report')}
              role="tab"
              aria-selected={activeTab === 'report'}
            >
              文字报告
            </button>
          </div>
          {statusBadge}
        </div>

        <div className="exec-scroll" ref={execScrollRef} aria-live="polite" aria-label="执行输出">
          {activeTab === 'exec' ? (
            // 若没有气泡与分段，显示占位
            bubbles.length === 0 && segments.length === 0 ? (
              <pre className="exec-log">
                {logText || '（等待执行输出… 当你在对话区发送一条用户消息时，这里会开始实时展示执行内容。）'}
              </pre>
            ) : bubbles.length > 0 ? (
              // 气泡渲染：每个气泡里仍按分段逐行渲染
              <div className="exec-bubbles">
                {bubbles.map(b => (
                  <div key={b.id} className="exec-bubble">
                    {b.segments.map(seg => (
                      seg.kind === 'md' ? (
                        <div key={seg.id} className="exec-md">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {seg.text}
                          </ReactMarkdown>
                        </div>
                      ) : (
                        <pre key={seg.id} className="exec-log">
                          {seg.text}
                        </pre>
                      )
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              // 回退：旧的扁平分段
              segments.map(seg => (
                seg.kind === 'md' ? (
                  <div key={seg.id} className="exec-md">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {seg.text}
                    </ReactMarkdown>
                  </div>
                ) : (
                  <pre key={seg.id} className="exec-log">
                    {seg.text}
                  </pre>
                )
              ))
            )
          ) : (
            <div className="exec-md">
              {reportMd ? (
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {reportMd}
                </ReactMarkdown>
              ) : (
                '这里将展示自动生成的文字报告内容（当前为占位文本，仅用于布局预览）。'
              )}
            </div>
          )}
        </div>

        {error && <div className="exec-error">执行失败：{error}</div>}
      </aside>
    </div>
  );
}
