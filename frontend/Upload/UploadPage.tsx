import React from "react";
import TopBar from "../TopBar/TopBar";
import Sidebar from "../Sidebar/Sidebar";
import UploadPanel from "./UploadPanel";
import "../ChatPage/ChatPage.css";

const UploadPage: React.FC = () => {
  return (
    <div className="white-theme">
      <TopBar />
      <div className="page-layout">
        <Sidebar />
        <UploadPanel />
      </div>
    </div>
  );
};

export default UploadPage;
