import React, { useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { IconChevron, IconBrain } from "../Icons/Icons";
import { AGENT_ID } from "../Constants";
import "./ChatPanel.css";

const IconPlane = ({ size = 18 }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path d="M3 12l18-8-6 18-3-7-7-3Z" stroke="currentColor" strokeLinejoin="round" />
  </svg>
);

// 轻量上传图标（内联，避免改动 Icons 库）
const IconUpload = ({ size = 18 }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path
      d="M12 5v8m0-8l-4 4m4-4l4 4M5 19h14"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

// 轻量刷新图标（内联，避免改动 Icons 库）
const IconRefresh = ({ size = 16 }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path
      d="M4 4v6h6M20 20v-6h-6M6.5 17.5A7 7 0 0 0 18 13M17.5 6.5A7 7 0 0 0 6 11"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

// 高级设置编辑（铅笔）图标（内联）
const IconEdit = ({ size = 16 }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path
      d="M5 19l1.5-5.5L15 5l4 4-8.5 8.5L5 19Z"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M14 6l4 4"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

// —— Chat 消息 —— //
type UserId = "1";
type Role = "ai" | "user";
type Message = {
  user_id: UserId;
  role: Role;
  text?: string;
  listItems?: string[];
  /** 新场景逻辑：传后端的 agent_id */
  agent_id?: string;
  checkpoint_id?: string;
  /** 仅作占位标记（实际文件通过 window.__DA_UPLOAD_FILES 传递） */
  file_upload?: string;
};

// —— 高级设置项类型 —— //
type AdvancedItemKey = "system_prompt" | "temperature";
type AdvancedItem = {
  key: AdvancedItemKey;
  label: string;
  value: string;
  editableValue: string;
  isEditing: boolean;
};

// 初始高级设置项（方便后续扩展）
const INITIAL_ADVANCED_ITEMS: AdvancedItem[] = [
  {
    key: "system_prompt",
    label: "system_prompt",
    value: "你是擅长基于本体信息，调用本体工具解决生物信息科学实验任务的专家。\n" +
        "你将获得自然语言的任务query以及一组工具。你的任务是结合推理并调用工具来完成实验创建任务\n" +
        "\n" +
        "实验创建任务一般需要按如下几个步骤执行：\n" +
        "（1）确认用户提供的信息是否完整，创建实验至少需要抗体样本、假病毒样本、细胞样本三个信息，如果信息不完整可以请求用户补充\n" +
        "（2）通过本体查询抗体样本、假病毒样本、细胞样本的编号\n" +
        "（3）通过本体Action确认抗体样本、假病毒样本、细胞样本的余量是否充足，若不充足则无法创建实验\n" +
        "（4）通过本体Action创建实验\n" +
        "（5）若实验没有研究员，则为用户推荐研究员\n" +
        "（6）实验步骤请参考本体中实验手册（ExpManual）提供的信息\n" +
        "\n" +
        "exp_procedures:\n" +
        "（1）中和孔实验操作：弃旧液，清洗1次，病毒10倍稀释，每阶8重复\n" +
        "（2）中和滴度实验操作：加入孵育后的样品，使用系统程序进行检版，保存数据\n" +
        "（3）拟合分析实验操作：通过非线性回归算法拟合出剂量-效应曲线",
    editableValue: "系统prompt",
    isEditing: false,
  },
  {
    key: "temperature",
    label: "temperature",
    value: "0.7",
    editableValue: "0.7",
    isEditing: false,
  },
];

// —— 路由 state —— //
type LocationState = {
  /** 来自 StartPanel 快速创建成功时携带的 agent_name（优先根据它选中下拉） */
  agentName?: string;
  /** 兼容原逻辑：从路由传来的默认 agent_id */
  defaultScenarioAgentId?: string;
};

// 为了避免引入新模块，使用 window 全局临时缓存文件
declare global {
  interface Window {
    __DA_UPLOAD_FILES__?: File[];
  }
}

/** 中间省略：仅展示前 head 与后 tail 个字符；若总长不超过 head+tail 则不省略，且不允许重合 */
function ellipsizeMiddle(text: string, head = 20, tail = 20): string {
  if (!text) return "";
  const len = text.length;
  if (len <= head + tail) return text; // 不重合，直接展示原文
  return text.slice(0, head) + "..." + text.slice(len - tail);
}

/** 从完整列表中随机挑选最多 count 个条目（不重复） */
function pickRandomCards<T>(source: T[], count: number): T[] {
  if (!source || source.length === 0) return [];
  if (source.length <= count) return source.slice();
  const indices = new Set<number>();
  while (indices.size < count) {
    indices.add(Math.floor(Math.random() * source.length));
  }
  return Array.from(indices).map((i) => source[i]);
}

/** 所有“问数”相关的卡片配置 */
const QUESTION_CARDS: Array<{ title: string; question: string }> = [
  { title: "用例1", question: "安排BD55-1111和XBB.1.5的中和实验" },
  { title: "用例2", question: "安排BD55-1111, virus_type12352, huh-7中和实验" },
];

export default function Chat(): React.JSX.Element {
  const [msg, setMsg] = useState("");
  // “猜你想问”区域当前展示的卡片（最多 3 张）
  const [cardData, setCardData] = useState<Array<{ title: string; question: string }>>(() =>
    pickRandomCards(QUESTION_CARDS, 3)
  );
  // 高级设置折叠/展开
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
  // 高级设置项
  const [advancedItems, setAdvancedItems] = useState<AdvancedItem[]>(INITIAL_ADVANCED_ITEMS);

  // —— 上传相关 —— //
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  /** 最近一次通过上传按钮选择的文件名（逗号分隔），用于界面展示 */
  const [uploadedFilesLabel, setUploadedFilesLabel] = useState<string>("");
  /** 兼容旧结构：用于向下传递的占位（不再包含真实数据） */
  const [uploadedFilesJSON, setUploadedFilesJSON] = useState<string>("");

  const navigate = useNavigate();
  const location = useLocation() as { state?: LocationState };
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const handleSend = () => {
    const text = msg.trim();
    if (!text) return;
    setMsg("");

    const hasFiles = Array.isArray(window.__DA_UPLOAD_FILES__) && window.__DA_UPLOAD_FILES__!.length > 0;

    const outgoing: Message = {
      user_id: "1",
      role: "user",
      text,
      agent_id: AGENT_ID,
      checkpoint_id: "",
      // 仅作“占位标识”，实际文件通过 window.__DA_UPLOAD_FILES__ 传递
      file_upload: hasFiles ? "__FILES_IN_WINDOW__" : "",
    };

    // 跳转并传递 Message
    navigate("/dialogue", { state: { Message: outgoing } });

    // 发送后仅清 UI 提示，不清 window.__DA_UPLOAD_FILES__（交由 Dialogue 消费后清理）
    setUploadedFilesLabel("");
    setUploadedFilesJSON("");
  };

  // 回车发送，Shift+Enter 换行；输入法未上屏(isComposing)时不触发发送
  const handleKeyDown: React.KeyboardEventHandler<HTMLTextAreaElement> = (e) => {
    if (e.key !== "Enter") return;

    // 组合输入未完成时不发送
    // @ts-expect-error react types don't expose native flag well
    const isComposing = e.isComposing || (e.nativeEvent as any)?.isComposing;
    if (isComposing) return;

    // 含 Shift -> 换行；否则发送
    if (e.shiftKey) return;

    e.preventDefault();
    handleSend();
  };

  const pickTemplate = (q: string) => {
    setMsg(q);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleShuffleCards = () => {
    setCardData(pickRandomCards(QUESTION_CARDS, 3));
  };

  const triggerSelectFiles = () => fileInputRef.current?.click();

  // —— 选择文件 —— //
  const handleFilesSelected: React.ChangeEventHandler<HTMLInputElement> = async (e) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
       if (!files.length) return;

    // 记录文件名用于 UI 提示
    const names = files.map((f) => f.name).join(", ");
    setUploadedFilesLabel(names);

    // 保留原函数名，改为本地缓存文件对象（不再读取 dataURL / 不再上传）
    await uploadFiles(files);

    // 允许选择同名文件
    e.target.value = "";
  };

  // —— 兼容：保留函数名，以尽量少改结构。现在仅把文件缓存到 window.__DA_UPLOAD_FILES__ —— //
  async function uploadFiles(files: File[]) {
    setUploading(true);
    try {
      // 把真实 File[] 放到全局，供 Dialogue 发起 multipart/form-data 请求时带上
      window.__DA_UPLOAD_FILES__ = files;
      // 为兼容对话页的 Message 结构，这里给个占位（不包含真实文件数据）
      setUploadedFilesJSON("__FILES_IN_WINDOW__");
      console.log("[ChatPanel] 已缓存文件到 window.__DA_UPLOAD_FILES__，数量：", files.length);
    } catch (err) {
      console.error("处理文件失败：", err);
      alert("文件处理失败，请稍后重试。");
    } finally {
      setUploading(false);
    }
  }

  // —— 高级设置交互 —— //
  const toggleAdvanced = () => {
    setIsAdvancedOpen((prev) => !prev);
  };

  const startEditItem = (index: number) => {
    setAdvancedItems((prev) =>
      prev.map((item, i) =>
        i === index ? { ...item, isEditing: true, editableValue: item.value } : item
      )
    );
  };

  const handleAdvancedChange = (index: number, next: string) => {
    setAdvancedItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, editableValue: next } : item))
    );
  };

  const confirmEditItem = (index: number) => {
    setAdvancedItems((prev) =>
      prev.map((item, i) =>
        i === index ? { ...item, value: item.editableValue, isEditing: false } : item
      )
    );
  };

  const cancelEditItem = (index: number) => {
    setAdvancedItems((prev) =>
      prev.map((item, i) =>
        i === index ? { ...item, editableValue: item.value, isEditing: false } : item
      )
    );
  };

  return (
    <div className="data-scope chat-panel">
      <main className="da-main">
        <section className="da-hero" aria-label="欢迎">
          <h1 className="da-hero-title">Hi，我是昌平实验室DataAgent</h1>
          <p className="da-hero-sub">在该智能体中，您可以与智能体对话，开展快速数据分析、调研</p>
        </section>

        <section className="da-input-card da-input-card--large" aria-label="输入与工具">
          <textarea
            ref={inputRef}
            className="da-input"
            placeholder="Hi，有什么可以帮助你的"
            value={msg}
            onChange={(e) => setMsg(e.target.value)}
            onKeyDown={handleKeyDown}
            aria-label="对话输入框"
          />
          <div className="da-input-tools">
            <div className="da-input-left">
              {/* 模型选择 */}
              <label className="da-select" aria-label="模型选择">
                <select defaultValue="DeepSeek">
                  <option>DeepSeek</option>
                </select>
                <span className="da-select-caret" aria-hidden="true">
                  <IconChevron />
                </span>
              </label>

              {/* —— 上传文件按钮 —— */}
              <button
                type="button"
                className="da-chip-toggle"
                onClick={triggerSelectFiles}
                disabled={uploading}
                aria-label="上传文件"
                title="上传文件"
              >
                <span>
                  <IconUpload />
                </span>
                <span>
                  {uploading
                    ? "处理文件中…"
                    : uploadedFilesLabel
                    ? `已选择：${uploadedFilesLabel}`
                    : "上传文件"}
                </span>
              </button>
              {/* 隐藏的文件选择器 */}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                style={{ display: "none" }}
                onChange={handleFilesSelected}
              />
            </div>

            <button className="da-send-button" type="button" aria-label="发送消息" onClick={handleSend}>
              <IconPlane />
            </button>
          </div>
        </section>

        <section className="da-tools">
          <div className="da-tools-header">
            <div className="da-tabs" role="tablist" aria-label="猜你想问">
              <button role="tab" aria-selected={true} className="da-tab is-active" type="button">
                猜你想问
              </button>
            </div>
            <button
              type="button"
              className="da-chip-toggle da-refresh-btn"
              onClick={handleShuffleCards}
              aria-label="换一换"
            >
              <span>换一换</span>
              <span>
                <IconRefresh />
              </span>
            </button>
          </div>

          <div className="da-cards">
            {cardData.map((item) => (
              <button
                key={item.title}
                type="button"
                className="da-card da-entry da-entry-btn"
                onClick={() => pickTemplate(item.question)}
                aria-label={`使用模板：${item.title}`}
                /** 鼠标悬停时展示完整内容 */
                title={item.question}
              >
                <div className="da-entry-top">{item.title}</div>
                <div className="da-entry-question">
                  {ellipsizeMiddle(item.question, 30, 30)}
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* ===== 高级设置区域 ===== */}
        <section className="da-advanced" aria-label="高级设置">
          <button
            type="button"
            className="da-advanced-header"
            onClick={toggleAdvanced}
            aria-expanded={isAdvancedOpen}
          >
            ⚙ 高级设置
          </button>

          {isAdvancedOpen && (
            <div className="da-advanced-body">
              {advancedItems.map((item, index) => (
                <div className="da-advanced-row" key={item.key}>
                  <div className="da-advanced-label">{item.label}</div>
                  <div className="da-advanced-input-wrap">
                    {item.key === "system_prompt" ? (
                      // —— system_prompt 使用多行文本域 —— //
                      <textarea
                        className="da-advanced-input da-advanced-input--multiline"
                        value={item.isEditing ? item.editableValue : item.value}
                        readOnly={!item.isEditing}
                        onChange={(e) => handleAdvancedChange(index, e.target.value)}
                        rows={8}
                      />
                    ) : (
                      // 其他字段仍然使用单行 input
                      <input
                        className="da-advanced-input"
                        value={item.isEditing ? item.editableValue : item.value}
                        readOnly={!item.isEditing}
                        onChange={(e) => handleAdvancedChange(index, e.target.value)}
                      />
                    )}
                  </div>
                  <div className="da-advanced-actions">
                    {!item.isEditing && (
                      <button
                        type="button"
                        className="da-advanced-edit-btn"
                        onClick={() => startEditItem(index)}
                        aria-label={`编辑${item.label}`}
                      >
                        <IconEdit />
                      </button>
                    )}
                    {item.isEditing && (
                      <>
                        <button
                          type="button"
                          className="chat-toggle-btn is-active da-advanced-confirm"
                          onClick={() => confirmEditItem(index)}
                        >
                          确认
                        </button>
                        <button
                          type="button"
                          className="chat-toggle-btn da-advanced-cancel"
                          onClick={() => cancelEditItem(index)}
                        >
                          取消
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
