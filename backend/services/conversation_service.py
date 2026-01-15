import json
import os
import traceback
import zipfile
from datetime import datetime
from pathlib import Path
from typing import Any, AsyncGenerator, Dict, List, Optional, Tuple
from uuid import uuid4

from langchain_core.messages import HumanMessage
from langchain_core.runnables import RunnableConfig
from loguru import logger
from sqlmodel import Session

from server.config import get_config
from ferry.utils.formatting_utils import add_prefix_to_md_images
from ferry.utils.storer_utils import clear_namespace

from ..dao.conversation_dao import ConversationDAO, MessageDAO
from ..dao.user_dao import UserDAO
from ..models.conversation import (
    ChatRequest,
    ChatResponse,
    Conversation,
    ConversationCreate,
    ConversationRead,
    ConversationUpdate,
    ConversationWithMessages,
    Message,
    MessageCreate,
    MessageRead,
    SpeakerType,
)
from .base_service import BaseService
from ferry.knowledge_base.memory import MemoryFactory
from ferry.utils.storer_utils import deserialize_state_from_store
from langgraph.config import get_store
from langgraph.graph import StateGraph
from langgraph.store.postgres import PostgresStore

static_dir = get_config("SERVER.backend_static_dir", "/static")


def make_serializable(obj: Any) -> Any:
    """将对象转换为JSON可序列化的格式"""
    if isinstance(obj, dict):
        return {k: make_serializable(v) for k, v in obj.items()}
    elif isinstance(obj, list):
        return [make_serializable(item) for item in obj]
    elif isinstance(obj, (str, int, float, bool, type(None))):
        return obj
    elif callable(obj):
        return f"<function: {getattr(obj, '__name__', 'unknown')}>"
    else:
        return str(obj)


