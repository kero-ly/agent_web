import React from "react";
import TopBar from "../TopBar/TopBar";
import Sidebar from "../Sidebar/Sidebar";
import OntologyExtractor from "./ExtractPanel";
import "../ChatPage/ChatPage.css";

const ExtractOntology: React.FC = () => {
  return (
    <div className="white-theme">
      <TopBar />
      <div className="page-layout">
        <Sidebar />
        <OntologyExtractor />
      </div>
    </div>
  );
};

export default ExtractOntology;