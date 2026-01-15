import React, { useEffect, useMemo, useRef, useState, useCallback, useContext } from "react";
import { useLocation, useSearchParams } from 'react-router-dom';
import ReactMarkdown from "react-markdown";
import remarkGfm from 'remark-gfm';
import { IconPlane, IconRobot, IconUser } from '../Icons/Icons';
import {API_BASE, AGENT_ID, JWT_TOKEN} from "../Constants";
import { ChatContext } from "./ChatContext";
import "./DialoguePanel.css";

type Role = 'ai' | 'user';

// —— 新的入参 Message 类型（通过 state 传递） —— //
type UserId = '1';
type Message = {
  user_id: UserId;
  role: Role;
  text?: string;
  agent_id?: string;
  conv_id?: string;
  checkpoint_id?: string;
  listItems?: string[];
  /** 兼容：从 ChatPanel 传入的占位标记；真实文件从 window.__DA_UPLOAD_FILES__ 读取 */
  file_upload?: string;
};

// —— 用于页面渲染的消息项（保留你原先的 UI 字段） —— //
type ChatItem = {
  id: number;
  role: Role;
  name: string;
  time: string;
  text?: string;
  listItems?: string[];
  isBreakMessage?: boolean;

  // ⬇️ 新增：用于 "interrupt" 选择气泡
  interruptOptions?: string[];     // 例如：["接受","不接受"]
  interruptAnswered?: boolean;     // 是否已选择
  selectedOption?: string;         // 记录选择了哪个

  // ⬇️ 新增：AI 左侧流程图标状态
  aiIconType?: 'check' | 'spinner' | 'failed';
  // ⬇️ 新增：仅显示图标，不显示气泡内容（用于 status=start 且无 content）
  iconOnly?: boolean;
};

