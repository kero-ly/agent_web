import React from "react";
import TopBar from "../TopBar/TopBar";
import Sidebar from "../Sidebar/Sidebar";
import Chat from "../ChatPanel/ChatPanel";
import "./ChatPage.css";

const ChatPage: React.FC = () => {
  return (
    <div className="white-theme">
      <TopBar />
      <div className="page-layout">
        <Sidebar />
        <Chat />
        {/* 如需右栏 ExecPanel，将 Chat 的跨列改回只占第2列即可 */}
      </div>
    </div>
  );
};

export default ChatPage;
