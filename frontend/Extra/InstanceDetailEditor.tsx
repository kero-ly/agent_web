import React, { useState, useEffect, useRef } from 'react';
import { Table, Input, InputNumber, Button, Modal, Form, Typography, message, Tag, Switch } from 'antd';
import { CodeOutlined, UnorderedListOutlined, SaveOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import LongTextInput from './LongTextInput';
import "./OntologyDefinitionEditor.css"

const { TextArea } = Input;
const { Text } = Typography;

// Action 的结构定义
interface ActionItem {
  [key: string]: any;
}

// 整个 JSON 数据的结构定义
interface InstanceData {
  [key: string]: any;
}

// 表格行数据结构
interface TableRow {
  key: string;
  value: any;
  description: string;
  type: 'string' | 'number' | 'boolean' | 'object' | 'action'; // 增加类型标识
}


// --- 通用辅助函数：根据类型渲染输入组件 ---
// value: 当前值
// onChange: 回调函数
// type: 原始值的类型
const renderTypedInput = (value: any, onChange: (val: any) => void, type: string) => {
  if (type === 'number') {
    return (
      <InputNumber
        style={{ width: '100%' }}
        value={value}
        onChange={(val) => onChange(val)} // InputNumber 直接返回数字或 null
        stringMode={false} // 确保返回的是 number 类型
      />
    );
  }

  if (type === 'boolean') {
    return (
      <Switch 
        checked={value} 
        onChange={(val) => onChange(val)} 
      />
    );
  }

  // 默认为字符串或 JSON 对象（作为字符串编辑）
  return (
    <LongTextInput
      value={typeof value === 'object' ? JSON.stringify(value) : value}
      onChange={(e) => {
        const inputVal = e.target.value;
        // 如果原本是对象，尝试解析回对象，否则保持字符串
        if (type === 'object') {
           try {
             onChange(JSON.parse(inputVal));
           } catch {
             // 如果解析失败，暂时不更新或者作为字符串存入(取决于业务容错)，这里选择暂时只存字符串，等用户修好格式
             // 更好的做法是对象通常用专门的编辑器，这里简化处理，假设用户输入正确JSON
             // 实际上对于简单的 key-value 修改，这里还是作为 string 处理比较安全，除非完全确信是 JSON
             onChange(inputVal); 
           }
        } else {
           onChange(inputVal);
        }
      }}
    />
  );
};


// --- 子组件：代码编辑器弹窗 ---
interface CodeEditorModalProps {
  visible: boolean;
  code: string;
  onClose: () => void;
  onSave: (newCode: string) => void;
}

const CodeEditorModal: React.FC<CodeEditorModalProps> = ({ visible, code, onClose, onSave }) => {
  const [internalCode, setInternalCode] = useState(code);

  useEffect(() => {
    setInternalCode(code);
  }, [code]);

  return (
    <Modal
      title="编辑 Python Implementation"
      open={visible}
      onCancel={onClose}
      width={'60%'}
      onOk={() => {
        onSave(internalCode);
        onClose();
      }}
      maskClosable={false}
      centered
    >
      <TextArea
        value={internalCode}
        onChange={(e) => setInternalCode(e.target.value)}
        rows={15}
        style={{ 
          fontFamily: 'Consolas, Monaco, "Andale Mono", "Ubuntu Mono", monospace', 
          backgroundColor: '#1e1e1e', 
          color: '#d4d4d4',
          resize: 'none' 
        }}
      />
    </Modal>
  );
};

// --- 子组件：Action 详情编辑弹窗 ---
interface ActionDetailModalProps {
  visible: boolean;
  action: ActionItem | null;
  onClose: () => void;
  onSave: (updatedAction: ActionItem) => void;
}

const ActionDetailModal: React.FC<ActionDetailModalProps> = ({ visible, action, onClose, onSave }) => {
  const [currentAction, setCurrentAction] = useState<ActionItem | null>(null);
  const [codeModalVisible, setCodeModalVisible] = useState(false);

  useEffect(() => {
    if (action) {
      setCurrentAction({ ...action });
    }
  }, [action]);

  const handleFieldChange = (key: string, value: any) => {
    if (!currentAction) return;
    setCurrentAction({ ...currentAction, [key]: value });
  };

  const handleCodeSave = (newCode: string) => {
    if (!currentAction) return;
    setCurrentAction({ ...currentAction, implementation: newCode });
  };

  const handleSave = () => {
    if (currentAction) {
      onSave(currentAction);
    }
  };

  if (!currentAction) return null;

  const renderFields = () => {
    return Object.keys(currentAction).map((key) => {
      if (key === 'implementation') return null;
      
      const val = currentAction[key];

      // 这里的类型推断逻辑：优先使用当前值的类型，如果当前值为null，则无法推断（默认为string）
      const valueType = typeof val; 
      // 数组比较特殊，通常作为 object 处理，这里简单起见用 Input 展示 JSON
      const effectiveType = Array.isArray(val) ? 'string' : valueType; 

      const displayValue = (typeof val === 'object') ? JSON.stringify(val) : val;

      return (
        <Form.Item label={key} key={key} style={{ marginBottom: 12 }}>
          {/* 复用 renderTypedInput 逻辑，确保 Action 内部属性修改也保留类型 */}
          {renderTypedInput(val, (newValue) => handleFieldChange(key, newValue), effectiveType)}
        </Form.Item>
      );
    });
  };

  return (
    <>
      <Modal
        title={`Action 详情`}
        open={visible}
        onCancel={onClose}
        width={'65%'}
        onOk={handleSave}
        centered
        maskClosable={false}
      >
        <Form layout="vertical">
          {renderFields()}
          <Form.Item label="Implementation">
            <Button 
                type="primary" 
                icon={<CodeOutlined />} 
                onClick={() => setCodeModalVisible(true)}
                block
            >
                查看/编辑 代码
            </Button>
            <div style={{ marginTop: 8, maxHeight: 100, overflow: 'hidden', background: '#f5f5f5', padding: 8, borderRadius: 4, opacity: 0.6 }}>
                <pre style={{ margin: 0, fontSize: 12 }}>{currentAction.implementation}</pre>
            </div>
          </Form.Item>
        </Form>
      </Modal>

      <CodeEditorModal
        visible={codeModalVisible}
        code={currentAction.implementation}
        onClose={() => setCodeModalVisible(false)}
        onSave={handleCodeSave}
      />
    </>
  );
};

// --- 子组件：Action 列表选择弹窗  ---
interface ActionsListModalProps {
  visible: boolean;
  actions: ActionItem[];
  onClose: () => void;
  onUpdateActions: (newActions: ActionItem[]) => void;
}

const ActionsListModal: React.FC<ActionsListModalProps> = ({ visible, actions, onClose, onUpdateActions }) => {
  const [detailVisible, setDetailVisible] = useState(false);
  const [selectedActionIndex, setSelectedActionIndex] = useState<number | null>(null);

  const handleActionClick = (index: number) => {
    setSelectedActionIndex(index);
    setDetailVisible(true);
  };

  const handleActionSave = (updatedAction: ActionItem) => {
    if (selectedActionIndex === null) return;
    const newActions = [...actions];
    newActions[selectedActionIndex] = updatedAction;
    onUpdateActions(newActions);
    setDetailVisible(false);
  };

  const columns = [
    { title: 'Action 名称', dataIndex: 'name', key: 'name', render: (text: string) => <b>{text}</b> },
    { title: 'Type', dataIndex: 'type', key: 'type', render: (text: string) => <Tag color="blue">{text}</Tag> },
    { title: 'Action 描述', dataIndex: 'description', key: 'description', ellipsis: true },
    {
      title: '操作',
      key: 'action',
      width: 120,
      render: (_: any, record: ActionItem, index: number) => (
        <Button type="link" onClick={() => handleActionClick(index)}>
          查看详情
        </Button>
      ),
    },
  ];

  return (
    <>
      <Modal
        title="Actions 列表"
        open={visible}
        onCancel={onClose}
        width={'70%'}
        footer={null}
        centered
      >
        <Table 
            dataSource={actions} 
            columns={columns} 
            rowKey="name" 
            pagination={false} 
            scroll={{ y: 400 }} 
        />
      </Modal>

      <ActionDetailModal 
        visible={detailVisible}
        action={selectedActionIndex !== null ? actions[selectedActionIndex] : null}
        onClose={() => setDetailVisible(false)}
        onSave={handleActionSave}
      />
    </>
  );
};

// --- 主组件 ---
interface InstanceDetailEditorProps {
  initialData: InstanceData;
  onSaveToServer: (data: InstanceData) => void;
}

const InstanceDetailEditor: React.FC<InstanceDetailEditorProps> = ({ initialData, onSaveToServer }) => {
  const [data, setData] = useState<InstanceData>(initialData);
  const [actionsModalVisible, setActionsModalVisible] = useState(false);
  
  // 用于计算表格高度
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const [tableScrollY, setTableScrollY] = useState<number>(400); // 默认高度

  // 监听容器大小变化，动态调整表格滚动高度
  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      for (let entry of entries) {
        // 获取容器的内容高度
        const containerHeight = entry.contentRect.height;
        // 减去表头的大致高度 (约40px)，剩余给 body 滚动
        // 如果想更精确，可以减去更多 padding
        setTableScrollY(Math.max(200, containerHeight - 40));
      }
    });

    if (tableContainerRef.current) {
      observer.observe(tableContainerRef.current);
    }

    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  const handleMainValueChange = (key: string, newValue: any) => {
    // setData((prev) => ({ ...prev, [key]: value }));

    setData((prev) => {
        const oldItem = prev[key];
        return {
          ...prev,
          [key]: {
            ...oldItem,
            value: newValue
          }
        };
    });
  };

  const handleDescriptionChange = (key: string, newDescription: any) => {
    setData((prev) => {
        const oldItem = prev[key];
        return {
          ...prev,
          [key]: {
            ...oldItem,
            description: newDescription
          }
        };
    });
  };

  const handleActionsUpdate = (newActions: ActionItem[]) => {
    setData((prev) => ({ ...prev, actions: newActions }));
  };

  // 关键修改：在构建表格数据时，记录原始数据的类型
  const tableDataSource: TableRow[] = Object.keys(data).map((key) => {
    const rawVal = data[key];

    // actions 类型特殊处理
    if (key === 'actions') {
      return {key: key, value: rawVal, description:'-', type: 'action'};
    }
    
    // 判断 rawVal 是否是结构 {value: xxx, description: "xxx"}
    const isValidRawVal = (
      rawVal !== null && 
      typeof rawVal === 'object' && 
      'value' in rawVal && 
      'description' in rawVal
    );

    if (isValidRawVal) {
      const attribVal = rawVal.value;
      const attribDescription = rawVal.description;
      let type: TableRow['type'] = 'string';
      if (typeof attribVal === 'number') type = 'number';
      else if (typeof attribVal === 'boolean') type = 'boolean';
      else if (typeof attribVal === 'object' && attribVal !== null) type = 'object';

      return {key: key, value: attribVal, description:attribDescription, type: type};
    }

    // 其他非正常情况
    let type: TableRow['type'] = 'string';
    if (typeof rawVal === 'number') type = 'number';
    else if (typeof rawVal === 'boolean') type = 'boolean';
    else if (typeof rawVal === 'object' && rawVal !== null) type = 'object';

    return {key: key, value: rawVal, description:'-', type: type};
  });

  const columns: ColumnsType<TableRow> = [
    {
      title: '属性名',
      dataIndex: 'key',
      key: 'key',
      width: '20%',
      render: (text) => <Text strong ellipsis={{ tooltip: text }}> {text} </Text>,
    },
    {
      title: '属性值',
      dataIndex: 'value',
      key: 'value',
      render: (text, record) => {
        // 1. 处理 Actions 按钮
        if (record.type === 'action') {
          return (
            <Button 
                type="primary" 
                ghost 
                size="small"
                icon={<UnorderedListOutlined />} 
                onClick={() => setActionsModalVisible(true)}
            >
              查看 Actions ({data.actions.length})
            </Button>
          );
        }

        // 2. 处理 ID (通常只读)
        // if (record.key === 'id') {
        //     return <Text type="secondary">{record.value}</Text>;
        // }

        // 3. 动态渲染输入组件 (类型保持的核心逻辑)
        // 注意：这里我们使用 record.type，它来自 initialData 或者当前 data 的推断。
        // 为了防止修改一次后类型丢失（比如数字被删空），最好是依据“初始类型”或者当前推断出的非空类型。
        // 在上面的 tableDataSource 生成中，我们是根据当前 data[key] 推断的。
        // 如果后端传来的 json 某个 number 字段初始为 null，这里可能会误判为 object/string。
        // 假设初始数据都是有值的，直接用 record.type 即可。
        return renderTypedInput(record.value, (val) => handleMainValueChange(record.key, val), record.type);
      },
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      width: '35%',
      render: (text, record) => {
        if (record.type != 'action') {
          return renderTypedInput(record.description, (val) => handleDescriptionChange(record.key, val), 'string');
        }
      },
    },
  ];

  return (
    // 最外层容器：100% 宽高，Flex 布局
    <div 
        style={{ 
            width: '100%', 
            height: '100%', 
            display: 'flex', 
            flexDirection: 'column',
            backgroundColor: '#fff',
            borderRadius: 10,
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
            overflow: 'hidden' // 防止圆角被内部内容溢出遮挡
        }}
    >
      {/* 中间表格区域 flex: 1 自动占满剩余空间，使用 ref 监听这个 div 的大小变化 */}
      <div 
        ref={tableContainerRef} 
        style={{ 
            flex: 1, 
            padding: '0', 
            overflow: 'hidden', // 禁止此容器出现滚动条，交给 Table 内部滚动
            display: 'flex',
            flexDirection: 'column'
        }}
      >
        <Table
          className="custom-scroll-table"
          dataSource={tableDataSource}
          columns={columns}
          rowKey="key"
          pagination={false}
        //   bordered
          size="small"
          // 动态设置滚动高度，确保表头固定，body 滚动
          scroll={{ y: tableScrollY }}
          style={{ width: '100%' }}
        />
      </div>

      {/* 底部按钮区域：固定高度 */}
      <div 
        style={{ 
            flex: '0 0 auto', 
            padding: '10px 20px', 
            borderTop: '1px solid #ddd',
            textAlign: 'right',
            backgroundColor: '#fff', // 确保背景色
            zIndex: 10 // 确保浮在上方
        }}
      >
        <Button 
            type="primary" 
            size="middle" 
            icon={<SaveOutlined />} 
            onClick={() => {
                onSaveToServer(data);
                message.success("保存成功");
            }}
        >
            保存全部修改
        </Button>
      </div>

      {/* 弹窗组件 */}
      <ActionsListModal 
        visible={actionsModalVisible}
        actions={data.actions}
        onClose={() => setActionsModalVisible(false)}
        onUpdateActions={handleActionsUpdate}
      />
    </div>
  );
};

export default InstanceDetailEditor;