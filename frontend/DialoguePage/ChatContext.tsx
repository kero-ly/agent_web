import { createContext } from 'react';

// 定义流数据类型
export interface StreamData {
  type: string;
  content?: string;
  error?: string;
  done?: boolean;
}

// 定义 Context 类型
export interface ChatContextType {
  // 订阅流数据的方法
  subscribeToStream: (callback: (data: StreamData) => void) => () => void;
  // 发送流数据的方法
  emitStreamData: (data: StreamData) => void;
}

// 创建 Context
export const ChatContext = createContext<ChatContextType>({
  subscribeToStream: () => () => {},
  emitStreamData: () => {}
});
