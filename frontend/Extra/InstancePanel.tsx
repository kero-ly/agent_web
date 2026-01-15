import React, { useMemo, useRef, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { JWT_TOKEN } from "../Constants";
import { useInstanceStore } from './InstanceStore';
import { Button } from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';
import Select from 'react-select';
import { OptionType, selectorStyles, CustomSingleValue, CustomPlaceholder } from "./SelectorStyle";
import InstanceDetailEditor from "./InstanceDetailEditor";
import OntologyActor from "./ActionPanel";
import { mapEntityNameEn2Zh } from "./EntityMapper";
import SelectorSearchable from "./SelectorSearchable";
import "./InstancePanel.css";
import "./UpdatePanel.css";
// import "./UpdatePanel.module.css";

const API_BASE = "http://10.50.93.221:8001";


function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
  const match = document.cookie.match(new RegExp('(?:^|; )' + escaped + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

/** 注入 <base href>，使 HTML 内相对路径资源能在 blob 文档里正确解析 */
function injectBaseHref(html: string, baseHref: string): string {
  if (!html) return html;
  if (/<base\s[^>]*href=/i.test(html)) return html;
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (m) => `${m}\n<base href="${baseHref}">`);
  }
  return `<head><base href="${baseHref}"></head>${html}`;
}

function makeSandboxUrlFromHtml(html: string, baseHref: string): string {
  const withBase = injectBaseHref(html, baseHref);
  const blob = new Blob([withBase], { type: "text/html" });
  return URL.createObjectURL(blob);
}

function getBaseHrefFrom(endpoint: string) {
  try {
    const u = new URL(endpoint);
    u.pathname = '/';
    u.search = '';
    u.hash = '';
    return u.toString();
  } catch {
    return '/';
  }
}

type PageStatus = "initial" | "instantiated" | "configured";

const GRAPH_ENDPOINT = `${API_BASE}/api/v1/ontology/visualization-v2?type=graph`;
const ACTION_ENDPOINT = `${API_BASE}/api/v1/ontology/visualization-v2?type=action`;

const OntologyInstantiator: React.FC = () => {
  const [mode, setMode] = useState<"init" | "update" | "action" | "datasource">("init"); // 实例化本体、更新实例、执行action、修改数据源

  const [query, setQuery] = useState("");
  const [output, setOutput] = useState("等待执行输出。");
  const [emptyHint, setEmptyHint] = useState(
    "本体暂未实例化，请点击“启动实例化”，实例化你的业务知识本体吧！"
  );
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [showActionModal, setShowActionModal] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();

  const token = '';
  // const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
  // if (!token) {
  //   throw new Error('未找到 jwt_token，鉴权失败');
  // }

  const [status, setStatus] = useState<PageStatus>("initial");
  const [iframeUrl, setIframeUrl] = useState<string | null>(null);

  const hasInited = useInstanceStore((state) => state.hasInited);
  const hasConfigured = useInstanceStore((state) => state.hasConfigured);
  const setHasInited = useInstanceStore((state) => state.setHasInited);
  const setHasConfigured = useInstanceStore((state) => state.setHasConfigured);

  // useEffect(() => {
  //   return () => {
  //     if (iframeUrl) URL.revokeObjectURL(iframeUrl);
  //   };
  // }, [iframeUrl]);

  useEffect(() => {
    setIframeUrl(null);
    test();
  }, []);

  const test = () => {
    if (hasConfigured) {
      setStatus("configured");
      fetchAndRenderHtml('action');
    } else if (hasInited) {
      setStatus("instantiated");
      fetchAndRenderHtml('graph');
    }
  }

  const fetchAndRenderHtml = async (type: 'graph' | 'action') => {
    const endpoint = type === 'graph' ? GRAPH_ENDPOINT : ACTION_ENDPOINT;
    const baseHref = getBaseHrefFrom(endpoint);
    try {
      const res = await fetch(endpoint, {
        method: 'GET',
        headers: {
          'accept': 'text/html',
          'Authorization': `Bearer ${token}`
        }
      });
      const text = await res.text();
      const url = makeSandboxUrlFromHtml(text, baseHref);
      setIframeUrl(prev => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    } catch (err) {
      console.error(err);
    }
  };

  const handleRefresh = () => {
    if (status === "instantiated") {
      fetchAndRenderHtml('graph');
      return;
    } else if (status === "configured") {
      fetchAndRenderHtml('action');
      return;
    }
  };

  const handleFullscreen = () => {
    if (status === "instantiated") {
      window.open("http://8.92.9.183:8005/static/icbc/er.html", "_blank", "noopener,noreferrer");
      return;
    } else if (status === "configured") {
      window.open("http://8.92.9.183:8005/static/icbc/3in1.html", "_blank", "noopener,noreferrer");
      return;
    }
  };

  const handleStartInstantiate = async () => {
    setStatus("instantiated");
    await fetchAndRenderHtml('graph');
    setHasInited(true);
    setHasConfigured(false);
  };

  const handleOpenActionModal = () => {
    if (status === "initial") {
      alert("请先启动实例化");
      return;
    }
    if (status !== "instantiated" && status !== "configured") {
      return;
    }
    setSelectedFiles([]); // 清空已选择的文件
    setShowActionModal(true);
  };

  const handleCloseActionModal = () => {
    setShowActionModal(false);
    setIsDraggingFile(false);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const newFiles = Array.from(files);
    setSelectedFiles(prev => [...prev, ...newFiles]);
    e.target.value = "";
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDraggingFile) {
      setIsDraggingFile(true);
    }
    e.dataTransfer.dropEffect = "copy";
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
    const files = e.dataTransfer.files;
    if (!files || files.length === 0) return;
    const newFiles = Array.from(files);
    setSelectedFiles(prev => [...prev, ...newFiles]);
  };

  const handleClickUploadArea = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleConfirmUpload = () => {
    if (selectedFiles.length === 0) {
      alert("上传文件为空！");
      return;
    }
    setShowActionModal(false);
    setIsDraggingFile(false);
    setStatus("configured");
    setHasConfigured(true);
    fetchAndRenderHtml('action');
  };

  const [datasourceHint, setDatasourceHint] = useState(
    "暂无修改，请点击右上角 “执行数据源修改” ，修改你的数据源信息吧！"
  );

  const handleUpdateDatasource = async () => {
    try {
      setDatasourceHint("正在修改数据源......")
      const res = await fetch(`${API_BASE}/api/v1/ontology/update-datasource`, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify([])
      });

      const json = await res.json();
      const code = json?.code || {};
      if (code === 200) {
        setDatasourceHint("数据源修改成功！");
      } else {
        setDatasourceHint("修改数据源失败！");
      }

    } catch (e: any) {
      console.log('修改数据源失败: ', e);
      setDatasourceHint("修改数据源失败！");
    }
  };

  // --------- 子组件：查询实例页面 ------------
  const OntologyUpdator: React.FC = () => {
    const [selectedEntity, setSelectedEntity] = useState<string>("");
    // const [selectedEntityOption, setSelectedEntityOption] = useState<OptionType | null>(null);
    const [selectedInstance, setSelectedInstance] = useState<string>("");
    // const [selectedInstanceOption, setSelectedInstanceOption] = useState<OptionType | null>(null);
    const [showInstance, setShowInstance] = useState<boolean>(false);
    const [showDetail, setShowDetail] = useState<boolean>(false);
    // 当前查询的实例的详情json
    const [instanceJson, setInstanceJson] = useState<JSON | null>(null);
  
    // 实体与实例列表、图HTML blob地址
    const [objectTypes, setObjectTypes] = useState<string[]>([]);
    const [objectNodes, setObjectNodes] = useState<Array<{ id: string; name: string }>>([]);
    const [graphUrl, setGraphUrl] = useState<string | null>(null);
  
    // // 把实体的 id/name 映射为 value/label
    // const entityOptions: OptionType[] = objectTypes.map((t) => ({
    //   value: t,
    //   label: mapEntityNameEn2Zh(t),
    // }));
    // // 把实体实例的 id/name 映射为 value/label
    // const instanceOptions: OptionType[] = objectNodes.map((node) => ({
    //   value: node.id,
    //   label: node.name,
    // }));

    // // 选择实体后触发
    // const handleEntityChange = async (option: OptionType | null) => {
    //   setSelectedEntityOption(option);
    //   if (option?.value) {
    //     setSelectedEntity(option?.value)
    //     await fetchObjectNodes(option?.value);
    //   } else {
    //     setSelectedEntity("");
    //   }
    //   setSelectedInstanceOption(null);
    //   setSelectedInstance("");
    //   setInstanceJson(null);
    // };

    // // 选择实例后触发
    // const handleInstanceChange = (option: OptionType | null) => {
    //   setSelectedInstanceOption(option);
    //   if (option?.value) {
    //     setSelectedInstance(option?.value)
    //   } else {
    //     setSelectedInstance("");
    //   }
    // };

    // 选择实体后触发
    const handleSelectEntityChange = async (entityName: string) => {
        setSelectedEntity(entityName);
        await fetchObjectNodes(entityName);
        console.log('选择的实体名: ', entityName);
        setSelectedInstance("");
        setInstanceJson(null);
    }

    // 选择实例后触发
    const handleSelectInstanceChange = (id: string) => {
        setSelectedInstance(id);
        console.log('选择的实例id: ', id);
    }

    useEffect(() => {
      setGraphUrl(iframeUrl);
      setShowInstance(true);
      setShowDetail(false);
      setSelectedEntity("");
      setSelectedInstance("");
      setInstanceJson(null);
      setObjectNodes([]);
      fetchObjectTypes();
    }, []);
  
    const fetchObjectTypes = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/v1/ontology/object-type-list`, {
          method: 'GET',
          headers: {
            'accept': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
        });
        const json = await res.json();
        const types = Array.isArray(json?.data?.object_types) ? json.data.object_types : [];
        setObjectTypes(types);
      } catch (e) {
        console.error('获取实体类别失败：', e);
        setObjectTypes([]);
      }
    };
  
    const fetchObjectNodes = async (objectType: string) => {
      if (!objectType) return;
      try {
        const res = await fetch(`${API_BASE}/api/v1/ontology/object-nodes-list?object_type=${encodeURIComponent(objectType)}`, {
          method: 'GET',
          headers: {
            'accept': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
        });
        const json = await res.json();
        const pairs: any[] = Array.isArray(json?.data?.nodes_types) ? json.data.nodes_types : [];
        const nodes = pairs.map((p) => ({ id: String(p?.[0] ?? ''), name: String(p?.[1] ?? '') })).filter(n => n.id && n.name);
        setObjectNodes(nodes);
      } catch (e) {
        console.error('获取实体实例失败：', e);
        setObjectNodes([]);
      }
    };
  
    const fetchInstanceDetail = async (objectType: string, nodeId: string) => {
      const url = `${API_BASE}/api/v1/ontology/ontology-instance/detail?object_type=${encodeURIComponent(objectType)}&node_uuid=${encodeURIComponent(nodeId)}`;
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
      });
      const json = await res.json();
      return json;
    };
  
    const fetchGraphHtml = async (objectType: string, nodeId: string) => {
      const url = `${API_BASE}/api/v1/ontology/graph-node-html?object_type=${encodeURIComponent(objectType)}&node_uuid=${encodeURIComponent(nodeId)}`;
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'accept': 'text/html',
          'Authorization': `Bearer ${token}`,
        },
      });
      const html = await res.text();
      const injected = injectBaseHref(html, `${API_BASE}/`);
      const blob = new Blob([injected], { type: 'text/html' });
      const nextUrl = URL.createObjectURL(blob);
      // if (graphUrl) URL.revokeObjectURL(graphUrl);
      setGraphUrl(nextUrl);
    };
  
    const handleViewInstance = async () => {
      if (!selectedEntity || !selectedInstance) return; // 新增：两个下拉都选中才触发
      setShowInstance(true);
      setShowDetail(true);
      try {
        const [detailJson] = await Promise.all([
          fetchInstanceDetail(selectedEntity, selectedInstance),
          fetchGraphHtml(selectedEntity, selectedInstance),
        ]);
        setInstanceJson(detailJson);
      } catch (e) {
        console.error('查看实例失败：', e);
      }
    };

    const handleConfirmEdit = async (updatedJson: any) => {
      if (!selectedEntity || !selectedInstance) return;
      try {
        let body: any = {};
        if (updatedJson) {
          body = updatedJson;
        }
        if (typeof body !== 'object' || Array.isArray(body)) {
          throw new Error('编辑内容必须是 JSON 对象');
        }
        if (!body.object_type) body.object_type = selectedEntity;
        if (!body.node_uuid) body.node_uuid = selectedInstance;
  
        const url = `${API_BASE}/api/v1/ontology/ontology-instance/update-properties?object_type=${encodeURIComponent(selectedEntity)}&node_uuid=${encodeURIComponent(selectedInstance)}`;
        const res = await fetch(url, {
          method: 'PUT',
          headers: {
            'accept': 'application/json',
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          const text = await res.text();
          throw new Error(text || `HTTP ${res.status}`);
        }
        handleViewInstance();
      } catch (e: any) {
        console.error('修改实例失败：', e);
        alert('修改失败：' + (e?.message || '未知错误'));
      }
    };

    // 更新实例 点击保存后触发
    const handleUpdateInstance = (updatedJson: any) => {
      handleConfirmEdit(updatedJson);
      console.log("==============new: ", updatedJson);
    };

    // 清除筛选
    const handleClearFilters = () => {
      setSelectedEntity("");
    //   setSelectedEntityOption(null);
      setSelectedInstance("");
    //   setSelectedInstanceOption(null);
      setShowInstance(true);
      setShowDetail(false);
      setInstanceJson(null);
      setObjectNodes([]);
      setGraphUrl(iframeUrl);
    };

    return (
      <>
        <div className="ont-canvas-update entity-canvas-update">
          <div className="entity-wrap">
            <div className="entity-grid">
              <div className="entity-box">
                <div className="entity-graph">
                  {showInstance ? (
                    <>
                      {graphUrl
                        ? (
                          <iframe
                            title="instance-graph"
                            src={graphUrl}
                            sandbox="allow-scripts allow-same-origin"
                            style={{ width: "100%", height: "100%", border: 0 }}
                          />
                        )
                        : <div className="placeholder">无法查看本体实例图，请先实例化本体</div>}
                    </>
                  ) : <div className="placeholder">暂无实例在图中位置，请选择实例点击按钮查看~</div>}
                </div>
              </div>  
              <div className="entity-box">  
                <Button type="text" 
                  icon={<ArrowLeftOutlined/>}
                  onClick={() => {setMode("init")}}
                  style={{ padding: '4px'}}>
                </Button>
                <div className="entity-topbar">
                  <div className="field">
                    <div className="field-label">选择实体</div>
                    <div style={{ width: '100%' }}>
                      {/* <Select
                        value={selectedEntityOption}
                        onChange={handleEntityChange}
                        options={entityOptions}
                        styles={selectorStyles} // 传入自定义样式
                        components={{SingleValue: CustomSingleValue, Placeholder: CustomPlaceholder}}
                        isSearchable={true} // 默认就是 true，自带模糊搜索
                        placeholder="下拉选择或输入搜索..."
                        noOptionsMessage={() => "没找到对应选项"}
                      /> */}

                      <SelectorSearchable
                        dataSource={objectTypes}
                        value={selectedEntity}
                        onChange={handleSelectEntityChange}
                        placeholder="下拉选择或输入搜索..."
                      />
                    </div>
                  </div>
    
                  <div className="field">
                    <div className="field-label">选择实体实例</div>
                    <div style={{ width: '100%' }}>
                      {/* <Select
                        value={selectedInstanceOption}
                        onChange={handleInstanceChange}
                        options={instanceOptions}
                        styles={selectorStyles} // 传入自定义样式
                        components={{SingleValue: CustomSingleValue, Placeholder: CustomPlaceholder}}
                        isSearchable={true} // 默认就是 true，自带模糊搜索
                        placeholder="下拉选择或输入搜索..."
                        noOptionsMessage={() => "没找到对应选项"}
                      /> */}

                      <SelectorSearchable
                        dataSource={objectNodes}
                        value={selectedInstance}
                        onChange={handleSelectInstanceChange}
                        placeholder="下拉选择或输入搜索..."
                      />
                    </div>
                  </div>
    
                  <div className="field actions-under-selects">
                    <button className="toggle-btn is-active" onClick={handleViewInstance} disabled={!selectedEntity || !selectedInstance}>
                      查询实例
                    </button>
                    <button className="toggle-btn" onClick={handleClearFilters}>
                      重置
                    </button>
                  </div>
                </div>  
                <div className="entity-title">实例详情</div>

                <div className="detail-display">
                  {showDetail && instanceJson ? (
                    <InstanceDetailEditor initialData={instanceJson} onSaveToServer={handleUpdateInstance} />
                    ) : <div className="placeholder">暂无详情，请选择一个实例，点击按钮查看~</div>
                  }
                </div>
              </div>
            </div>
          </div>
        </div>
      </>
    );
  };

  // --------------- 主组件的返回页面 -----------------
  return (
    <section className="ontology-panel">
      <header className="ont-header">
        <h2>本体实例化</h2>
        <div className="title-toggle">
          <button
            className={`toggle-btn ${(mode === "init" || mode === "update")? "is-active" : ""}`}
            onClick={() => setMode("init")}
          >
            实例化本体
          </button>
          <button
            className={`toggle-btn ${mode === "action" ? "is-active" : ""}`}
            onClick={() => setMode("action")}
          >
            执行Action
          </button>
          <button
            className={`toggle-btn`}
            onClick={() => navigate('/chat')}
          >
            Agent对话
          </button>
          {/* <button
            className={`toggle-btn ${mode === "datasource" ? "is-active" : ""}`}
            onClick={() => setMode("datasource")}
          >
            修改数据源
          </button> */}
        </div>
      </header>

      {mode === "init" && (
        <>
          <div className="ont-canvas-instance">
            <div className="ont-canvas-top-actions">
              <button className="toggle-btn is-active" onClick={handleStartInstantiate}>
                启动实例化
              </button>
              <button className="toggle-btn is-active" onClick={handleOpenActionModal} disabled={!hasInited}>
                配置本体Action
              </button>
              <button className="toggle-btn is-active" onClick={() => setMode("update")} disabled={!hasInited}>
                查询实例
              </button>
            </div>
    
            <div className={`ont-empty${status !== 'initial' ? ' ont-empty-has-iframe' : ''}`}>
              {status === "initial" ? (
                emptyHint
              ) : (
                <iframe
                  className="ont-empty-iframe"
                  src={iframeUrl ?? "about:blank"}
                  sandbox="allow-scripts allow-same-origin"
                  title="ontology-sandbox"
                />
              )}
            </div>
          </div>
    
          {showActionModal && (
            <div className="action-modal-overlay">
              <div className="action-modal">
                <h3 className="action-modal-title">导入文件</h3>
                <div className="action-modal-body">
                  <div
                    className={`action-drop-area${isDraggingFile ? " action-drop-area-dragging" : ""}`}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onClick={handleClickUploadArea}
                  >
                    <div className="action-drop-inner">
                      <div className="action-drop-icon">📥</div>
                      <div className="action-drop-main">
                        将主要文件拖到此处，或{" "}
                        <button
                          type="button"
                          className="action-upload-link"
                          onClick={e => {
                            e.stopPropagation();
                            handleClickUploadArea();
                          }}
                        >
                          点击上传
                        </button>
                      </div>
                      <div className="action-drop-sub">
                        只能上传.csv,.json,.doc,.docx文件，大小不超过5Mb
                      </div>
                    </div>
                  </div>
    
                  <div className="action-file-panel">
                    <div className="action-file-title">已选择文件</div>
                    <div className="action-file-body">
                      {selectedFiles.length === 0 ? (
                        <div className="action-file-empty">暂无文件</div>
                      ) : (
                        <ul className="action-file-list">
                          {selectedFiles.map((file, idx) => (
                            <li key={file.name + idx} className="action-file-item">
                              {file.name}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
    
                <div className="action-modal-footer">
                  <button
                    type="button"
                    className="toggle-btn"
                    onClick={handleCloseActionModal}
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    className="toggle-btn is-active"
                    onClick={handleConfirmUpload}
                  >
                    确认
                  </button>
                </div>
    
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".md,.markdown,.csv,.json"
                  onChange={handleFileInputChange}
                  style={{ display: "none" }}
                />
              </div>
            </div>
          )}
        </>
      )}

      {mode === "update" && (
        <OntologyUpdator />
      )}

      {mode === "action" && (
        <OntologyActor />
      )}

      {mode === "datasource" && (
        <div className="ont-canvas-update">
          {/* 右上角操作 */}
          <div className="ont-canvas-top-actions">
            <button className="toggle-btn is-active" onClick={handleUpdateDatasource}>
              执行数据源修改
            </button>
          </div>

          <div className="ont-empty">
            {datasourceHint}
          </div>
        </div>
      )}
      
    </section>
  );
};

export default OntologyInstantiator;
