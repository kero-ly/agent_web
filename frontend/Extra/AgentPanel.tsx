import React, { useState, useEffect, useRef } from "react";
import { IconPlane, IconRobot, IconUser } from '../Icons/Icons';
import { JWT_TOKEN } from "../Constants";
import { useConversationStore } from './ConversationStore';
import 'katex/dist/katex.min.css'; // 引入KaTeX的样式
import OntologyQueryViewer from './OntologyQueryViewer';
import "./AgentPanel.css";

const API_BASE = "http://10.50.93.221:8001";

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
  const match = document.cookie.match(new RegExp('(?:^|; )' + escaped + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

type Role = "assistant" | "user";
interface ChatItem {
  id: string;
  role: Role;
  content: string;
  time: string;
}

const AgentChat: React.FC = () => {
  const token = '';
  // const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
  // if (!token) {
  //   throw new Error('未找到 jwt_token，鉴权失败');
  // }

  const [message, setMessage] = useState("");
  const [isOntologyEnabled, setIsOntologyEnabled] = useState(true);
  const dialogueRef = useRef<HTMLDivElement | null>(null);

  // 从 store 获取 chats 和相关方法
  const chats = useConversationStore((state) => state.chats);
  const addUserMessage = useConversationStore((state) => state.addUserMessage);
  const addAssistantMessage = useConversationStore((state) => state.addAssistantMessage);
  const initializeWithWelcome = useConversationStore((state) => state.initializeWithWelcome);

  const handleMessageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setMessage(e.target.value);
  };

  const nowStr = () =>
    new Date().toLocaleTimeString('zh-CN', { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });

  useEffect(() => {
    initializeWithWelcome();
  }, [initializeWithWelcome]);

  // useEffect(() => {
  //   // 新消息自动滚动到底
  //   if (dialogueRef.current) {
  //     dialogueRef.current.scrollTop = dialogueRef.current.scrollHeight;
  //   }
  // }, [chats]);

  const shouldAutoScrollRef = useRef(true);

  const handleScroll = () => {
    const el = dialogueRef.current;
    if (!el) return;

    // 计算距离底部的距离：内容总高度 - 卷去的高度 - 视口高度
    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;

    // 设定一个阈值（比如 20px），防止因为计算精度问题导致判断失误
    // 如果距离底部 < 20px，说明用户在最下面, 则开启自动滚动
    // 如果用户往上滑了，距离 > 20px, 则关闭自动滚动
    const isAtBottom = distanceToBottom < 20;
    shouldAutoScrollRef.current = isAtBottom;
  };

  useEffect(() => {
    const el = dialogueRef.current;
    if (el && shouldAutoScrollRef.current) {
      // 只有当开关开启时，才执行滚动
      el.scrollTop = el.scrollHeight;
    }
  }, [chats]);

  const handleStreamResponse = async (token: string, url: string) => {
    const { addStreamingMessage, updateMessageContent, finishStreamingMessage } = useConversationStore.getState();
    
    // 1. 创建一条空的消息记录，获取其ID
    const messageId = addStreamingMessage();
    
    try {
      const response = await fetch(url, {
        method: "GET",
        headers: {
          accept: "application/json,text/plain",
          Authorization: `Bearer ${token}`,
        },
      });
  
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
  
      // 2. 获取响应体的ReadableStream
      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error("Response body is not readable");
      }
  
      const decoder = new TextDecoder();
      let accumulatedContent = '';
      
      // 3. 逐步读取流数据
      while (true) {
        const { done, value } = await reader.read();
        
        if (done) {
          // 流读取完成
          finishStreamingMessage(messageId, accumulatedContent);
          break;
        }
        
        // 解码当前chunk并追加到已累积的内容
        const chunk = decoder.decode(value, { stream: true });
        accumulatedContent += chunk;
        
        // 4. 实时更新到Zustand store
        updateMessageContent(messageId, accumulatedContent);
        
        // 可选：添加微小延迟以避免过于频繁的更新
        // await new Promise(resolve => setTimeout(resolve, 10));
      }
    } catch (error) {
      console.error('Streaming error:', error);
      // 发生错误时，可以设置错误状态
      // updateMessageContent(messageId, `Error: ${error.message}`);
    }
  };

  const handleSendMessage = async () => {
    const text = message.trim();
    if (!text) return;

    // 1) 先加入“我”的气泡
    const me: ChatItem = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
      time: nowStr(),
    };
    addUserMessage(text);
    setMessage("");

    // 2) 拉取 Agent 回复，流式返回
    const url = `${API_BASE}/api/v1/ontology/ontology-chat?use_ontology=${isOntologyEnabled}&message=${encodeURIComponent(text)}`;
    await handleStreamResponse(token, url);
    };

  const handleOntologyToggle = () => {
    setIsOntologyEnabled(prev => !prev);
  };

  return (
    <section className="ontology-panel">
      {/* <header className="ont-header">
        <h2>Agent对话</h2>
      </header> */}

      <div className="ont-dialogue" ref={dialogueRef} onScroll={handleScroll}>
        <div className="messages">
          {chats.map(item => (
            <div key={item.id} className={`msg-row ${item.role === "user" ? "user" : "assistant"}`}>
              <div className="msg-meta">
                <span className={`avatar ${item.role}`}>{item.role === "user" ? <IconUser/> : <IconRobot/>}</span>
                <span className="name">{item.role === "user" ? "我" : "Agent AI助手"}</span>
                <span className="time">{item.time}</span>
              </div>
              <div className="markdown-bubble">
                <OntologyQueryViewer content={item.content} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Input Section */}
      <div className="input-section">
        <input
          type="text"
          value={message}
          onChange={handleMessageChange}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleSendMessage();
            }
          }}
          placeholder="给 Data Agent 发送消息..."
          className="message-input"
        />
        <button onClick={handleSendMessage} className="toggle-btn is-active">
          <IconPlane className="plane" />发送 
        </button>
        {/* 启用Ontology
        <label className="ontology-label">
          <div
            className={`ontology-switch ${isOntologyEnabled ? 'enabled' : ''}`}
            onClick={handleOntologyToggle}
          />
        </label> */}
      </div>
    </section>
  );
};

export default AgentChat;
