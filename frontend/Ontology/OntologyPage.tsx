import React from "react";
import TopBar from "../TopBar/TopBar";
import Sidebar from "../Sidebar/Sidebar";
import OntologyEditor from "./OntologyPanel";
import "../ChatPage/ChatPage.css";

const EditOntology: React.FC = () => {
  return (
    <div className="white-theme">
      <TopBar />
      <div className="page-layout">
        <Sidebar />
        <OntologyEditor />
      </div>
    </div>
  );
};

export default EditOntology;