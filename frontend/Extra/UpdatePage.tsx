import React from "react";
import TopBar from "../TopBar/TopBar";
import Sidebar from "../Sidebar/Sidebar";
import OntologyUpdator from "./UpdatePanel";
import "../ChatPage/ChatPage.css";

const UpdateOntology: React.FC = () => {
  return (
    <div className="white-theme">
      <TopBar />
      <div className="page-layout">
        <Sidebar />
        <OntologyUpdator />
      </div>
    </div>
  );
};

export default UpdateOntology;