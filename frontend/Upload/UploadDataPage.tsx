import React from "react";
import TopBar from "../TopBar/TopBar";
import Sidebar from "../Sidebar/Sidebar";
import UploadDataPanel from "./UploadDataPanel";
import "../ChatPage/ChatPage.css";

const UploadDataPage: React.FC = () => {
  return (
    <div className="white-theme">
      <TopBar />
      <div className="page-layout">
        <Sidebar />
        <UploadDataPanel />
      </div>
    </div>
  );
};

export default UploadDataPage;
