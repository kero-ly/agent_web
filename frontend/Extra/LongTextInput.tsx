import React, { useState } from 'react';
import { Input, Popover } from 'antd';
import type { InputProps } from 'antd';

interface LongTextInputProps extends InputProps {
  popupMaxHeight?: number;
  popupMaxWidth?: number;
}

const LongTextInput: React.FC<LongTextInputProps> = ({ 
  value, 
  popupMaxHeight = '40vh', 
  popupMaxWidth = '50vh',
  onFocus, // 解构出原本可能传入的事件
  onBlur,
  ...props 
}) => {
  // 控制鼠标悬停的显示意图
  const [hoverOpen, setHoverOpen] = useState(false);
  // 控制输入框是否处于编辑（焦点）状态
  const [isFocused, setIsFocused] = useState(false);
  // 只有在鼠标悬停 且 输入框没有焦点时，才显示 Popover
  const finalOpen = hoverOpen && !isFocused;
  
  const contentStyle: React.CSSProperties = {
    maxHeight: popupMaxHeight,
    maxWidth: popupMaxWidth,
    overflowY: 'auto',       
    overflowX: 'hidden',
    whiteSpace: 'pre-wrap', 
    wordBreak: 'break-all',
    fontSize: '14px',
    lineHeight: '1.6',
    color: '#222222ff',
  };

  // 处理获取焦点事件
  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(true);
    setHoverOpen(false); // 聚焦时立即关闭悬停层
    if (onFocus) onFocus(e); // 如果外部传入了 onFocus，继续执行
  };

  // 处理失去焦点事件
  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(false);
    if (onBlur) onBlur(e); // 如果外部传入了 onBlur，继续执行
  };

  // 处理 Popover 的显隐变化（主要是 hover 触发）
  const handleOpenChange = (visible: boolean) => {
    // 只有在没聚焦的时候，才允许更新 hover 状态
    // 如果当前是聚焦状态，强制忽略 hover 触发的显示请求
    if (!isFocused) {
      setHoverOpen(visible);
    }
  };

  if (!value) {
    return <Input value={value} onFocus={onFocus} onBlur={onBlur} {...props} />;
  }

  return (
    <Popover
      content={<div style={contentStyle}>{value}</div>}
      title={<span style={{ color: '#000' }}>详情</span>}
      trigger="hover"
      placement="top"
      mouseEnterDelay={0.5}
      overlayInnerStyle={{ backgroundColor: '#f5f5f5' }}
      open={finalOpen} // 完全受控模式
      onOpenChange={handleOpenChange} // 监听 hover 变化
    >
      <Input 
        value={value} 
        {...props} 
        onFocus={handleFocus} // 绑定焦点事件
        onBlur={handleBlur}   // 绑定失焦事件
      />
    </Popover>
  );
};

export default LongTextInput;