class ConversationService(BaseService):
    """会话服务"""

    def __init__(self, session: Session):
        super().__init__(session)
        self.conversation_dao = ConversationDAO(session)
        self.message_dao = MessageDAO(session)
        self.user_dao = UserDAO(session)

    def create_conversation(
        self, conversation_data: ConversationCreate
    ) -> ConversationRead:
        """创建新会话"""
        try:
            conversation = self.conversation_dao.create_conversation(
                title=conversation_data.title, user_id=conversation_data.user_id
            )

            return ConversationRead(
                conversation_id=conversation.conversation_id,
                title=conversation.title,
                user_id=conversation.user_id,
                created_at=conversation.created_at,
                updated_at=conversation.updated_at,
                deleted_at=conversation.deleted_at,
                is_valid=conversation.is_valid,
                latest_message_id=conversation.latest_message_id,
                message_count=0,
            )
        except Exception as e:
            self.session.rollback()
            raise Exception(f"创建会话失败: {str(e)}")

    def get_user_conversations(
        self, user_id: str, page: int = 1, size: int = 10
    ) -> Tuple[List[ConversationRead], int]:
        """获取用户的会话列表"""
        try:
            conversations, total = self.conversation_dao.get_conversations_by_user(
                user_id=user_id, page=page, size=size
            )

            conversation_reads = []
            for conv in conversations:
                message_count = self.message_dao.count_messages_in_conversation(
                    conv.conversation_id
                )
                conversation_reads.append(
                    ConversationRead(
                        conversation_id=conv.conversation_id,
                        title=conv.title,
                        user_id=conv.user_id,
                        created_at=conv.created_at,
                        updated_at=conv.updated_at,
                        deleted_at=conv.deleted_at,
                        is_valid=conv.is_valid,
                        latest_message_id=conv.latest_message_id,
                        message_count=message_count,
                    )
                )

            return conversation_reads, total
        except Exception as e:
            raise Exception(f"获取会话列表失败: {str(e)}")

    def get_conversation(self, conversation_id: str) -> Optional[ConversationRead]:
        """获取单个会话信息"""
        try:
            conversation = self.conversation_dao.get_by_conversation_id(conversation_id)
            if not conversation:
                return None

            # 获取消息数量
            message_count = self.message_dao.count_messages_in_conversation(
                conversation_id
            )

            return ConversationRead(
                conversation_id=conversation.conversation_id,
                title=conversation.title,
                user_id=conversation.user_id,
                created_at=conversation.created_at,
                updated_at=conversation.updated_at,
                deleted_at=conversation.deleted_at,
                is_valid=conversation.is_valid,
                latest_message_id=conversation.latest_message_id,
                message_count=message_count,
            )
        except Exception as e:
            raise Exception(f"获取会话失败: {str(e)}")

    def get_conversation_detail(
        self, conversation_id: str, user_id: str
    ) -> Optional[ConversationWithMessages]:
        """获取会话详情（包含消息）"""
        try:
            conversation = self.conversation_dao.get_conversation_with_messages(
                conversation_id, user_id
            )
            if not conversation:
                return None

            messages = [
                MessageRead(
                    message_id=msg.message_id,
                    conversation_id=msg.conversation_id,
                    index=msg.index,
                    speaker_type=msg.speaker_type,
                    speaker=msg.speaker,
                    content=msg.content,
                    created_at=msg.created_at,
                    updated_at=msg.updated_at,
                    is_valid=msg.is_valid,
                    deleted_at=msg.deleted_at,
                )
                for msg in conversation.messages
            ]

            return ConversationWithMessages(
                conversation_id=conversation.conversation_id,
                title=conversation.title,
                user_id=conversation.user_id,
                created_at=conversation.created_at,
                updated_at=conversation.updated_at,
                deleted_at=conversation.deleted_at,
                is_valid=conversation.is_valid,
                latest_message_id=conversation.latest_message_id,
                message_count=len(messages),
                messages=messages,
            )
        except Exception as e:
            raise Exception(f"获取会话详情失败: {str(e)}")

    def update_conversation(
        self, conversation_id: str, user_id: str, update_data: ConversationUpdate
    ) -> Optional[ConversationRead]:
        """更新会话"""
        try:
            conversation = self.conversation_dao.update_conversation_by_conversation_id_and_user_id(
                conversation_id, user_id, title=update_data.title
            )
            if not conversation:
                return None

            message_count = self.message_dao.count_messages_in_conversation(
                conversation_id
            )

            return ConversationRead(
                conversation_id=conversation.conversation_id,
                title=conversation.title,
                user_id=conversation.user_id,
                created_at=conversation.created_at,
                updated_at=conversation.updated_at,
                deleted_at=conversation.deleted_at,
                is_valid=conversation.is_valid,
                latest_message_id=conversation.latest_message_id,
                message_count=message_count,
            )
        except Exception as e:
            self.session.rollback()
            raise Exception(f"更新会话失败: {str(e)}")

    def delete_conversation(self, conversation_id: str, user_id: str) -> bool:
        """删除会话（软删除）"""
        try:
            return self.conversation_dao.soft_delete_conversation_and_messages(
                conversation_id, user_id
            )
        except Exception as e:
            self.session.rollback()
            raise Exception(f"删除会话失败: {str(e)}")

    def add_message(
        self, conversation_id: str, message_data: MessageCreate, user_id: str
    ) -> MessageRead:
        """向会话添加消息"""
        try:
            # 检查会话是否存在且属于当前用户
            conversation = self.conversation_dao.get_by_conversation_id_and_user_id(
                conversation_id, user_id
            )
            if not conversation or not conversation.is_valid:
                raise Exception("会话不存在或已被删除，或您没有权限访问此会话")

            # 创建消息
            message = self.message_dao.create_message(
                conversation_id=conversation_id,
                content=message_data.content,
                speaker_type=message_data.speaker_type,
                speaker=message_data.speaker,
            )

            # 更新会话时间戳和最新消息ID
            self.conversation_dao.update_conversation_timestamp(
                conversation_id, message.message_id
            )

            return MessageRead(
                message_id=message.message_id,
                conversation_id=message.conversation_id,
                index=message.index,
                speaker_type=message.speaker_type,
                speaker=message.speaker,
                content=message.content,
                created_at=message.created_at,
                updated_at=message.updated_at,
                is_valid=message.is_valid,
                deleted_at=message.deleted_at,
            )
        except Exception as e:
            self.session.rollback()
            raise Exception(f"添加消息失败: {str(e)}")

    def generate_conversation_title(self, first_message: str) -> str:
        """Generate conversation title from first message"""
        # 简单的标题生成逻辑，可以后续优化为调用AI服务
        if len(first_message) > 30:
            return first_message[:30] + "..."
        return first_message

    async def _validate_user_exists(self, user_id: str) -> None:
        """验证用户是否存在"""
        try:
            user = self.user_dao.get_by_id(user_id)
            if user and user.is_valid:
                return

            # 都找不到，抛出异常
            raise Exception(f"用户不存在或未激活: {user_id}")

        except Exception as e:
            logger.error(f"用户验证失败: {e}")
            raise Exception(f"用户验证失败: {user_id}")

    async def chat_with_agent(
        self, chat_request: ChatRequest, user_id: str
    ) -> AsyncGenerator[str, None]:
        """Chat with agent"""
        try:
            # 验证用户是否存在
            await self._validate_user_exists(user_id)
            conversation_id = chat_request.conversation_id

            # If there is no conversation id, create a new conversation
            if not conversation_id or conversation_id == "":
                conversation_id = str(uuid4().hex)
                # TODO create conversation
                # title = self.generate_conversation_title(chat_request.message)
                # conversation_data = ConversationCreate(
                #     title=title,
                #     user_id=chat_user_id
                # )
                # conversation = self.create_conversation(conversation_data)
                # conversation_id = conversation.conversation_id
            else:
                # check if the conversation exists
                pass
                # conversation = self.conversation_dao.get_by_conversation_id(
                #     conversation_id
                # )
                # if not conversation or not conversation.is_valid:
                #     raise Exception("Conversation not found or deleted")

            # TODO save user message
            # user_message = self.add_message(
            #     conversation_id=conversation_id,
            #     message_data=MessageCreate(
            #         conversation_id=conversation_id,
            #         content=chat_request.message,
            #         speaker_type=SpeakerType.USER,
            #         speaker=chat_user_id
            #     )
            # )

            ai_response_content = []

            configs = create_configurations()
            if not chat_request.agent_name or chat_request.agent_name == "":
                # 默认为电商场景的agent
                chat_request.agent_name = "ecommerce_agent"

            logger.info(f"Creating {chat_request.agent_name} workflow...")

            db_uri = get_config("LANGGRAPH_DATABASE_URL")
            with PostgresStore.from_conn_string(db_uri) as store:
                prev_states = store.search(("history", conversation_id))
                prev_states.sort(key=lambda x: x.created_at)
                prev_states = [deserialize_state_from_store(x.value) for x in prev_states]

                from ferry.interface.sdk.agent import DataAgent
                from ferry import PROJECT_DIR

                # 拼接相对路径
                config_path = PROJECT_DIR / "ferry" / "examples" / f"{chat_request.agent_name}.yaml"
                agent = DataAgent.from_config(config_path)


                if not chat_request.message:
                    raise ValueError("Input could not be empty")
                user_input = chat_request.message

                start_data = {"type": "start", "message": "Workflow started", "conversation_id": conversation_id}
                yield f"data: {json.dumps(start_data, ensure_ascii=False)}\n\n"

                unique_dir = (
                    datetime.now().strftime("%Y%m%d_%H%M%S_") + conversation_id[:8]
                )
                file_save_path = os.path.join(static_dir, unique_dir)
                has_generated_md = False

                inputs = {
                    "user_query": user_input,
                    "file_save_path": file_save_path,
                    "conversation_id": conversation_id,
                    "developer_mode": True,
                    "require_human_feedback": False,
                    "remaining_num_reflections": 1,
                    "experiment_mode": True,
                }

                run_id = chat_request.request_id
                config = RunnableConfig(
                    configurable={"thread_id": str(uuid4())},
                    recursion_limit=get_config("AGENT_CONFIG.recursion_limit", 50),
                    run_id=run_id,
                )

                # 最终报告生成的url路径
                report_url = ""

                async for stream_event in agent.astream(
                    input=inputs,
                    config=config,
                    stream_mode=["custom"],
                    subgraphs=True,
                    store=store
                ):
                    if isinstance(stream_event, tuple):
                        # 处理流事件结构
                        if len(stream_event) == 3:
                            node_path, stream_mode, event = stream_event
                        else:
                            stream_mode, event = stream_event

                        if stream_mode == "custom":

                            type = event["type"] if "type" in event else ""
                            node_name = (
                                event["node_name"] if "node_name" in event else ""
                            )
                            content = event["content"] if "content" in event else ""
                            extra_msg = (
                                event["extra_msg"] if "extra_msg" in event else ""
                            )

                            if extra_msg == "md_content":
                                prefix_url = (
                                    get_config("SERVER.frontend_static_dir", "")
                                    + f"/{unique_dir}"
                                )
                                content = add_prefix_to_md_images(
                                    content, prefix_url
                                )
                                has_generated_md = True

                            event_data = {
                                "type": type,
                                "node_name": node_name,
                                "content": content,
                            }
                            yield f"data: {json.dumps(event_data, ensure_ascii=False)}\n\n"
                            ai_response_content.append(event_data)

                # 返回报告下载路径
                if has_generated_md:
                    zip_file_path = file_save_path + ".zip"
                    if not os.path.exists(zip_file_path):
                        with zipfile.ZipFile(
                            zip_file_path, "w", zipfile.ZIP_DEFLATED
                        ) as zipf:
                            for root, dirs, files in os.walk(file_save_path):
                                for file in files:
                                    if Path(file).suffix in [
                                        ".sql",
                                        ".py",
                                        ".json",
                                        ".jsonl",
                                    ]:
                                        continue
                                    file_path_in_zip = os.path.join(root, file)
                                    arcname = os.path.relpath(file_path_in_zip, file_save_path)
                                    zipf.write(file_path_in_zip, arcname)

                            if os.path.exists(f"{zip_file_path}.zip"):
                                logger.info(
                                    f"zip file generated successfully: {zip_file_path}.zip"
                                )
                            prefix_url = get_config(
                                "SERVER.frontend_static_dir", ""
                            )
                            report_url = f"[点击此处下载生成的报告]({prefix_url}/{unique_dir}.zip/)"
                            event_data = {
                                "type": "output_msg",
                                "content": report_url,
                            }
                            yield f"data: {json.dumps(event_data, ensure_ascii=False)}\n\n"
                            ai_response_content.append(event_data)

                            break_data = {"type": "break"}
                            yield f"data: {json.dumps(break_data, ensure_ascii=False)}\n\n"
                            ai_response_content.append(break_data)

                # 发送完成事件
                complete_data = {
                    "type": "complete",
                    "message": "Workflow completed",
                    "conversation_id": conversation_id,
                }
                yield f"data: {json.dumps(complete_data, ensure_ascii=False)}\n\n"

                # event_data = {
                #     "type": "output_msg",
                #     "content": "已完成全部用户需求，本次任务结束。",
                # }
                # yield f"data: {json.dumps(event_data, ensure_ascii=False)}\n\n"
                # ai_response_content.append(event_data)

                # TODO 保存agent回复到数据库
                # ai_message = self.add_message(
                #     conversation_id=conversation_id,
                #     message_data=MessageCreate(
                #         conversation_id=conversation_id,
                #         content=ai_response_content,
                #         speaker_type=SpeakerType.ASSISTANT,
                #         speaker="datapilot_agent"
                #     )
                # )

        except Exception as e:
            logger.error(f"task failed: {str(e)}\n {traceback.format_exc()}")
            error_data = {
                "type": "output_msg",
                "content": "任务执行失败，请重试或联系管理员。",
            }
            yield f"data: {json.dumps(error_data, ensure_ascii=False)}\n\n"
            # TODO 保存agent回复到数据库
            # ai_message = self.add_message(
            #     conversation_id=conversation_id,
            #     message_data=MessageCreate(
            #         conversation_id=conversation_id,
            #         content=ai_response_content,
            #         speaker_type=SpeakerType.ASSISTANT,
            #         speaker="datapilot_agent"
            #     )
            # )

    def get_conversation_messages(
        self, conversation_id: str, limit: Optional[int] = None, user_id: str = None
    ) -> List[MessageRead]:
        """获取会话消息列表"""
        try:
            # 验证用户是否有权限访问该会话
            if user_id:
                conversation = self.conversation_dao.get_by_conversation_id_and_user_id(
                    conversation_id, user_id
                )
                if not conversation or not conversation.is_valid:
                    raise Exception("会话不存在或已被删除，或您没有权限访问此会话")

            messages = self.message_dao.get_messages_by_conversation(
                conversation_id=conversation_id, limit=limit
            )

            return [
                MessageRead(
                    message_id=msg.message_id,
                    conversation_id=msg.conversation_id,
                    index=msg.index,
                    speaker_type=msg.speaker_type,
                    speaker=msg.speaker,
                    content=msg.content,
                    created_at=msg.created_at,
                    updated_at=msg.updated_at,
                    is_valid=msg.is_valid,
                    deleted_at=msg.deleted_at,
                )
                for msg in messages
            ]
        except Exception as e:
            raise Exception(f"获取消息列表失败: {str(e)}")

    async def chat_with_agent_yzw(
        self, chat_request: ChatRequest, user_id: str
    ) -> AsyncGenerator[str, None]:
        start_data = {"type": "start", "message": "Workflow started"}
        yield f"data: {json.dumps(start_data, ensure_ascii=False)}\n\n"

        memory = MemoryFactory.get_memory("ynl_agent")
        # 调用ask_graph方法
        result = memory.ask_graph(chat_request.message)
        logger.info(f"知识图谱对话成功:  prompt_length={len(result['Response'])}")
        data = {"type": "output_msg", "content": result["Response"]}
        yield f"data: {json.dumps(data, ensure_ascii=False)}\n\n"

            # 发送完成事件
        complete_data = {
            "type": "complete",
            "message": "Workflow completed",
            "conversation_id": "",
        }
        yield f"data: {json.dumps(complete_data, ensure_ascii=False)}\n\n"


def create_configurations(extra_config: Dict[str, Any] = {}) -> Dict[str, Any]:
    """创建配置"""
    config_keys = ["AGENT_CONFIG", "MODEL_LIST", "MCP", "A2A", "KNOWLEDGE_BASE"]
    configs = {key: get_config(key) for key in config_keys}

    # 合并额外配置
    configs.update(extra_config or {})

    return configs
