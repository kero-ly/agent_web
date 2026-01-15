import React, { useState, useRef, useEffect, useMemo } from 'react';
import ReactMarkdown, { Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css'; // 引入KaTeX的样式

interface MarkdownTableCellProps {
  /** 要格式化的文本 */
  children?: string;
  /** 最大显示行数（基于实际渲染高度） */
  maxLines?: number;
  /** 是否可点击展开/收起 */
  expandable?: boolean;
  /** 自定义类名 */
  className?: string;
  /** 自定义样式 */
  style?: React.CSSProperties;
}

/**
 * 使用 react-markdown 的表格单元格格式化组件
 */
const MarkdownTableCell: React.FC<MarkdownTableCellProps> = ({
  children,
  maxLines = 2,
  expandable = true,
  className = '',
  style,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [needsExpand, setNeedsExpand] = useState(false);
  const [lineHeight, setLineHeight] = useState(24);
  const contentRef = useRef<HTMLDivElement>(null);
  
  // 格式化文本：如果是JSON，转换为Markdown格式的文本
  const formattedText = useMemo(() => {
    if (!children) return '';
    
    try {
      const parsed = JSON.parse(children);
      if (typeof parsed === 'object' && parsed !== null) {
        // 将JSON对象转换为Markdown格式
        const markdownLines = Object.entries(parsed).map(([key, value]) => {
          if (typeof value !== "object") {
            const valueStr = String(value).replace(/\\n/g, '\n');
            return `**${key}**: ${valueStr}`;
          }

          if (typeof value === "object" && value !== null) {
            let str = '';
            const innerString = Object.entries(value)
              .map(([innerKey, innerValue]) => `&nbsp;&nbsp;&nbsp;&nbsp;- **${innerKey}**:${innerValue}`)
              .join('\n\n');

            str += innerString + '\n\n' + '---';
            return `**${key}**:\n\n ${str}`;
          }
        });
        return markdownLines.join('\n\n');
      }
    } catch {
      // 不是有效的 JSON，保持原样
      return children.replace(/\\n/g, '\n');
    }
    
    return children.replace(/\\n/g, '\n');
  }, [children]);
  
  // 定义 Markdown 组件配置
  const markdownComponents: Components = useMemo(() => ({
    // 自定义组件样式
    p: ({ children, ...props }) => (
      <p style={{ margin: '0.5em 0', lineHeight: 1.5 }} {...props}>
        {children}
      </p>
    ),
    strong: ({ children, ...props }) => (
      <strong style={{ fontWeight: 600 }} {...props}>
        {children}
      </strong>
    ),
    em: ({ children, ...props }) => (
      <em style={{ fontStyle: 'italic' }} {...props}>
        {children}
      </em>
    ),
    h1: ({ children, ...props }) => (
      <h1 style={{ fontSize: '1.5em', margin: '0.5em 0', fontWeight: 600 }} {...props}>
        {children}
      </h1>
    ),
    h2: ({ children, ...props }) => (
      <h2 style={{ fontSize: '1.3em', margin: '0.5em 0', fontWeight: 600 }} {...props}>
        {children}
      </h2>
    ),
    h3: ({ children, ...props }) => (
      <h3 style={{ fontSize: '1.1em', margin: '0.5em 0', fontWeight: 600 }} {...props}>
        {children}
      </h3>
    ),
    ul: ({ children, ...props }) => (
      <ul style={{ margin: '0.5em 0', paddingLeft: '1.5em' }} {...props}>
        {children}
      </ul>
    ),
    ol: ({ children, ...props }) => (
      <ol style={{ margin: '0.5em 0', paddingLeft: '1.5em' }} {...props}>
        {children}
      </ol>
    ),
    li: ({ children, ...props }) => (
      <li style={{ margin: '0.25em 0' }} {...props}>
        {children}
      </li>
    ),
    blockquote: ({ children, ...props }) => (
      <blockquote style={{
        borderLeft: '3px solid #ddd',
        margin: '0.5em 0',
        paddingLeft: '1em',
        color: '#666'
      }} {...props}>
        {children}
      </blockquote>
    ),
    // 修正的 code 组件 - 不再使用 inline 属性
    code: (props) => {
      const { className, children, ...rest } = props;
      const match = /language-(\w+)/.exec(className || '');
      const isInline = !className?.includes('language-');
      
      // 如果是内联代码
      if (isInline) {
        return (
          <code style={{
            backgroundColor: '#f5f5f5',
            padding: '2px 4px',
            borderRadius: '3px',
            fontFamily: 'monospace',
            fontSize: '0.9em'
          }} {...rest}>
            {children}
          </code>
        );
      }
      
      // 如果是代码块
      return (
        <pre style={{
          backgroundColor: '#f5f5f5',
          padding: '1em',
          overflow: 'auto',
          borderRadius: '3px',
          fontSize: '0.9em',
          margin: '0.5em 0'
        }}>
          <code className={className} {...rest}>
            {children}
          </code>
        </pre>
      );
    },
    a: ({ children, ...props }) => (
      <a style={{ color: '#0066cc', textDecoration: 'underline' }} {...props}>
        {children}
      </a>
    ),
    table: ({ children, ...props }) => (
      <div style={{ overflowX: 'auto', margin: '0.5em 0' }}>
        <table style={{ 
          borderCollapse: 'collapse',
          width: '100%',
          fontSize: '0.9em'
        }} {...props}>
          {children}
        </table>
      </div>
    ),
    th: ({ children, ...props }) => (
      <th style={{
        border: '1px solid #ddd',
        padding: '6px 8px',
        backgroundColor: '#f5f5f5',
        textAlign: 'left',
        fontWeight: 600
      }} {...props}>
        {children}
      </th>
    ),
    td: ({ children, ...props }) => (
      <td style={{
        border: '1px solid #ddd',
        padding: '6px 8px'
      }} {...props}>
        {children}
      </td>
    ),
    hr: () => (
      <hr style={{
        border: 'none',
        borderTop: '1px solid #ddd',
        margin: '1em 0'
      }} />
    ),
    del: ({ children, ...props }) => (
      <del style={{ textDecoration: 'line-through' }} {...props}>
        {children}
      </del>
    ),
  }), []);
  
  // 检测是否需要展开按钮
  const checkOverflow = () => {
    if (!contentRef.current || expanded) return;
    
    const element = contentRef.current;
    
    // 获取实际行高
    const computedStyle = window.getComputedStyle(element);
    const currentLineHeight = parseFloat(computedStyle.lineHeight);
    if (currentLineHeight && !isNaN(currentLineHeight)) {
      setLineHeight(currentLineHeight);
    }
    
    // 检查内容高度是否超过最大高度
    const maxHeight = maxLines * lineHeight;
    const isOverflowing = element.scrollHeight > maxHeight + 2;
    
    setNeedsExpand(isOverflowing);
  };
  
  // 初始化时检查
  useEffect(() => {
    const timer = setTimeout(checkOverflow, 100);
    return () => clearTimeout(timer);
  }, [formattedText, expanded]);
  
  // 监听窗口大小变化
  useEffect(() => {
    const handleResize = () => {
      checkOverflow();
    };
    
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);
  
  // 内容变化时检查
  useEffect(() => {
    checkOverflow();
  }, [formattedText]);
  
  return (
    <div className={`markdown-table-cell ${className}`} style={style}>
      <div
        ref={contentRef}
        style={{
          maxHeight: expanded ? 'none' : needsExpand ? `${maxLines * lineHeight}px` : 'auto',
          overflow: 'hidden',
        }}
      >
        <ReactMarkdown
          remarkPlugins={[remarkGfm, remarkMath]}
          rehypePlugins={[rehypeKatex]}
          components={markdownComponents}
        >
          {formattedText}
        </ReactMarkdown>
      </div>
      
      {expandable && needsExpand && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          style={{
            background: 'none',
            border: 'none',
            color: '#0066cc',
            cursor: 'pointer',
            padding: '2px 0',
            fontSize: '12px',
            marginTop: '4px',
            outline: 'none',
          }}
        >
          {expanded ? '收起' : '展开'}
        </button>
      )}
    </div>
  );
};

export default MarkdownTableCell;