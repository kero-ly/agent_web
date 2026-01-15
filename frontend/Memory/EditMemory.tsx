import React from "react";
import TopBar from "../TopBar/TopBar";
import Sidebar from "../Sidebar/Sidebar";
import MemoryEditor from "./EditPanel";
import "../ChatPage/ChatPage.css";

const EditMemory: React.FC = () => {
  return (
    <div className="white-theme">
      <TopBar />
      <div className="page-layout">
        <Sidebar />
        <MemoryEditor />
      </div>
    </div>
  );
};

export default EditMemory;
