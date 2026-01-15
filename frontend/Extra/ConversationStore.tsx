// store/conversationStore.ts
import { create } from 'zustand';

type Role = "assistant" | "user";

const nowStr = () =>
    new Date().toLocaleTimeString('zh-CN', { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });

interface ChatItem {
  id: string;
  role: Role;
  content: string;
  time: string;
  isStreaming: boolean;
}

interface ConversationStore {
  chats: ChatItem[];
  hasInitialized: boolean; // 跟踪是否已初始化过欢迎语
  addChat: (chat: ChatItem) => void;
  addUserMessage: (content: string) => void;
  addAssistantMessage: (content: string) => void;
  // 为流式消息创建一条新记录，返回消息ID
  addStreamingMessage: () => string;
  // 更新正在流式输出的消息
  updateMessageContent: (id: string, content: string) => void;
  finishStreamingMessage: (id: string, finalContent: string) => void;
  clearChats: () => void;
  initializeWithWelcome: () => void;
}

export const useConversationStore = create<ConversationStore>((set, get) => ({
  chats: [],
  hasInitialized: false,
  
  addChat: (chat) => {
    set((state) => ({ 
      chats: [...state.chats, chat] 
    }));
  },
  
  addUserMessage: (content: string) => {
    const newChat: ChatItem = {
      id: Date.now().toString() + Math.random().toString().slice(2),
      role: "user",
      content,
      time: nowStr(),
      isStreaming: false,
    };
    set((state) => ({ 
      chats: [...state.chats, newChat] 
    }));
  },
  
  addAssistantMessage: (content: string) => {
    const newChat: ChatItem = {
      id: Date.now().toString() + Math.random().toString().slice(2),
      role: "assistant",
      content,
      time: nowStr(),
      isStreaming: false,
    };
    set((state) => ({ 
      chats: [...state.chats, newChat] 
    }));
  },
  
  clearChats: () => {
    set({ chats: [], hasInitialized: false });
  },
  
  addStreamingMessage: () => {
    const id = Date.now().toString() + Math.random().toString().slice(2);
    const newMessage: ChatItem = {
      id,
      role: 'assistant',
      content: '', // 初始为空
      time: nowStr(),
      isStreaming: true, // 标记正在流式传输
    };
    
    set(state => ({
      chats: [...state.chats, newMessage]
    }));
    
    return id;
  },

  updateMessageContent: (id: string, content: string) => {
    set(state => ({
      chats: state.chats.map(chat => 
        chat.id === id ? { ...chat, content } : chat
      )
    }));
  },
  
  finishStreamingMessage: (id: string, finalContent: string) => {
    set(state => ({
      chats: state.chats.map(chat => 
        chat.id === id ? { 
          ...chat, 
          content: finalContent,
          isStreaming: false // 移除流式标记
        } : chat
      )
    }));
  },

  initializeWithWelcome: () => {
    const { chats, hasInitialized } = get();
    // 如果没有历史对话且未初始化过欢迎语，则添加欢迎语
    if (chats.length === 0 && !hasInitialized) {
      const welcome: ChatItem = {
        id: "welcome",
        role: "assistant",
        time: nowStr(),
        content:
          "您好，我是您的智能对话助手。有什么我可以帮助您的吗?无论您有关于数据处理、模型训练还是系统集成的问题，都可以随时向我提问。",
        isStreaming: false,
      };
      set({ 
        chats: [welcome],
        hasInitialized: true 
      });
    }
  },
}));