function pad(n: number) { return n < 10 ? '0' + n : '' + n; }
function nowHMS() {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
// 尝试从 ISO 字符串中提取“HH:MM:SS”；若失败则退回到当前时间
function formatTimeFromISO(iso?: string) {
  if (typeof iso === 'string') {
    const m = iso.match(/T(\d{2}:\d{2}:\d{2})/);
    if (m) return m[1];
  }
  return nowHMS();
}

const STREAM_URL = `${API_BASE}/api/chat`;

function truncateText(text?: string, max = 100): string {
  const s = (text ?? '').toString();
  return s.length > max ? s.slice(0, max) + '...' : s;
}

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
  const match = document.cookie.match(new RegExp('(?:^|; )' + escaped + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

// 为了不改太多结构，使用 window 暂存文件
declare global {
  interface Window {
    __DA_UPLOAD_FILES__?: File[];
  }
}

export default function DialoguePanel() {
  const { emitStreamData } = useContext(ChatContext);

  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [input, setInput] = useState('');
  const [model, setModel] = useState('DeepSeek');
  const [deepThink, setDeepThink] = useState(true);

  // ✅ 控制“发送”按钮是否可点
  const [sendDisabled, setSendDisabled] = useState(false);
  const [enterKeyDisabled, setEnterKeyDisabled] = useState(false); // 控制 Enter 键是否能触发发送

  const chatScrollRef = useRef<HTMLDivElement>(null);

  // 记录是否“钉在底部”（仅当 pinned 时才自动滚动到底）
  const pinnedRef = useRef<boolean>(true);
  const thresholdPx = 40; // 距底部阈值

  const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
  // if (!token) {
  //   throw new Error('未找到 jwt_token，鉴权失败');
  // }

  let convId = '';
  let checkpointId = '';

  // 根据 pinnedRef 决定是否滚动到底
  const scrollToBottomIfPinned = useCallback(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    if (pinnedRef.current) {
      el.scrollTo({ top: el.scrollHeight });
    }
  }, []);

  // 监听滚动，动态更新 pinnedRef
  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;

    const handleScroll = () => {
      const distanceToBottom = el.scrollHeight - (el.scrollTop + el.clientHeight);
      pinnedRef.current = distanceToBottom <= thresholdPx;
    };

    el.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => {
      el.removeEventListener('scroll', handleScroll);
    };
  }, []);

  const location = useLocation();
  const [searchParams] = useSearchParams();

  const conversationId =
    (location.state as any)?.conversation_id ||
    searchParams.get('conversation_id') ||
    '';

  if (conversationId && !convId) {
    convId = conversationId;
  }

  const conversationTitle: string | undefined =
    (location.state as any)?.title ||
    searchParams.get('title') ||
    undefined;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchConversation = useCallback(async (cid: string) => {
    if (!cid) return;
    setLoading(true);
    setError(null);
    try {
      const ConvUrl = `${API_BASE}/api/conversation/${cid}`;
      const res = await fetch(ConvUrl, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const json = await res.json();

      if (!res.ok || json?.code !== 200) {
        throw new Error(json?.message || '接口返回异常');
      }

      const rawMsgs: any[] = json?.data?.messages ?? [];
      rawMsgs.sort((a, b) => (a?.index ?? 0) - (b?.index ?? 0));

      const mapped: ChatItem[] = [];
      let autoId = 1;

      rawMsgs.forEach((m: any) => {
        const baseRole = m?.speaker_type === 'assistant' ? 'ai' : 'user';
        const baseName = m?.speaker_type === 'assistant' ? 'Agent AI助手' : '我';
        const baseTime = formatTimeFromISO(m?.created_at);
        const rawContent = m?.content;
        const text = String(rawContent ?? '');
        const trimmed = text.trim();
        // （1）判断是否为 JSON 列表形式的 content
        if (trimmed.startsWith('[{') && trimmed.endsWith('}]')) {
          let arr: any[] | null = null;
          try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed)) {
              arr = parsed;
            }
          } catch {
            arr = null;
          }
          // （3）仅当 type 为 output_msg 或 interrupt 时，使用内层 content 新增 ChatItem
          if (arr) {
            let firstAiBubble = true;
            arr.forEach((item: any) => {
              const t = item?.type;
              if (t === 'output_msg' || t === 'interrupt') {
                const chatItem: ChatItem = {
                  id: autoId++,
                  role: baseRole,
                  name: baseName,
                  time: baseTime,
                  text: String(item?.content ?? ''),
                };
                // ✅ 参考 STREAM_URL 逻辑：同一次 assistant 多个气泡，只有第一个展示头像/标题/时间
                if (baseRole === 'ai' && !firstAiBubble) {
                  chatItem.isBreakMessage = true;
                }
                mapped.push(chatItem);
                firstAiBubble = false;
              }
            });
            return; // 该 message 已按列表形式处理，不再按纯字符串处理
          }
        }
        // （2）纯字符串类型 content，保持原有逻辑新增 ChatItem
        mapped.push({
          id: autoId++,
          role: baseRole,
          name: baseName,
          time: baseTime,
          text,
        });
      });

      setMessages(mapped);
      // 🔊 新增：把 /api/conversation 返回的 messages 广播给 ExecPanel，只发一次
      try {
        emitStreamData({
          type: 'conversation_loaded',
          content: JSON.stringify(rawMsgs || [])
        });
      } catch {}
      requestAnimationFrame(() => {
        const el = chatScrollRef.current;
        if (el) el.scrollTo({ top: el.scrollHeight });
        pinnedRef.current = true;
      });
    } catch (e: any) {
      setError(e?.message || '获取会话失败');
    } finally {
      setLoading(false);
    }
  }, [token, emitStreamData]);

  useEffect(() => {
    fetchConversation(conversationId);
  }, [conversationId, fetchConversation]);

  // —— 接收来自其他页面通过 state 传入的“Message”（新结构），以及 query ?msg= 兜底 —— /
  const incomingFromState: Message | undefined = (location.state as any)?.Message as Message | undefined;
  const incomingFromQuery: string | undefined = searchParams.get('msg') || undefined;

  // 一个 AbortController 的 ref，用来中止上一次的流式请求
  const streamAbortRef = useRef<AbortController | null>(null);

  // 记录“当前这一轮流式输出”的 AI ChatItem id（每轮创建一个全新气泡）
  const currentAIItemIdRef = useRef<number | null>(null);

  // ✅ 新增：status 流程是否处于 active（start -> working... -> success/failed）
  const statusFlowActiveRef = useRef<boolean>(false);

  // 创建一个新的 AI 流式 ChatItem，并返回其 id
  const createAIStreamingItem = useCallback((options?: { isBreakMessage?: boolean; aiIconType?: 'check' | 'spinner' | 'failed'; iconOnly?: boolean }) => {
    const newId = Date.now() + Math.floor(Math.random() * 1000);
    const aiItem: ChatItem = {
      id: newId,
      role: 'ai',
      name: 'Agent AI助手',
      time: nowHMS(),
      text: '',
      aiIconType: options?.aiIconType || 'check',
      iconOnly: !!options?.iconOnly,
      ...(options || {}),
    };
    setMessages(prev => [...prev, aiItem]);
    requestAnimationFrame(scrollToBottomIfPinned);
    return newId;
  }, [scrollToBottomIfPinned]);

  // 仅更新“当前流式气泡”的文本
  const upsertAIStreamingItem = useCallback((nextText: string) => {
    const targetId = currentAIItemIdRef.current;
    if (targetId == null) return;
    setMessages(prev => {
      const idx = prev.findIndex(x => x.id === targetId && x.role === 'ai');
      if (idx < 0) return prev;
      const copy = [...prev];
      copy[idx] = { ...copy[idx], text: nextText };
      return copy;
    });
    requestAnimationFrame(scrollToBottomIfPinned);
  }, [scrollToBottomIfPinned]);

  // ✅ 新增：更新“当前流式气泡”的元信息（图标/是否仅图标等）
  const patchAIStreamingItem = useCallback((patch: Partial<ChatItem>) => {
    const targetId = currentAIItemIdRef.current;
    if (targetId == null) return;
    setMessages(prev => {
      const idx = prev.findIndex(x => x.id === targetId && x.role === 'ai');
      if (idx < 0) return prev;
      const copy = [...prev];
      copy[idx] = { ...copy[idx], ...patch };
      return copy;
    });
    requestAnimationFrame(scrollToBottomIfPinned);
  }, [scrollToBottomIfPinned]);

  // 取出并“只消费一次”上传的文件
  const getAndClearUploadFilesOnce = () => {
    const arr = Array.isArray(window.__DA_UPLOAD_FILES__) ? window.__DA_UPLOAD_FILES__ : [];
    if (arr && arr.length > 0) {
      const copy = [...arr];
      window.__DA_UPLOAD_FILES__ = undefined;
      return copy;
    }
    return [] as File[];
  };

  // 发起 NDJSON 流式请求（multipart/form-data，附带 file_upload）
  const startStreamingFromMessage = useCallback(async (msg: Message) => {
    // 中止之前未完成的流式请求
    if (streamAbortRef.current) {
      try { streamAbortRef.current.abort(); } catch {}
    }

    const messageText = (msg.text ?? '').toString();
    if (!messageText.trim()) return;

    const controller = new AbortController();
    streamAbortRef.current = controller;

    // ✅ 本轮开始：不预创建 AI 气泡；等到收到 status/start 或有 content 再创建
    currentAIItemIdRef.current = null;
    statusFlowActiveRef.current = false;

    try {
      emitStreamData({ type: 'stream_start', content: messageText });

      const agentIdToUse = AGENT_ID;
      const form = new FormData();
      form.append('message', messageText);
      if (agentIdToUse) form.append('agent_id', agentIdToUse);
      if (convId) form.append('conversation_id', convId);
      if (checkpointId || msg.checkpoint_id) form.append('checkpoint_id', (msg.checkpoint_id || checkpointId || '').toString());
      form.append('stream', 'true');

      // 附带文件
      const files = getAndClearUploadFilesOnce();
      if (files.length > 0) {
        files.forEach((file) => {
          form.append('file_upload', file, file.name);
        });
      }

      console.log('[Dialogue] 将以 multipart/form-data 发送：', {
        message: messageText,
        agent_id: agentIdToUse,
        conversation_id: convId || undefined,
        checkpoint_id: checkpointId || msg.checkpoint_id || undefined,
        files_count: files.length
      });

      console.log('body ', form);

      const fetchPromise = fetch(STREAM_URL, {
        method: 'POST',
        headers: {
          'Accept': 'text/event-stream',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: form,
        signal: controller.signal,
      });

      if (checkpointId) {
        checkpointId = '';
      }

      const res = await fetchPromise;

      if (!res.ok || !res.body) {
        throw new Error(`流式接口异常：${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let acc = '';
      let shouldStartNewMessage = false;

      // 跟踪“本轮是否已经创建过 AI 气泡”（用于 isBreakMessage）
      let hasAiBubbleInThisRound = false;

      const startNewAiBubble = (opts: { aiIconType?: 'check' | 'spinner' | 'failed'; iconOnly?: boolean }) => {
        acc = '';
        currentAIItemIdRef.current = createAIStreamingItem({
          isBreakMessage: hasAiBubbleInThisRound,
          aiIconType: opts.aiIconType || 'check',
          iconOnly: !!opts.iconOnly,
        });
        hasAiBubbleInThisRound = true;
        shouldStartNewMessage = false;
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          emitStreamData({ type: 'done', done: true });
          break;
        }

        const rawBytes = value;
        const rawText = decoder.decode(rawBytes, { stream: true });
        emitStreamData({ type: 'raw_chunk', content: rawText });

        buffer += rawText;

        while (true) {
          const idx = buffer.indexOf('\n');
          if (idx < 0) break;
          const raw = buffer.slice(0, idx).trim();
          const line = raw.startsWith('data: ') ? raw.slice(6) : raw;
          buffer = buffer.slice(idx + 1);

          if (line === '[DONE]') {
            emitStreamData({ type: 'done', done: true });
            continue;
          }

          try {
            const obj = JSON.parse(line);
            emitStreamData({
              type: obj.type || 'message',
              content: String(obj.content) || ''
            });

            const tp = String(obj.type);
            const st: string | undefined = (obj && obj.status != null) ? String(obj.status) : undefined;
            const contentStr = (obj && obj.content != null) ? String(obj.content) : '';
            const hasContent = !!(contentStr && contentStr.trim().length > 0);

            // 根据服务端 type 控制“发送”按钮可用性（保持原逻辑）
            if (tp === 'start') {
              setSendDisabled(true);
              setEnterKeyDisabled(true);
              convId = String(obj.conversation_id || convId || '');
            }

            if (tp === 'complete') {
              setSendDisabled(false);
              setEnterKeyDisabled(false);
              // ✅ 兜底：如果还有未结束的 status 流程，强制标记为失败
              if (statusFlowActiveRef.current && currentAIItemIdRef.current != null) {
                statusFlowActiveRef.current = false;
                patchAIStreamingItem({ aiIconType: 'failed', iconOnly: false });
              }
            }

            // ✅ 新增：status 状态机（影响图标与 AI 气泡展示，仅处理 type=output_msg）
            if (tp === 'output_msg') {
              if (st === 'start') {
                // start 瞬间：出现彩虹转圈图标；通常无 content，不展示气泡内容
                statusFlowActiveRef.current = true;
                startNewAiBubble({ aiIconType: 'spinner', iconOnly: !hasContent });
              } else if (st === 'working') {
                // working：保持转圈；仅在 start 之后才生效
                if (statusFlowActiveRef.current) {
                  if (currentAIItemIdRef.current == null || shouldStartNewMessage) {
                    startNewAiBubble({ aiIconType: 'spinner', iconOnly: !hasContent });
                  } else {
                    patchAIStreamingItem({ aiIconType: 'spinner' });
                    if (hasContent) patchAIStreamingItem({ iconOnly: false });
                  }
                }
              } else if (st === 'success' || st === 'failed') {
                // success/failed 瞬间：结束流程；图标转为绿√或红×（仅处理第一次）
                if (statusFlowActiveRef.current) {
                  statusFlowActiveRef.current = false;
                  const icon = (st === 'success') ? 'check' : 'failed';

                  if (currentAIItemIdRef.current == null || shouldStartNewMessage) {
                    startNewAiBubble({ aiIconType: icon, iconOnly: !hasContent });
                  } else {
                    patchAIStreamingItem({ aiIconType: icon });
                    if (hasContent) patchAIStreamingItem({ iconOnly: false });
                  }
                }
              }
            }

            // break 后的第一条可见内容：换一个全新 AI 泡泡（保持原始分段逻辑）
            if (tp === "break") {
              shouldStartNewMessage = true;
              // break 视为一个分段：如果仍有未结束的 status 流程，强制标记为失败，避免 spinner 串到下一段
              if (statusFlowActiveRef.current && currentAIItemIdRef.current != null) {
                statusFlowActiveRef.current = false;
                patchAIStreamingItem({ aiIconType: 'failed', iconOnly: false });
              }
            }

            // ✅ 内容展示：当 content 非空开始展示气泡；流程 active 时图标保持转圈
            // break 后的第一条可见内容：创建新气泡（默认绿√；若 active 则转圈）
            if ((tp === "output_msg" || tp === "interrupt") && hasContent) {
              const desiredIcon: 'check' | 'spinner' | 'failed' = statusFlowActiveRef.current ? 'spinner' : 'check';

              if (currentAIItemIdRef.current == null || shouldStartNewMessage) {
                startNewAiBubble({ aiIconType: desiredIcon, iconOnly: false });
              } else {
                // 如果之前是 icon-only（status=start），此处切换为正常气泡
                patchAIStreamingItem({ iconOnly: false, aiIconType: desiredIcon });
              }

              const ch = contentStr;
              if (ch) {
                for (let i = 0; i < ch.length; i++) {
                  acc += ch[i];
                  await new Promise(resolve => setTimeout(resolve, 10));
                  upsertAIStreamingItem(acc);
                }
              }
            }

            if (tp === 'interrupt') {
              checkpointId = String(obj.checkpoint_id || '');
              const choiceItem: ChatItem = {
                id: Date.now() + Math.floor(Math.random() * 1000),
                role: 'ai',
                name: 'Agent AI助手',
                time: nowHMS(),
                isBreakMessage: true,
                // interruptOptions: ['接受', '不接受'],
                interruptAnswered: false,
                aiIconType: 'check',
              };
              setMessages(prev => [...prev, choiceItem]);
              requestAnimationFrame(scrollToBottomIfPinned);
            }
          } catch {
            // 忽略坏行
          }
        }
      }

      // ✅ 循环结束兜底：如果还有未结束的 status 流程，强制标记为失败
      if (statusFlowActiveRef.current && currentAIItemIdRef.current != null) {
        statusFlowActiveRef.current = false;
        patchAIStreamingItem({ aiIconType: 'failed', iconOnly: false });
      }

      if (buffer.trim()) {
        try {
          const obj = JSON.parse(buffer.trim());
          // 忽略
        } catch {}
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return;
      }
      // 若尚未创建 AI bubble，先创建一个默认失败提示
      if (currentAIItemIdRef.current == null) {
        currentAIItemIdRef.current = createAIStreamingItem({ aiIconType: 'failed', iconOnly: false });
      } else {
        patchAIStreamingItem({ aiIconType: 'failed', iconOnly: false });
      }
      upsertAIStreamingItem(`【流式失败】${err?.message || '未知错误'}`);
    } finally {
      if (streamAbortRef.current === controller) {
        streamAbortRef.current = null;
      }
      // 兜底：异常或无“complete”时，确保按钮不被永远禁用
      setSendDisabled(false);
      setEnterKeyDisabled(false);
      statusFlowActiveRef.current = false;
      currentAIItemIdRef.current = null;
    }
  }, [emitStreamData, token, createAIStreamingItem, upsertAIStreamingItem, patchAIStreamingItem, scrollToBottomIfPinned, AGENT_ID]);

  useEffect(() => {
    if (incomingFromState) {
      const m: ChatItem = {
        id: Date.now(),
        role: incomingFromState.role,
        name: incomingFromState.role === 'ai' ? 'Agent AI助手' : '我',
        time: nowHMS(),
        text: truncateText(incomingFromState.text),
        listItems: incomingFromState.listItems
      };
      setMessages(prev => [...prev, m]);

      setTimeout(() => {
        chatScrollRef.current?.scrollTo({ top: chatScrollRef.current.scrollHeight, behavior: 'smooth' });
        pinnedRef.current = true;
      }, 0);

      if (incomingFromState.role === 'user') {
        startStreamingFromMessage(incomingFromState);
      }
    }

    if (!incomingFromState && incomingFromQuery?.trim()) {
      const m: ChatItem = {
        id: Date.now(),
        role: 'user',
        name: '我',
        time: nowHMS(),
        text: truncateText(incomingFromQuery.trim()),
      };
      setMessages(prev => [...prev, m]);

      setTimeout(() => {
        chatScrollRef.current?.scrollTo({ top: chatScrollRef.current.scrollHeight, behavior: 'smooth' });
        pinnedRef.current = true;
      }, 0);
    }

    try {
      window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
    } catch {}

    return () => {
      if (streamAbortRef.current) {
        try { streamAbortRef.current.abort(); } catch {}
      }
    };
  }, [incomingFromState, incomingFromQuery, startStreamingFromMessage]);

  const handleInterruptChoice = useCallback((msgId: number, choice: '接受' | '不接受') => {
    if (choice === '不接受') {
      setSendDisabled(false);
      setEnterKeyDisabled(false);
      setMessages(prev => {
        const updated = prev.map(m => m.id === msgId
          ? { ...m, interruptAnswered: true, selectedOption: choice }
          : m
        );
        const userItem: ChatItem = {
          id: Date.now() + Math.floor(Math.random() * 1000),
          role: 'user',
          name: '我',
          time: nowHMS(),
          text: choice,
        };
        const aiHintItem: ChatItem = {
          id: Date.now() + Math.floor(Math.random() * 1000),
          role: 'ai',
          name: 'Agent AI助手',
          time: nowHMS(),
          text: '请在下方输入框输入您的修改内容',
          aiIconType: 'check',
        };
        return [...updated, userItem, aiHintItem];
      });
      requestAnimationFrame(scrollToBottomIfPinned);
      return;
    }

    // choice === '接受'
    setMessages(prev => {
      const updated = prev.map(m => m.id === msgId
        ? { ...m, interruptAnswered: true, selectedOption: choice }
        : m
      );
      const userItem: ChatItem = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        role: 'user',
        name: '我',
        time: nowHMS(),
        text: choice,
      };
      return [...updated, userItem];
    });
    requestAnimationFrame(scrollToBottomIfPinned);

    const nextMsg: Message = {
      user_id: '1',
      role: 'user',
      text: '接受',
      agent_id: AGENT_ID,
      conv_id: convId,
      checkpoint_id: checkpointId,
    };
    startStreamingFromMessage(nextMsg);
  }, [scrollToBottomIfPinned, startStreamingFromMessage, AGENT_ID]);

  const addMyMessage = () => {
    const text = input.trim();
    if (!text || sendDisabled || enterKeyDisabled) return;
    setInput('');

    const myMsg: ChatItem = {
      id: Date.now(),
      role: 'user',
      name: '我',
      time: nowHMS(),
      text,
    };
    setMessages(prev => [...prev, myMsg]);

    setTimeout(() => {
      chatScrollRef.current?.scrollTo({ top: chatScrollRef.current.scrollHeight, behavior: 'smooth' });
      pinnedRef.current = true;
    }, 0);

    const msg: Message = {
      user_id: '1',
      role: 'user',
      text,
      agent_id: AGENT_ID,
      conv_id: convId,
      checkpoint_id: checkpointId,
    };
    startStreamingFromMessage(msg);
  };

  const headerItem: ChatItem = useMemo(() => ({
    id: -1,
    role: 'ai',
    name: 'Agent AI助手',
    time: nowHMS(),
    text: '您好，我是您的智能对话助手。有什么我可以帮助您的吗?无论您有关于数据处理、模型训练还是系统集成的问题，都可以随时向我提问。',
    aiIconType: 'check',
  }), []);

  const shouldSkipEmptyAIBubble = (m: ChatItem) => {
    if (m.role !== 'ai') return false;
    const hasText = !!(m.text && m.text.trim().length > 0);
    const hasList = Array.isArray(m.listItems) && m.listItems.length > 0;
    const hasChoices = Array.isArray(m.interruptOptions) && m.interruptOptions.length > 0;

    // ✅ iconOnly 或 spinner/failed 即使没文字也要显示（用于 status=start 等）
    const hasIconOnly = !!m.iconOnly;
    const hasStatusIcon = (m.aiIconType === 'spinner' || m.aiIconType === 'failed');

    return !hasText && !hasList && !hasChoices && !hasIconOnly && !hasStatusIcon;
  };

  const renderedMessages = useMemo(() => {
    const all = [headerItem, ...messages];
    return all
      .filter(m => !shouldSkipEmptyAIBubble(m))
      .map(m => {
        const iconType = (m.role === 'ai') ? (m.aiIconType || 'check') : 'check';
        const iconCls =
          iconType === 'spinner' ? 'is-spinner' :
          iconType === 'failed' ? 'is-failed' : 'is-check';
        const iconText =
          iconType === 'failed' ? '×' :
          iconType === 'spinner' ? '' : '✓';

        return (
          <div key={m.id} className={`msg ${m.role === 'user' ? 'right' : 'left'}`}>
            {
              !m.isBreakMessage && (
                <div className="msg-meta">
                  <span className="avatar">{m.role === 'ai' ? <IconRobot/> : <IconUser/>}</span>
                  <span className="name">{m.name}</span>
                  <span className="time">{m.time}</span>
                </div>
              )
            }
            <div className={`bubble ${m.role === 'user' ? 'user-bubble' : 'ai-bubble'} ${m.role === 'ai' && m.iconOnly ? 'icon-only' : ''}`}>
              {m.role === 'ai' && (
                <span className={`ai-check-icon ${iconCls}`} aria-hidden="true">{iconText}</span>
              )}

              {Array.isArray(m.interruptOptions) && m.interruptOptions.length > 0 ? (
                <div className="interrupt-choice">
                  <div className="choice-row">
                    {m.interruptOptions.map((opt) => (
                      <label
                        key={opt}
                        className={`choice-option ${m.selectedOption === opt ? 'selected' : ''} ${m.interruptAnswered ? 'disabled' : ''}`}
                      >
                        <input
                          type="radio"
                          name={`interrupt-${m.id}`}
                          value={opt}
                          checked={m.selectedOption === opt}
                          disabled={!!m.interruptAnswered}
                          onChange={() => handleInterruptChoice(m.id, opt as '接受' | '不接受')}
                        />
                        <span className="label">{opt}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ) : m.listItems ? (
                <ul className="check-list">
                  {m.listItems.map((t, idx) => (
                    <li key={idx}><span className="emoji">✅</span>{t}</li>
                  ))}
                </ul>
              ) : (
                m.iconOnly ? null : (
                  m.role === 'ai' ? (
                    <div className="md-content">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          a: ({node, ...props}) => (
                            <a {...props} target="_blank" rel="noopener noreferrer" />
                          ),
                        }}
                      >
                        {m.text || ''}
                      </ReactMarkdown>
                    </div>
                  ) : (
                      <div className="md-content">
                        {m.text}
                      </div>
                  )
                )
              )}
            </div>
          </div>
        );
      });
  }, [messages, headerItem, handleInterruptChoice]);

  return (
    <div className="dialogue-panel-root">
      <main className="chat-panel">
        <div className="chat-scroll" ref={chatScrollRef}>
          {loading && <div style={{padding:8, fontSize:12, color:'var(--muted)'}}>加载中…</div>}
          {!loading && error && <div style={{padding:8, fontSize:12, color:'#d14343'}}>{error}</div>}
          {!loading && !error && renderedMessages}
        </div>

        <div className="composer">
          <input
            className="text-input"
            placeholder="给 Data Agent 发送消息..."
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !enterKeyDisabled && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
                addMyMessage();
              }
            }}
          />
          <select className="select" value={model} onChange={e => setModel(e.target.value)}>
            <option>DeepSeek</option>
            {/*<option>Qwen2.5-32B</option>*/}
            {/*<option>Qwen2.5-14B</option>*/}
            {/*<option>Qwen2.5-7B</option>*/}
          </select>
          {/*<label className="checkbox">*/}
          {/*  <input*/}
          {/*    type="checkbox"*/}
          {/*    checked={deepThink}*/}
          {/*    onChange={e => setDeepThink(e.target.checked)}*/}
          {/*  />*/}
          {/*  <span>深度思考</span>*/}
          {/*</label>*/}
          <button
            className={`primary-btn send-btn ${sendDisabled ? 'disabled' : ''}`}
            onClick={addMyMessage}
            disabled={sendDisabled}
            title={sendDisabled ? '正在处理：收到 start，等待 complete' : '发送'}
          >
            {sendDisabled ? (
              <>
                <span>思考中</span>
                <span className="loading-spinner" />
              </>
            ) : (
              <>
                发送 <IconPlane className="plane" />
              </>
            )}
          </button>
        </div>
      </main>
    </div>
  );
}
