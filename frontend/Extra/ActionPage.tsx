import React from "react";
import TopBar from "../TopBar/TopBar";
import Sidebar from "../Sidebar/Sidebar";
import OntologyActor from "./ActionPanel";
import "../ChatPage/ChatPage.css";

const ActionOntology: React.FC = () => {
  return (
    <div className="white-theme">
      <TopBar />
      <div className="page-layout">
        <Sidebar />
        <OntologyActor />
      </div>
    </div>
  );
};

export default ActionOntology;