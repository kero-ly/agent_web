import React, { useState, useEffect } from 'react';
import { Card, Table, Input, Button, message, Popconfirm, Typography } from 'antd';
import { PlusOutlined, DeleteOutlined, SaveOutlined, LockOutlined } from '@ant-design/icons';
import LongTextInput from './LongTextInput';
import "./OntologyDefinitionEditor.css"

const { Text } = Typography;

// 每一行的数据项（后端定义的结构）
interface InnerItem {
  name: string;      // 实体名
  table: string;     // 表名
  condition: string; // 条件
}

export type BackendData = Record<string, Record<string, InnerItem>>;

// 前端渲染用的行结构（多加一个 id 用于 React 渲染）
interface TableRow {
  id: string;          // React 渲染用的唯一 ID
  jsonKey: string;     // 后端 JSON 里的 "objects", "relationships", 保存时要还原回去
  name: string;
  table: string;
  condition: string;
  srcName?: string;
  relationName?: string;
  destName?: string;
  isNew?: boolean;     // 标记是否是新添加的行
}

interface CategorySection {
  title: string;
  rows: TableRow[];
}

interface JsonEditorProps {
  initialData: BackendData;
  onSubmit: (data: BackendData) => void;
}

const generateId = () => Math.random().toString(36).substr(2, 9);

