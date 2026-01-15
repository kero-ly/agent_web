from sqlmodel import SQLModel, Field, Relationship
from typing import Optional, List
from datetime import datetime
from enum import Enum
import uuid

class SpeakerType(str, Enum):
    """发送方类型枚举"""
    ASSISTANT = "assistant"
    USER = "user"
    SYSTEM = "system"

class Conversation(SQLModel, table=True):
    """会话模型"""
    conversation_id: str = Field(default_factory=lambda: uuid.uuid4().hex, primary_key=True, max_length=32, description="会话ID，32位UUID")
    user_id: str = Field(index=True, max_length=32, description="用户ID")
    title: str = Field(max_length=200, description="会话标题")
    created_at: datetime = Field(default_factory=datetime.now, description="创建时间")
    updated_at: Optional[datetime] = Field(default=None, description="更新时间")
    deleted_at: Optional[datetime] = Field(default=None, description="删除时间")
    is_valid: bool = Field(default=True, description="是否有效")
    latest_message_id: Optional[str] = Field(default=None, max_length=40, description="最新消息ID")
    
    # 关系字段
    messages: List["Message"] = Relationship(back_populates="conversation")

class Message(SQLModel, table=True):
    """消息模型"""
    message_id: str = Field(primary_key=True, max_length=40, description="消息ID，由conversation_id+index组成")
    conversation_id: str = Field(foreign_key="conversation.conversation_id", index=True, max_length=32, description="会话ID")
    index: int = Field(description="在会话中的索引，从0开始")
    speaker_type: SpeakerType = Field(description="发送方类型")
    speaker: str = Field(index=True, max_length=32, description="发送方ID")
    content: str = Field(description="消息内容")
    created_at: datetime = Field(default_factory=datetime.now, description="创建时间")
    updated_at: Optional[datetime] = Field(default=None, description="更新时间")
    is_valid: bool = Field(default=True, description="是否有效")
    deleted_at: Optional[datetime] = Field(default=None, description="删除时间")
    
    # 关系字段
    conversation: Optional[Conversation] = Relationship(back_populates="messages")

# 请求和响应模型
class ConversationCreate(SQLModel):
    """创建会话的请求模型"""
    title: str = Field(min_length=1, max_length=2000, description="会话标题")
    user_id: str = Field(max_length=32, description="用户ID")

class ConversationUpdate(SQLModel):
    """更新会话的请求模型"""
    title: Optional[str] = Field(None, min_length=1, max_length=2000, description="会话标题")

class ConversationRead(SQLModel):
    """返回会话信息的响应模型"""
    conversation_id: str
    title: str
    user_id: str
    created_at: datetime
    updated_at: Optional[datetime]
    deleted_at: Optional[datetime]
    is_valid: bool
    latest_message_id: Optional[str]
    message_count: Optional[int] = Field(default=0, description="消息数量")

class MessageCreate(SQLModel):
    """创建消息的请求模型"""
    conversation_id: str = Field(max_length=32, description="会话ID")
    content: str = Field(min_length=0, description="消息内容")  # 允许空内容
    speaker_type: SpeakerType = Field(default=SpeakerType.USER, description="发送方类型")
    speaker: str = Field(max_length=32, description="发送方ID")

class MessageUpdate(SQLModel):
    """更新消息的请求模型"""
    content: Optional[str] = Field(None, min_length=1, description="消息内容")
    speaker_type: Optional[SpeakerType] = Field(None, description="发送方类型")
    speaker: Optional[str] = Field(None, max_length=32, description="发送方ID")

class MessageRead(SQLModel):
    """返回消息信息的响应模型"""
    message_id: str
    conversation_id: str
    index: int
    speaker_type: SpeakerType
    speaker: str
    content: str
    created_at: datetime
    updated_at: Optional[datetime]
    is_valid: bool
    deleted_at: Optional[datetime]

class ConversationWithMessages(ConversationRead):
    """包含消息的会话响应模型"""
    messages: List[MessageRead] = Field(default=[], description="会话消息列表")

class ChatRequest(SQLModel):
    """聊天请求模型"""
    message: str = Field(min_length=1, description="用户消息")
    conversation_id: Optional[str] = Field(None, max_length=32, description="会话ID，如果为空则创建新会话")
    stream: bool = Field(default=True, description="是否流式返回")
    request_id: Optional[str] = Field(None, description="请求ID")
    scenario_id: str = Field(min_length=1, description="场景ID")
    agent_name: Optional[str] = Field(None, max_length=32, description="agent_name")

class ChatResponse(SQLModel):
    """聊天响应模型"""
    message_id: str = Field(description="消息ID")
    content: str = Field(description="AI回复内容")
    conversation_id: str = Field(description="会话ID")