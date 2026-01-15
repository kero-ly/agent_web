import React, { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { JWT_TOKEN } from "../Constants";
import "./UpdatePanel.css";

const API_BASE = "http://10.50.93.221:8001";

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
  const match = document.cookie.match(new RegExp('(?:^|; )' + escaped + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

// 注入 <base href>，使后端 HTML 内相对路径资源在 blob 文档里正确解析
function injectBaseHref(html: string, baseHref: string): string {
  if (!html) return html;
  if (/<base\s[^>]*href=/i.test(html)) return html;
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (m) => `${m}<base href="${baseHref}">`);
  }
  return `<head><base href="${baseHref}"></head>` + html;
}

// -------------------------------------------------------------------------------------------//
// ------------------ 这个组件现在没用了，相关内容在 实例化本体-查询实例 时展示 -------------------//
// -------------------------------------------------------------------------------------------//
const OntologyUpdator: React.FC = () => {
  const [emptyHint, setEmptyHint] = useState(
    "暂无修改，请点击“点击修改”，修改你的数据源信息吧！"
  );
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isDataTab, setIsDataTab] = useState(false); // 默认选中“修改实体”
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();

  const token = '';
  // const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
  // if (!token) {
  //   throw new Error('未找到 jwt_token，鉴权失败');
  // }

  const [selectedEntity, setSelectedEntity] = useState<string>("");
  const [selectedInstance, setSelectedInstance] = useState<string>("");
  const [showInstance, setShowInstance] = useState<boolean>(false);

  // 新增：编辑相关状态
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [instanceText, setInstanceText] = useState<string>("");

  // 复用的默认实例文本
  const defaultInstanceJson = `{
  "id": "00001",
  "name": "Fund 1",
  "xxx": "sssss",
  "yyy": "fffff",
  "description": "xxxxxxxxx"
}`;

  // 新增：实体与实例列表、图HTML blob地址
  const [objectTypes, setObjectTypes] = useState<string[]>([]);
  const [objectNodes, setObjectNodes] = useState<Array<{ id: string; name: string }>>([]);
  const [graphUrl, setGraphUrl] = useState<string | null>(null);

  // 清理 blob URL
  useEffect(() => {
    return () => {
      if (graphUrl) URL.revokeObjectURL(graphUrl);
    };
  }, [graphUrl]);

    useEffect(() => {
      handleTabSwitch(false);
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
      const nodes = pairs.map((p) => ({ id: String(p?.[0] ?? ''), name: String(p?.[1] ?? '') }))
        .filter(n => n.id && n.name);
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
    // const data = json?.data ?? {};
    return JSON.stringify(json, null, 2);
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
    if (graphUrl) URL.revokeObjectURL(graphUrl);
    setGraphUrl(nextUrl);
  };

  const handleTabSwitch = (isData: boolean) => {
    setIsDataTab(isData); // 切换状态
    setShowInstance(false);
    setSelectedEntity("");
    setSelectedInstance("");
    setIsEditing(false); // 新增：切回只读
    setInstanceText("");
    setObjectNodes([]);
    if (!isData) {
      fetchObjectTypes();
    }
  };

  const handleViewInstance = async () => {
    if (!selectedEntity || !selectedInstance) return; // 新增：两个下拉都选中才触发
    setShowInstance(true);
    setIsEditing(false);           // 查看时默认为只读
    try {
      const [detailJson] = await Promise.all([
        fetchInstanceDetail(selectedEntity, selectedInstance),
        fetchGraphHtml(selectedEntity, selectedInstance),
      ]);
      setInstanceText(detailJson || defaultInstanceJson); // 初始化显示内容
    } catch (e) {
      console.error('查看实例失败：', e);
      setInstanceText(defaultInstanceJson);
    }
  };

  const handleUpdateDatasource = async () => {
    try {
      setEmptyHint("正在修改数据源......")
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
        setEmptyHint("数据源修改成功！");
      } else {
        setEmptyHint("修改数据源失败！");
      }

    } catch (e: any) {
      console.log('修改数据源失败: ', e);
      setEmptyHint("修改数据源失败！");
    }
  };

  const handleConfirmEdit = async () => {
    if (!selectedEntity || !selectedInstance) return;
    try {
      let body: any = {};
      if (instanceText && instanceText.trim()) {
        body = JSON.parse(instanceText);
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
      setIsEditing(false); // 确认后切回只读
      handleViewInstance();
    } catch (e: any) {
      console.error('修改实例失败：', e);
      alert('修改失败：' + (e?.message || '未知错误'));
    }
  };

  // 新增：清除筛选
  const handleClearFilters = () => {
    setSelectedEntity("");
    setSelectedInstance("");
    setShowInstance(false);
    setIsEditing(false);
    setInstanceText("");
    setObjectNodes([]);
    if (graphUrl) {
      URL.revokeObjectURL(graphUrl);
      setGraphUrl(null);
    }
  };

  // 新增：取消编辑
  const handleCancelEdit = () => {
    setIsEditing(false);
  };

  // 新增：图全屏打开
  const openGraphFull = () => {
    window.open("http://8.92.9.183:8005/static/icbc/er.html", "_blank", "noopener,noreferrer");
  };

  return (
    <>
      {/* 顶部：标题 + 新建 */}
      {/* <header className="ont-header">
        <h2>本体更新</h2>
        <div className="title-toggle">
          <button
            className={`toggle-btn ${isDataTab ? "is-active" : ""}`}
            onClick={() => handleTabSwitch(true)}
          >
            修改数据源
          </button>
          <button
            className={`toggle-btn ${!isDataTab ? "is-active" : ""}`}
            onClick={() => handleTabSwitch(false)}
          >
            修改实体
          </button>
        </div>
      </header> */}
      
      {isDataTab ? (
        <div className="ont-canvas-update">
          {/* 右上角操作 */}
          <div className="ont-canvas-top-actions">
            <button className="toggle-btn is-active" onClick={handleUpdateDatasource}>
              点击修改
            </button>
          </div>

          <div className="ont-empty">
            {emptyHint}
          </div>

        </div>
      ) : (
        <div className="ont-canvas-update entity-canvas">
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
                        : <div className="placeholder">图加载中，请稍候…</div>}
                    </>
                  ) : <div className="placeholder">暂无实例在图中位置，请选择实体点击按钮查看~</div>}
                </div>
              </div>

              <div className="entity-box">

                <div className="entity-topbar">
                  <div className="field">
                    <div className="field-label">选择实体</div>
                    <select
                      value={selectedEntity}
                      onChange={async (e: React.ChangeEvent<HTMLSelectElement>) => {
                        const v = e.target.value;
                        setSelectedEntity(v);
                        setSelectedInstance("");
                        setShowInstance(false);
                        setIsEditing(false);
                        setInstanceText("");
                        await fetchObjectNodes(v);
                      }}
                      className={`select ${selectedEntity ? "" : "is-placeholder"}`}
                    >
                      <option value="" disabled>无选择</option>
                      {objectTypes.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
    
                  <div className="field">
                    <div className="field-label">选择实体实例</div>
                    <select
                      value={selectedInstance}
                      onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setSelectedInstance(e.target.value)}
                      className={`select ${selectedInstance ? "" : "is-placeholder"}`}
                    >
                      <option value="" disabled>无选择</option>
                      {objectNodes.map(n => (
                        <option key={n.id} value={n.id}>{n.name}</option>
                      ))}
                    </select>
                  </div>
    
                  <div className="field actions-under-selects">
                    <button className="toggle-btn is-active" onClick={handleViewInstance} disabled={!selectedEntity || !selectedInstance}>
                      查询
                    </button>
                    {/* 新增：清除筛选按钮 */}
                    <button className="toggle-btn" onClick={handleClearFilters}>
                      清除筛选
                    </button>
                  </div>
                </div>

                <div className="entity-title">实例详情</div>
                <pre className={`entity-pre${isEditing ? " is-editing" : ""}`}>
                  {showInstance
                    ? (isEditing
                        ? (
                          <textarea
                            className="entity-editor"
                            value={instanceText}
                            onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setInstanceText(e.target.value)}
                          />
                        )
                        : instanceText)
                    : <div className="placeholder">暂无实体实体详情，请选择实体点击按钮查看~</div>}
                  {/* 右上角“在线编辑”（仅在有内容时显示） */}
                  {showInstance ? (
                    <button
                      className="toggle-btn floating-edit"
                      onClick={() => setIsEditing(true)}
                    >
                      🖋 {isEditing ? "编辑中..." : "编辑"}
                    </button>
                  ) : null}
                  {/* ✅ 新增：将“取消 / 确认修改此实体”移动到 pre 内部右下角 */}
                  {showInstance && isEditing ? (
                    <div className="entity-edit-actions">
                      <button
                        className="toggle-btn"
                        onClick={handleCancelEdit}
                      >
                        取消
                      </button>
                      <button
                        className="toggle-btn is-active"
                        onClick={handleConfirmEdit}
                      >
                        确认修改此实体
                      </button>
                    </div>
                  ) : null}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default OntologyUpdator;
