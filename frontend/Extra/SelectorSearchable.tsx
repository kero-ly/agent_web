import React, { useState, useMemo, useEffect } from 'react';
import Select from 'react-select';
import { OptionType, selectorStyles, CustomSingleValue, CustomPlaceholder } from "./SelectorStyle";
import { mapEntityNameEn2Zh } from "./EntityMapper";

// 传过来的 实体实例数据类型
export interface NodeItem {
    id: string;
    name: string;
}

// 组件 Props 定义
interface SelectorSearchableProps {
    dataSource: NodeItem[] | string[]; // 父组件传入的大数据列表，NodeItem[]对应的是实例列表，string[]对应的是实体或action列表
    value?: string;                    // 当前选中的值，受控组件
    onChange: (id: string) => void;    // 以此将当前选择结果返回父组件
    placeholder: string;
}

function isNodeItemArray(data: NodeItem[] | string[]): data is NodeItem[] {
    return data.length > 0 && typeof data[0] !== 'string';
}

const SelectorSearchable: React.FC<SelectorSearchableProps> = ({
    dataSource,
    value,
    onChange,
    placeholder = "请搜索..."
}) => {
    // 将传入的 dataSource 转换为 select 需要的格式，使用 useMemo 缓存，只有当 dataSource 变化时才重新计算
    const allOptions = useMemo(() => {
        if (isNodeItemArray(dataSource)) {
            return dataSource.map((node) => ({
                value: node.id,
                label: node.name,
            }));
        } else {
            return dataSource.map((str) => ({
                value: str,
                label: mapEntityNameEn2Zh(str),
            }));
        }
    }, [dataSource]);

    // --- 内部状态管理（用于处理分页和搜索）---
    const [displayedOptions, setDisplayedOptions] = useState<OptionType[]>([]);
    const [inputValue, setInputValue] = useState('');
    const PAGE_SIZE = 50;
    const [page, setPage] = useState(1);

    // 计算当前应该显示哪些选项（搜索过滤 + 分页截取）
    const filteredAllOptions = useMemo(() => {
        if (!inputValue) return allOptions;
        const lowerInput = inputValue.toLowerCase();
        return allOptions.filter((opt) => 
            opt.label.toLowerCase().includes(lowerInput)
        );
    }, [inputValue, allOptions]);

    // 更新当前切片
    useEffect(() => {
        const slice = filteredAllOptions.slice(0, PAGE_SIZE * page);
        setDisplayedOptions(slice);
    }, [filteredAllOptions, page]);

    // 处理搜索输入
    const handleInputChange = (newValue: string) => {
        setInputValue(newValue);
        setPage(1); // 搜索变动时重置回第一页
    };

    // 处理滚动加载
    const handleScrollToBottom = () => {
        if (displayedOptions.length < filteredAllOptions.length) {
            setPage((prev) => prev + 1);
        }
    };

    // 根据传入的 value 找到对应的 Option 对象
    const selectedOption = useMemo(() => {
        const tmp = allOptions.find(opt => opt.value === value) || null;
        return tmp;
    }, [allOptions, value]);

    return (
        <Select
            value={selectedOption}
            // 当用户选择时，提取 value(id) 传给父组件
            onChange={(option) => onChange(option ? option.value : "")}
            options={displayedOptions}
            onInputChange={handleInputChange}
            filterOption={null}
            onMenuScrollToBottom={handleScrollToBottom}
            styles={selectorStyles} // 传入自定义样式
            components={{SingleValue: CustomSingleValue, Placeholder: CustomPlaceholder}}
            placeholder={placeholder}
            isSearchable={true}
            noOptionsMessage={() => "未找到对应选项"}
        />
    );
};

export default SelectorSearchable;