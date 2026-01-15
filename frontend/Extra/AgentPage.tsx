import React from "react";
import TopBar from "../TopBar/TopBar";
import Sidebar from "../Sidebar/Sidebar";
import AgentChat from "./AgentPanel";
import "../ChatPage/ChatPage.css";

const ChatAgent: React.FC = () => {
  return (
    <div className="white-theme">
      <TopBar />
      <div className="page-layout">
        <Sidebar />
        <AgentChat />
      </div>
    </div>
  );
};

export default ChatAgent;