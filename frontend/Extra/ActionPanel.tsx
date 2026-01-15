import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { JWT_TOKEN } from "../Constants";
import MarkdownTableCell from './MarkdownTableCell';
import Select from 'react-select';
import { OptionType, selectorStyles, CustomSingleValue, CustomPlaceholder } from "./SelectorStyle";
import { mapEntityNameEn2Zh } from "./EntityMapper";
import SelectorSearchable from "./SelectorSearchable";
import "./ActionPanel.css";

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
    return html.replace(/<head[^>]*>/i, (m) => `${m}<base href="${baseHref}">`);
  }
  return `<head><base href="${baseHref}"></head>${html}`;
}

const VIZ_HTML_ENDPOINT = `${API_BASE}/api/v1/ontology/visualization-v2?type=action`;
const FULLSCREEN_URL = 'http://8.92.9.183:8005/static/icbc/er.html';

const OntologyActor: React.FC = () => {
  const [badFund, setBadFund] = useState<Array<{name: string; result: string}>>([]);
  const [hasWarned, setHasWarned] = useState<boolean>(false);
  const [selectedEntity, setSelectedEntity] = useState<string>("");
//   const [selectedEntityOption, setSelectedEntityOption] = useState<OptionType | null>(null);
  const [selectedInstance, setSelectedInstance] = useState<string>("");
//   const [selectedInstanceOption, setSelectedInstanceOption] = useState<OptionType | null>(null);
  const [selectedAction, setSelectedAction] = useState<string>("");
//   const [selectedActionOption, setSelectedActionOption] = useState<OptionType | null>(null);
  const [actions, setActions] = useState<Array<{ uuid:string; name: string; result: string; objectType: string; instanceName: string; type: string; processing: boolean }>>([]);
  const [iframeSrc, setIframeSrc] = useState<string>("");
  const blobUrlRef = useRef<string | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  
  const [objectTypes, setObjectTypes] = useState<string[]>([]);
  const [objectNodes, setObjectNodes] = useState<Array<{ id: string; name: string }>>([]);
  const [objectAction, setObjectAction] = useState<string[]>([]);

  const token = '';
  // const token = (JWT_TOKEN as string) !== '' ? JWT_TOKEN : getCookie('jwt_token');
  // if (!token) {
  //   throw new Error('未找到 jwt_token，鉴权失败');
  // }

//   // 把实体的 id/name 映射为 value/label
//   const entityOptions: OptionType[] = objectTypes.map((t) => ({
//     value: t,
//     label: mapEntityNameEn2Zh(t),
//   }));
//   // 把实体实例的 id/name 映射为 value/label
//   const instanceOptions: OptionType[] = objectNodes.map((node) => ({
//     value: node.id,
//     label: node.name,
//   }));
//   // 把Action的 id/name 映射为 value/label
//   const actionOptions: OptionType[] = objectAction.map((t) => ({
//     value: t,
//     label: t,
//   }));
 
//   // 选择实体后触发
//   const handleEntityChange = async (option: OptionType | null) => {
//     setSelectedEntityOption(option);
//     if (option?.value) {
//       setSelectedEntity(option?.value)
//     } else {
//       setSelectedEntity("");
//     }
//   };
//   // 选择实例后触发
//   const handleInstanceChange = async (option: OptionType | null) => {
//     setSelectedInstanceOption(option);
//     if (option?.label) {
//       setSelectedInstance(option?.label)
//     } else {
//       setSelectedInstance("");
//     }
//   };  
//   // 选择Action后触发
//   const handleActionChange = (option: OptionType | null) => {
//     setSelectedActionOption(option);
//     if (option?.value) {
//       setSelectedAction(option?.value)
//     } else {
//       setSelectedAction("");
//     }
//   };

  // 选择实体后触发
  const handleSelectEntityChange = async (entityName: string) => {
    setSelectedEntity(entityName);
    console.log('选择的实体名：', entityName);
  };

  // 选择实例后触发
  const handleSelectInstanceChange = (id: string) => {
    setSelectedInstance(id);
  };

  // 选择Action后触发
  const handleSelectActionChange = (actionName: string) => {
    setSelectedAction(actionName);
    console.log('选择的Action名称: ', actionName)
  };

  /** 拉取后端 HTML -> 注入 <base> -> 生成 Blob URL -> 设置 iframe src */
  const loadOntHtml = async () => {
    try {
      const res = await fetch(VIZ_HTML_ENDPOINT, {
        method: 'GET',
        headers: {
          'accept': 'text/html',
          'Authorization': `Bearer ${token}`
        }
      });
      const rawHtml = await res.text();
      const htmlWithBase = injectBaseHref(rawHtml, API_BASE);
      const blob = new Blob([htmlWithBase], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = url;
      setIframeSrc(url);
    } catch (e) {
      console.error(e);
    }
  };

  const handleSendEmail = () => {
    const recipient = 'risk-control@company.com'; // 收件人
    const cc = 'compliance@company.com'; // 抄送
    
    // 获取当前日期
    const currentDate = new Date().toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'long'
    });
    
    // 生成纯文本表格格式的邮件正文
    const generatePlainTextTable = () => {
      let table = '';
      badFund.forEach((fund, index) => {
        table += `- ${fund.name}；\n`;
      });
      return table;
    };
    
    // 邮件主题
    const subject = `【风险提示】基金异常检测报告（${currentDate}） - 发现${badFund.length}个异常`;
    
    // 邮件正文 - 同时包含纯文本和HTML格式
    const body = `
尊敬的收件人：
根据系统自动检测，发现以下 ${badFund.length} 支基金存在异常情况，请及时关注和处理。

异常基金列表：
${generatePlainTextTable()}

请注意：此邮件为系统自动生成，详细报告请查看附件或登录系统查看。
${new Date().getFullYear()}年${new Date().getMonth() + 1}月${new Date().getDate()}日
`;
    
    // 编码邮件内容
    const encodedSubject = encodeURIComponent(subject);
    const encodedBody = encodeURIComponent(body);
    
    // 使用mailto发送（注意：mailto通常只支持纯文本）
    window.location.href = `mailto:${recipient}?cc=${cc}&subject=${encodedSubject}&body=${encodedBody}`;
  };

  const fetchObjectTypes = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/ontology/object-type-list`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });
      const json = await res.json();
      const list = Array.isArray(json?.data?.object_types) ? json.data.object_types : [];
      setObjectTypes(list);
    } catch (e) {
      console.error(e);
      setObjectTypes([]);
    }
  };

  const fetchNodesByEntity = async (entity: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/ontology/object-nodes-list?object_type=${encodeURIComponent(entity)}`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });
      const json = await res.json();
      const raw = Array.isArray(json?.data?.nodes_types) ? json.data.nodes_types : [];
      const mapped = raw.map((pair: any) => ({ id: String(pair?.[0] ?? ''), name: String(pair?.[1] ?? '') }));
      setObjectNodes(mapped);
    } catch (e) {
      console.error(e);
      setObjectNodes([]);
    }
  };

  const fetchActionsByNode = async (entity: string, nodeId: string) => {
    try {
      const node = objectNodes.find(n => n.id === nodeId);
      if (!node) {
        setObjectAction([]);
        return;
      }
      const res = await fetch(`${API_BASE}/api/v1/ontology/action-list?object_type=${encodeURIComponent(entity)}&node_uuid=${encodeURIComponent(node.id)}&node_name=${encodeURIComponent(node.name)}`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });
      const json = await res.json();
      const list = Array.isArray(json?.data?.actions) ? json.data.actions : [];
      setObjectAction(list);
    } catch (e) {
      console.error(e);
      setObjectAction([]);
    }
  };

  // 优化result字段的获取逻辑
  const processResVal = (input: any): string => {
    if (typeof input === 'object' && input !== null) {
      // 如果是对象，转为JSON字符串（也可以根据需求格式化展示）
      return JSON.stringify(input, null, 2);
    } else if (input !== undefined && input !== null) {
      // 如果是字符串/数字等基础类型，直接转为字符串
      return String(input);
    } else {
      // 兜底空字符串
      return '';
    }
  }

  /** 拉取 Action 结果列表（进入页面触发一次，之后每 3 秒轮询） */
  const fetchActionResultList = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/ontology/action-result-list`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });
      const json = await res.json();
      const data = json?.data || {};

      const rows: Array<{ uuid: string; name: string; result: string; objectType: string; instanceName: string; type: string; processing: boolean }> = Object.keys(data).map((k) => {
        const item = data[k];
        let resultStr = processResVal(item?.result);           // action结果
        let nameStr = processResVal(item?.action_name);        // action名称
        let objectTypeStr = processResVal(item?.object_type);  // 实体类型名称
        let instanceStr = processResVal(item?.instance_name);  // 实例名称

        return {
          uuid: k,
          name: nameStr,
          result: resultStr,
          objectType: objectTypeStr,
          instanceName: instanceStr,
          type: String(item?.type ?? 'default'),
          processing: false,
        };
      });
    
      setActions(rows);
      // 每次扫描action执行结果时都检查一下是否有异常基金
      setBadFund([]);
      rows.map((row) => {
      if (row.name === 'monitor_indicator') {
        const json = JSON.parse(row.result);
        if (json?.state === "bad") {
          setBadFund(prev => [...prev, {name: row.instanceName, result: row.result}]);
        }
      }
    })
    } catch (e) {
      console.error('获取action结果列表失败：', e);
    }
  };

  const updateActionByIndex = (index: number, newProcessing: boolean) => {
  setActions(prevActions => {
    const newActions = [...prevActions];
    newActions[index] = { ...newActions[index], processing: newProcessing, result: '' };
    return newActions;
  });
};

  /** 执行指定的 Action */
  const handleExecuteAction = async (actionName: string, index: number) => {
    // 清除定时器
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    // 将action状态改为执行中
    updateActionByIndex(index, true)
    try {
      await fetch(`${API_BASE}/api/v1/ontology/execute-action`, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify([actionName])
      });
      fetchActionResultList();
    } catch (e) {
      console.error(e);
    } finally {
      // 重新启动定时器
      timerRef.current = setInterval(fetchActionResultList, 10000);
    }
  };

  /** 新增执行：仅当三个下拉均为实际值时触发 POST */
  const handleAddExecution = async () => {
    console.log("selectedEntity = ", selectedEntity);
    console.log("selectedInstance = ", selectedInstance);
    console.log("selectedAction = ", selectedAction);
    if (selectedEntity === '' || selectedInstance === '' || selectedAction === '') return;

    const node = objectNodes.find(n => n.id === selectedInstance);
    if (!node) return;
    try {
      await fetch(`${API_BASE}/api/v1/ontology/action-list`, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify([
          {
            action_name: selectedAction,
            object_type: selectedEntity,
            node_uuid: node.id,
            instance_name: node.name,
          }
        ])
      });
      fetchActionResultList();
    } catch (e) {
      console.error(e);
    }
  };

  /** 重置筛选：清空三个下拉的选择和依赖项 */
  const handleReset = () => {
    setSelectedEntity('');
    // setSelectedEntityOption(null);
    setSelectedInstance('');
    // setSelectedInstanceOption(null);
    setSelectedAction('');
    // setSelectedActionOption(null);
    setObjectNodes([]);
    setObjectAction([]);
  };

  useEffect(() => {
    loadOntHtml();
    fetchObjectTypes();
    fetchActionResultList();
    timerRef.current = setInterval(fetchActionResultList, 10000);
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      // window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (selectedEntity && selectedEntity !== '') {
      setSelectedInstance('');
      setSelectedAction('');
      setObjectNodes([]);
      setObjectAction([]);
      fetchNodesByEntity(selectedEntity);
    } else {
      setObjectNodes([]);
      setObjectAction([]);
      setSelectedInstance('');
      setSelectedAction('');
    }
  }, [selectedEntity]);

  useEffect(() => {
    if (selectedEntity !== '' && selectedInstance !== '') {
      setSelectedAction('');
      fetchActionsByNode(selectedEntity, selectedInstance);
    } else {
      setObjectAction([]);
      setSelectedAction('');
    }
  }, [selectedInstance, selectedEntity]);

  const handleRefresh = () => {
    loadOntHtml();
  };

  const handleFullscreen = () => {
    window.open(FULLSCREEN_URL, "_blank");
  };

  const renderOntContent = () => (
    <>
      <div className="ont-canvas-top-actions">
        {/*<button className="toggle-btn is-active" onClick={handleFullscreen}>*/}
        {/*  ⛶ 全屏*/}
        {/*</button>*/}
        <button className="toggle-btn" onClick={handleRefresh} title="刷新">
          <svg className="sb-refresh-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20 12a8 8 0 1 1-2.3-5.7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
            <path d="M20 4v4h-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          <span>更新本体</span>
        </button>
      </div>

      <div className="ont-empty">
        <iframe
          className="ont-iframe"
          src={iframeSrc}
          title="ontology-visualization"
          sandbox="allow-same-origin allow-scripts allow-forms allow-popups"
        />
      </div>
    </>
  );

  const renderExecutionContent = () => (
    <div className="ont-execute-content">
      <div className="ont-execute-select">
        <div className="select-group">
          <h4>选择需要执行的Action</h4>
            <div className="selector">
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
                <div className="field-label">选择实例</div>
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

              <div className="field">
                <div className="field-label">选择Action</div>
                <div style={{ width: '100%' }}>
                  {/* <Select
                    value={selectedActionOption}
                    onChange={handleActionChange}
                    options={actionOptions}
                    styles={selectorStyles} // 传入自定义样式
                    components={{SingleValue: CustomSingleValue, Placeholder: CustomPlaceholder}}
                    isSearchable={true} // 默认就是 true，自带模糊搜索
                    placeholder="下拉选择或输入搜索..."
                    noOptionsMessage={() => "没找到对应选项"}
                  /> */}

                  <SelectorSearchable
                    dataSource={objectAction}
                    value={selectedAction}
                    onChange={handleSelectActionChange}
                    placeholder="下拉选择或输入搜索..."
                  />
                </div>
              </div>
    
              <button
                 className="toggle-btn is-active"
                 onClick={handleAddExecution}
                 disabled={
                  selectedEntity === "" ||
                  selectedInstance === "" ||
                  selectedAction === ""}
               >
                 新增执行
               </button>
  
               <button
                 className="toggle-btn is-active"
                 onClick={handleReset}
                 title="重置筛选"
                 disabled={
                  selectedEntity === "" && 
                  selectedInstance === "" &&
                  selectedAction === ""}
               >
                 重置筛选
               </button>
            </div>  
        </div>
      </div>

      <div className="ont-execute-table">
        <table>
          <thead>
            <tr>
              <th>实体名称</th>
              <th>实例名称</th>
              <th>Action名称</th>
              <th>Action结果</th>
              <th>更多操作</th>
            </tr>
          </thead>
          <tbody>
            {actions.map((row, index) => (
              <tr key={row.name + index}>
                <td>{mapEntityNameEn2Zh(row.objectType)}</td>
                <td>{row.instanceName}</td>
                <td>{row.name}</td>
                <td>
                  <MarkdownTableCell maxLines={5}>
                    {row.result}
                  </MarkdownTableCell>
                </td>
                <td>
                  {row.type === 'default' ? (
                    <span className="op-status">默认后台运行中</span>
                  ) : (
                    row.processing? (
                      <span className="op-status">执行中...</span>
                    ) : (
                      <button className="op-link" onClick={() => {handleExecuteAction(row.uuid, index);}}>点击执行</button>
                    )
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    // <section className="ontology-panel">
    <>
      {/* <header className="ont-header">
        <h2>本体Action</h2>
      </header> */}

      <div className="ont-main">
        {/* <div className="ont-canvas">
          {renderOntContent()}
        </div> */}

        <div className="ont-execute">
          {renderExecutionContent()}
        </div>
      </div>

      {badFund.length > 0 && !hasWarned && (
        <div className={`modal-overlay`}>
          <div className={`modal-content`}>
            {/* 弹窗头部 */}
            <div className="modal-header">
              <div className="modal-title">
                <h2>⚠️异常基金风险预警</h2>
                <p>检测到{<span className="highlight">{badFund.length}</span>}只基金存在异常情况，请及时关注</p>
              </div>
            </div>
            
            {/* 弹窗主体 - 表格展示 */}
            <div className="modal-body">
              <div className="table-container">
                <table className="fund-table">
                  <thead>
                    <tr>
                      <th className="col-index">#</th>
                      <th className="col-name">基金名称</th>
                      <th className="col-result">检测结果</th>
                    </tr>
                  </thead>
                  <tbody>
                    {badFund.map((item, index) => {
                      return (
                        <tr key={index} className={index % 2 === 0 ? 'even-row' : 'odd-row'}>
                          <td className="col-index">{index + 1}</td>
                          <td className="col-name">{item.name}</td>
                          <td className="col-result">{item.result}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            
            {/* 弹窗底部 */}
            <div className="modal-footer">
              <button 
                className="btn-modal-primary"
                onClick={() => setHasWarned(true)}
              >
                我已了解，不再提示
              </button>
              <button 
                className="btn-modal-secondary"
                onClick={handleSendEmail}
              >
                发送邮件通知
              </button>
            </div>
          </div>
        </div>
      )}

    {/* </section> */}
    </>
  );
};

export default OntologyActor;
