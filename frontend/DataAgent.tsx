// DataAgent.tsx
import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import ChatPage from './ChatPage/ChatPage';
import DialoguePage from './DialoguePage/DialoguePage';
import Login from "./Login/Login";
import MCPPage from "./MCPPage/MCPPage";
import AgentPage from "./AgentPage/AgentPage";
import UploadDataPage from './Upload/UploadDataPage';
import UploadPage from './Extra/UploadPage';
import CreateMemory from './Memory/CreateMemory';
import EditMemory from './Memory/EditMemory';
import QuickStart from './QuickStart/QuickStart';
import EditHistory from "./History/HistoryPage";
import EditOntology from "./Ontology/OntologyPage";
import ExtractOntology from "./Extra/ExtractPage";
import InstanceOntology from "./Extra/InstancePage";
import ActionOntology from "./Extra/ActionPage";
import UpdateOntology from "./Extra/UpdatePage";
import ChatAgent from "./Extra/AgentPage";


function DataAgent() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/chat" element={<ChatPage />} />
        <Route path="/dialogue" element={<DialoguePage />} />
        <Route path="/upload" element={<UploadPage />} />
        <Route path="/upload-data" element={<UploadDataPage />} />
        <Route path="/manage" element={<CreateMemory />} />
        <Route path="/edit" element={<EditMemory />} />
        <Route path="/mcp" element={<MCPPage />} />
        <Route path="/agent" element={<AgentPage />} />
        <Route path="/start" element={<QuickStart />} />
        <Route path="/history" element={<EditHistory />} />
        <Route path="/ontology" element={<EditOntology />} />
        <Route path="/extract" element={<ExtractOntology />} />
        <Route path="/instance" element={<InstanceOntology />} />
        <Route path="/action" element={<ActionOntology />} />
        <Route path="/update" element={<UpdateOntology />} />
        <Route path="/agent-chat" element={<ChatAgent />} />
        {/* 404 页面 */}
        <Route path="*" element={
          <div className="page">
            <h1>404 - 页面未找到</h1>
            <p>抱歉，您访问的页面不存在。</p>
          </div>
        } />
      </Routes>
    </Router>
  );
}

export default DataAgent;