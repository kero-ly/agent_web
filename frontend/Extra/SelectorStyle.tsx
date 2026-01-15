import { components, StylesConfig, SingleValueProps, PlaceholderProps } from 'react-select';

// 定义 React-Select 需要的 Option 类型
export interface OptionType {
  value: string;
  label: string;
}

// --- 自定义组件展示选中值 ---
export const CustomSingleValue = (props: SingleValueProps<OptionType>) => {
  return (
    <components.SingleValue {...props}>
      {/* title 属性实现了鼠标悬停显示完整内容 */}
      <div title={props.data.label} style={{ width: '100%' }}>
        {props.children}
      </div>
    </components.SingleValue>
  );
};

// --- 自定义组件展示 Placeholder ---
export const CustomPlaceholder = (props: PlaceholderProps<OptionType>) => {
  return (
    <components.Placeholder {...props}>
      {/* props.children 在这里就是 placeholder 的文本字符串 */}
      <div title={props.children as string}>
        {props.children}
      </div>
    </components.Placeholder>
  );
};

// --- 自定义可搜索的下拉选择框样式配置 ---
export const selectorStyles: StylesConfig<OptionType, false> = {
  control: (provided, state) => ({
    ...provided,
    borderRadius: '9999px',
    padding: '0px 10px',
    fontSize: '14px',
    cursor: 'pointer',
    border: '1px solid #e5e7eb', 
    boxShadow: 'none', 
    '&:hover': {
      borderColor: '#9ca3af', 
    }
  }),

  // 限制值容器不换行
  valueContainer: (provided) => ({
    ...provided,
    flexWrap: 'nowrap', 
    whiteSpace: 'nowrap',
    overflow: 'hidden',
  }),

  // 针对“选中值”的样式：不换行，超出显示省略号
  singleValue: (provided) => ({
    ...provided,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    position: 'absolute', // 绝对定位通常能更好地控制单行溢出
    top: '50%',
    transform: 'translateY(-50%)',
  }),

  // 针对“Placeholder”的样式：不换行，超出显示省略号
  placeholder: (provided) => ({
    ...provided,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    position: 'absolute',
    top: '50%',
    transform: 'translateY(-50%)',
  }),

  // 下拉菜单容器
  menu: (provided) => ({
    ...provided,
    borderRadius: '12px',
    marginTop: '8px',
    overflow: 'hidden',
    fontSize: '14px',
    width: '100%', 
    minWidth: '40vh',
    zIndex: 9999,
    // boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
    background: '#f5f5f5',
  }),

  // 下拉列表容器 (设置高度 + 自定义细滚动条)
  menuList: (provided) => ({
    ...provided,
    maxWidth: '100%',
    maxHeight: '60vh', // 限制最大高度，超过这个高度就会出现滚动条
    padding: '4px', 
    // 设置细滚动条 - Webkit浏览器 (Chrome, Safari, Edge)
    '::-webkit-scrollbar': {
      width: '4px',     // 纵向滚动条宽度
      height: '4px',    // 横向滚动条高度
    },
    '::-webkit-scrollbar-track': {
      background: 'transparent', // 轨道背景透明
    },
    '::-webkit-scrollbar-thumb': {
      background: '#d1d5db',    // 滚动条滑块颜色
      borderRadius: '4px',      // 滑块圆角
    },
    '::-webkit-scrollbar-thumb:hover': {
      background: '#9ca3af',
    },
    // 设置细滚动条 - Firefox浏览器
    scrollbarWidth: 'thin',      // 设为细滚动条
    scrollbarColor: '#d1d5db transparent', // 滑块颜色 轨道颜色
  }),

  // 下拉选项列表
  option: (provided, state) => ({
    ...provided,
    background: '#f5f5f5',
    backgroundColor: state.isSelected ? '#eee' : 'white',
    borderRadius: '12px',
    color: '#2e2e2eff',
    fontSize: '14px',
    '&:hover': {
      backgroundColor: '#baccf0ff',
    }
  }),
  
  // 去掉输入框里竖线的样式
  indicatorSeparator: () => ({
    display: 'none',
  }),
};