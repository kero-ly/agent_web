import React from "react";
import TopBar from "../TopBar/TopBar";
import Sidebar from "../Sidebar/Sidebar";
import MemoryCreator from "./CreatePanel";
import "../ChatPage/ChatPage.css";

const CreateMemory: React.FC = () => {
  return (
    <div className="white-theme">
      <TopBar />
      <div className="page-layout">
        <Sidebar />
        <MemoryCreator />
      </div>
    </div>
  );
};

export default CreateMemory;
