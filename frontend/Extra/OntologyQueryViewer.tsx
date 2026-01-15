import React, { useState, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeRaw from 'rehype-raw';
import rehypeKatex from 'rehype-katex';

// 定义块结构
type ContentBlock = 
  | { type: 'markdown'; content: string }
  | { type: 'query-button'; hiddenContent: string };

interface OntologyQueryViewerProps {
  content: string;
}

// --- 炫酷按钮组件 (只负责展示被隐藏的前半部分) ---
const QueryHiddenBlock: React.FC<{ hiddenContent: string }> = ({ hiddenContent }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div style={{ margin: '12px 0' }}>
      {!isExpanded ? (
        <button
          onClick={() => setIsExpanded(true)}
          style={{
            background: 'linear-gradient(135deg, #ec4899 0%, #8b5cf6 100%)',
            border: 'none',
            borderRadius: '8px',
            padding: '10px 16px',
            color: 'white',
            fontWeight: 'bold',
            cursor: 'pointer',
            display: 'inline-flex', // 改为 inline-flex 看起来更像一个插入的组件
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 4px 12px rgba(139, 92, 246, 0.4)',
            transition: 'all 0.2s ease',
            outline: 'none',
            fontSize: '14px',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'translateY(-2px) scale(1.02)';
            e.currentTarget.style.boxShadow = '0 6px 16px rgba(139, 92, 246, 0.6)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'translateY(0) scale(1)';
            e.currentTarget.style.boxShadow = '0 4px 12px rgba(139, 92, 246, 0.4)';
          }}
        >
          <span style={{ fontSize: '16px' }}>🔍</span>
          <span>点击查看本体查询详情</span>
        </button>
      ) : (
        <div 
          style={{ 
            border: '1px solid #e2e8f0', 
            borderRadius: '6px', 
            background: '#f8fafc',
            overflow: 'hidden',
            animation: 'fadeIn 0.2s ease-out'
          }}
        >
          <div 
            onClick={() => setIsExpanded(false)}
            style={{
              background: '#e2e8f0',
              padding: '4px 8px',
              fontSize: '11px',
              color: '#475569',
              cursor: 'pointer',
              display: 'flex',
              justifyContent: 'space-between'
            }}
          >
            <strong>查询语句 (点击收起)</strong>
            <span>✕</span>
          </div>
          <div style={{ 
            padding: '10px', 
            fontSize: '13px', 
            color: '#334155',
            fontFamily: 'monospace',
            wordBreak: 'break-all',
            lineHeight: 1.4
          }}>
            {hiddenContent}
          </div>
        </div>
      )}
       <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(-4px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
};

// --- 主解析器组件 ---
const OntologyQueryViewer: React.FC<OntologyQueryViewerProps> = ({ content }) => {
  const parsedBlocks = useMemo(() => {
    if (!content) return [];

    const lines = content.split('\n');
    const blocks: ContentBlock[] = [];
    
    // Markdown 缓冲区
    let currentMarkdownBuffer: string[] = [];

    lines.forEach((line) => {
      const trimmedLine = line.trim();

      // 判定逻辑：
      // 1. 以 "使用本体查询:" 开头
      // 2. 必须包含分隔符 ")#"
      if (trimmedLine.startsWith('使用本体查询:') && line.includes(')#')) {
        
        // 1. 先把之前积攒的普通文本处理掉
        if (currentMarkdownBuffer.length > 0) {
          blocks.push({
            type: 'markdown',
            content: currentMarkdownBuffer.join('\n')
          });
          currentMarkdownBuffer = []; // 清空缓冲区
        }

        // 2. 找到切割点 (找到第一个 )# 的位置)
        const splitIndex = line.indexOf(')#');

        // Part A: 包含 ) 在内的前半部分 -> 放入按钮隐藏
        const hiddenPart = line.substring(0, splitIndex + 2);
        
        // Part B: 包含 # 在内的后半部分 -> 作为普通文本显示
        const visiblePart = line.substring(splitIndex + 2);

        // 3. 推入按钮块
        blocks.push({
          type: 'query-button',
          hiddenContent: hiddenPart
        });

        // 4. 将后半部分推入缓冲区 (作为一个新行的开始)
        // 这样它会和后续的普通文本合并，或者独立成为一行 Markdown
        if (visiblePart) {
          currentMarkdownBuffer.push(visiblePart);
        }

      } else {
        // 普通行，直接放入缓冲区
        currentMarkdownBuffer.push(line);
      }
    });

    // 循环结束，处理剩余的 Markdown
    if (currentMarkdownBuffer.length > 0) {
      blocks.push({
        type: 'markdown',
        content: currentMarkdownBuffer.join('\n')
      });
    }

    return blocks;
  }, [content]);

  return (
    <div className="markdown-container"  style={{ 
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      color: '#1f2937',
      lineHeight: 1.6
    }}>
       
       {/* 给回答中的markdown表格增加样式 */}
      <style>{`
        .markdown-container table {
          border-collapse: collapse;
          width: 100%;
          margin: 16px 0;
          font-size: 14px;
        }
        .markdown-container th, 
        .markdown-container td {
          border: 1px solid #d1d5db;
          padding: 8px 12px;
          text-align: left;
        }
        .markdown-container th {
          background-color: #f3f4f6;
          font-weight: 600;
        }
        .markdown-container tr:nth-child(even) {
          background-color: #f9fafb;
        }
      `}</style>

      {parsedBlocks.map((block, index) => {
        if (block.type === 'query-button') {
          return (
            <QueryHiddenBlock 
              key={`q-${index}`} 
              hiddenContent={block.hiddenContent} 
            />
          );
        } else {
          return (
            <div key={`md-${index}`} className="markdown-body" style={{ marginBottom: '8px' }}>
              <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex, rehypeRaw]}>
                {block.content}
              </ReactMarkdown>
            </div>
          );
        }
      })}
    </div>
  );
};

export default OntologyQueryViewer;