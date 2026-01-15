import React, { useContext, createContext, useState, useRef, useCallback } from 'react';
import TopBar from '../TopBar/TopBar';
import Sidebar from '../Sidebar/Sidebar';
import DialoguePanel from './DialoguePanel';
import ExecPanel from './ExecPanel';
import { ChatContext, ChatContextType, StreamData } from './ChatContext';
import './DialoguePage.css';


const DialoguePage: React.FC = () => {
  // 使用 ref 存储订阅者，避免重新渲染
  const listenersRef = useRef<Set<(data: StreamData) => void>>(new Set());

  // 订阅流数据
  const subscribeToStream = useCallback((callback: (data: StreamData) => void) => {
    listenersRef.current.add(callback);
    
    // 返回取消订阅的函数
    return () => {
      listenersRef.current.delete(callback);
    };
  }, []);

  // 发送流数据给所有订阅者
  const emitStreamData = useCallback((data: StreamData) => {
    listenersRef.current.forEach(listener => {
      try {
        listener(data);
      } catch (error) {
        console.error('Error in stream listener:', error);
      }
    });
  }, []);

  const contextValue: ChatContextType = {
    subscribeToStream,
    emitStreamData,
  };


  return (
    <ChatContext.Provider value={contextValue}>
      <div className='white-theme'>
        {/* Top bar */}
        <TopBar />
        <div className="page-layout">
          {/* Sidebar */}
          <Sidebar />

          {/* Dialogue Panel */}
          <DialoguePanel />

          {/* Execution Panel */}
          <ExecPanel />
        </div>
      </div>    
    </ChatContext.Provider>
  );
}

export default DialoguePage;