const OntologyDefinitionEditor: React.FC<JsonEditorProps> = ({ initialData, onSubmit }) => {
  const [sections, setSections] = useState<CategorySection[]>([]);

  // 将后端传来的结构，解析为前端的 Section + TableRow
  useEffect(() => {
    if (!initialData) return;

    const parsedSections: CategorySection[] = Object.entries(initialData).map(([title, contentObj]) => ({
      title: title,
      // 这里 contentObj 是 { "key1": {...}, "key2": {...} }
      rows: Object.entries(contentObj).map(([key, value]) => ({
        id: generateId(),      // 前端用的 UI ID
        jsonKey: key,
        name: value.name || '',
        table: value.table || '',
        condition: value.condition || '',
        srcName: title === "relationships" ? value.name.split('-')[0] : "",
        relationName: title === "relationships" ? value.name.split('-')[1] : "",
        destName: title === "relationships" ? value.name.split('-')[2] : "",
      })),
    }));

    setSections(parsedSections);
    console.log(parsedSections);
  }, [initialData]);

  const handleFieldChange = (sectionIndex: number, rowId: string, field: 'name' | 'table' | 'condition' | 'srcName' | 'relationName' | 'destName', value: string) => {
    const newSections = [...sections];
    const rowIndex = newSections[sectionIndex].rows.findIndex((r) => r.id === rowId);
    if (rowIndex > -1) {
      newSections[sectionIndex].rows[rowIndex][field] = value;
      setSections(newSections);
    }
  };

  const handleAddRow = (sectionIndex: number) => {
    const newSections = [...sections];
    newSections[sectionIndex].rows.push({ id: generateId(), jsonKey: `new_key_${Date.now()}`, name: '', table: '', condition: '', isNew: true});
    setSections(newSections);
  };

  const handleDeleteRow = (sectionIndex: number, rowId: string) => {
    const newSections = [...sections];
    newSections[sectionIndex].rows = newSections[sectionIndex].rows.filter((r) => r.id !== rowId);
    setSections(newSections);
  };
  
  // 将前端结构还原回后端的结构
  const handleSave = () => {
    const result: BackendData = {};

    sections.forEach((section) => {
      const contentObj: Record<string, InnerItem> = {};
      
      section.rows.forEach((row) => {
        // 过滤掉完全为空的行（可选逻辑）
        if (!row.name && !row.table && !row.condition) return;

        // 构建内部对象
        contentObj[row.jsonKey] = {
          name: row.name.trim(),
          table: row.table.trim(),
          condition: row.condition.trim(),
        };
      });

      result[section.title] = contentObj;
    });

    console.log('提交给后端的新结构数据:', result);
    onSubmit(result);
    message.success('配置已保存');
  };

  const mapEntityName = (text: string) => {
    if (text === 'Fund') return '基金';
    if (text === 'Manager') return '管理人';
    if (text === 'Custodian') return '托管人';
    if (text === 'LimitPartner') return '有限合伙人';
    if (text === 'Target') return '目标公司';
    if (text === 'Fund-Management-Manager') return '管理';
    if (text === 'LimitPartner-LpInvestment-Fund') return 'LP投资';
    if (text === 'Fund-Custodianship-Custodian') return '托管';
    if (text === 'Fund-FundInvestment-Target') return '基金投资';
    return text;
  }

  const getColumnsForEntity = (sectionIndex: number) => [
    {
      title: '实体名',
      dataIndex: 'name',
      key: 'name',
      width: '30%',
      render: (text: string, record: TableRow) => (
        <LongTextInput
          value={mapEntityName(text)}
          placeholder="输入实体名"
          // autoSize={{ minRows: 1 }}
          spellCheck={false}
          onChange={(e) => handleFieldChange(sectionIndex, record.id, 'name', e.target.value)}
          // variant="borderless"
          style={{ 
            resize: 'none',
            wordBreak: 'break-all', // <--- 关键：确保实体名太长时换行而不是撑开
            width: '100%'
          }}
        />
      ),
    },

    {
      title: '表名',
      dataIndex: 'table',
      key: 'table',
      width: '35%',
      render: (text: string, record: TableRow) => {
        // 核心逻辑：如果是新行(isNew=true)，显示Input；如果是已有行，显示文本
        if (record.isNew) {
          return (
            <LongTextInput
              value={text}
              placeholder="输入表名"
              // autoSize={{ minRows: 1 }}
              spellCheck={false}
              onChange={(e) => handleFieldChange(sectionIndex, record.id, 'table', e.target.value)}
              variant="borderless"
              style={{ 
                resize: 'none',
                wordBreak: 'break-all', // <--- 关键：确保实体名太长时换行而不是撑开
                width: '100%'
              }}
            />
          );
        }
        // 不可编辑状态
        return (
          <div style={{ wordBreak: 'break-all', paddingLeft: '9px', paddingRight: '9px', color: '#333', fontWeight: 400, display: 'flex', alignItems: 'center' }}>
            <Text ellipsis={{tooltip: text}}> {text}</Text>
          </div>
        );
      },
    },

    {
      title: '条件',
      dataIndex: 'condition',
      key: 'condition',
      width: '25%',
      render: (text: string, record: TableRow) => {
        if (record.isNew) {
          return (
            <LongTextInput
              value={text}
              placeholder="输入条件"
              // autoSize={{ minRows: 1 }}
              spellCheck={false}
              onChange={(e) => handleFieldChange(sectionIndex, record.id, 'condition', e.target.value)}
              variant="borderless"
              style={{ 
                resize: 'none',
                wordBreak: 'break-all',
                width: '100%'
              }}
            />
          );
        }
        // 不可编辑状态
        return (
          <div style={{ wordBreak: 'break-all', paddingLeft: '9px', paddingRight: '9px', color: '#333', fontWeight: 400, display: 'flex', alignItems: 'center' }}>
            <Text ellipsis={{tooltip: text}}> {text}</Text>
          </div>
        );
      },
    },

    {
      title: '操作',
      key: 'action',
      width: '10%',
      align: 'center' as const,
      render: (_: any, record: TableRow) => (
        <Popconfirm title="删除此行?" onConfirm={() => handleDeleteRow(sectionIndex, record.id)}>
           <Button type="text" danger icon={<DeleteOutlined />} />
        </Popconfirm>
      ),
    },
  ];

  const getColumnsForRelation = (sectionIndex: number) => [
    {
      title: '源实体名',
      dataIndex: 'srcName',
      key: 'srcName',
      width: '30%',
      render: (text: string, record: TableRow) => {
        // 核心逻辑：如果是新行(isNew=true)，显示Input；如果是已有行，显示文本
        if (record.isNew) {
          return (
            <LongTextInput
              value={text}
              placeholder="输入表名"
              // autoSize={{ minRows: 1 }}
              spellCheck={false}
              onChange={(e) => handleFieldChange(sectionIndex, record.id, 'srcName', e.target.value)}
              variant="borderless"
              style={{
                resize: 'none',
                wordBreak: 'break-all', // <--- 关键：确保实体名太长时换行而不是撑开
                width: '100%'
              }}
            />
          );
        }
       // 不可编辑状态
        return (
          <div style={{ wordBreak: 'break-all', paddingLeft: '9px', paddingRight: '9px', color: '#333', fontWeight: 400, display: 'flex', alignItems: 'center' }}>
            <Text ellipsis={{tooltip: text}}> {text}</Text>
          </div>
        );
      },
    },

    {
      title: '关系名',
      dataIndex: 'relationName',
      key: 'relationName',
      width: '30%',
      render: (text: string, record: TableRow) => (
        <LongTextInput
          value={text}
          placeholder="输入实体名"
          // autoSize={{ minRows: 1 }}
          spellCheck={false}
          onChange={(e) => handleFieldChange(sectionIndex, record.id, 'relationName', e.target.value)}
          // variant="borderless"
          style={{
            resize: 'none',
            wordBreak: 'break-all', // <--- 关键：确保实体名太长时换行而不是撑开
            width: '100%'
          }}
        />
      ),
    },

    {
      title: '目标实体名',
      dataIndex: 'destName',
      key: 'destName',
      width: '30%',
      render: (text: string, record: TableRow) => {
        // 核心逻辑：如果是新行(isNew=true)，显示Input；如果是已有行，显示文本
        if (record.isNew) {
          return (
            <LongTextInput
              value={text}
              placeholder="输入表名"
              // autoSize={{ minRows: 1 }}
              spellCheck={false}
              onChange={(e) => handleFieldChange(sectionIndex, record.id, 'destName', e.target.value)}
              variant="borderless"
              style={{
                resize: 'none',
                wordBreak: 'break-all', // <--- 关键：确保实体名太长时换行而不是撑开
                width: '100%'
              }}
            />
          );
        }
       // 不可编辑状态
        return (
          <div style={{ wordBreak: 'break-all', paddingLeft: '9px', paddingRight: '9px', color: '#333', fontWeight: 400, display: 'flex', alignItems: 'center' }}>
            <Text ellipsis={{tooltip: text}}> {text}</Text>
          </div>
        );
      },
    },

    {
      title: '操作',
      key: 'action',
      width: '10%',
      align: 'center' as const,
      render: (_: any, record: TableRow) => (
        <Popconfirm title="删除此行?" onConfirm={() => handleDeleteRow(sectionIndex, record.id)}>
           <Button type="text" danger icon={<DeleteOutlined />} />
        </Popconfirm>
      ),
    },
  ];

  const getColumns = (sectionTitile: string, sectionIndex: number) => sectionTitile === 'relationships' ? getColumnsForRelation(sectionIndex) : getColumnsForEntity(sectionIndex);

  return (
    <div style={{ 
      position: 'absolute', 
      top: 0, bottom: 0, left: 0, right: 0, 
      display: 'flex', 
      flexDirection: 'column',
      background: '#ffffffff',
      overflow: 'hidden' 
    }}>

      <div className="thin-scroll" style={{ 
        flex: 1, 
        minHeight: 0, 
        overflowY: 'auto', 
        padding: '0px',
        paddingBottom: '0px',
        paddingTop: '0px'
      }}>
        
        {sections.map((section, index) => (
          <Card 
            key={section.title + index}
            style={{ 
              marginBottom: '5px', 
              boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
              width: '100%'
            }}
            title={
              <span style={{ color: '#1677ff', fontSize: '20px', fontWeight: 800, letterSpacing: '1px' }}>
                {section.title === 'relationships' ? 'RELATION' : (section.title === 'objects' ? 'ENTITY' : section.title.toUpperCase())}
              </span>
            }
          >
            <Table
              className="custom-scroll-table"
              dataSource={section.rows}
              columns={getColumns(section.title, index)}
              rowKey="id"
              pagination={false}
            //   bordered
              size="small"
              scroll={{ y: '30vh' }} 
              footer={() => (
                <Button type="dashed" onClick={() => handleAddRow(index)} block icon={<PlusOutlined />}>
                  添加新映射
                </Button>
              )}
            />
          </Card>
        ))}

        {sections.length === 0 && (
          <div style={{ textAlign: 'center', color: '#999', marginTop: 50 }}>暂无配置数据</div>
        )}
      </div>

      <div style={{
        position: 'absolute',
        bottom: 20,
        right: 20,
        zIndex: 999,
        pointerEvents: 'none' 
      }}>
        <Button 
          type="primary" 
          shape="round" 
          size="small" 
          icon={<SaveOutlined />} 
          onClick={handleSave}
          style={{ 
            height: '35px', 
            padding: '0 20px', 
            fontSize: '14px',
            boxShadow: '0 4px 12px rgba(22, 119, 255, 0.4)',
            pointerEvents: 'auto' 
          }}
        >
          保存更改
        </Button>
      </div>
    </div>
  );
};

export default OntologyDefinitionEditor;