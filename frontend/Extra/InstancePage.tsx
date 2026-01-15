import React from "react";
import TopBar from "../TopBar/TopBar";
import Sidebar from "../Sidebar/Sidebar";
import OntologyInstantiator from "./InstancePanel";
import "../ChatPage/ChatPage.css";

const InstanceOntology: React.FC = () => {
  return (
    <div className="white-theme">
      <TopBar />
      <div className="page-layout">
        <Sidebar />
        <OntologyInstantiator />
      </div>
    </div>
  );
};

export default InstanceOntology;