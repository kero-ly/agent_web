from sqlmodel import SQLModel, Field
from typing import Optional
from datetime import datetime
from uuid import uuid4, UUID
from enum import Enum

from .base import BaseModel


class RagFileStatus(str, Enum):
    """RAG文件处理状态枚举"""
    PROCESSING = "processing"  # 处理中
    PROCESSED = "processed"    # 处理完成
    FAILED = "failed"          # 处理失败
    CANCELLED = "cancelled"    # 已取消


class RagBase(SQLModel):
    """RAG知识库基础模型"""
    rag_name: str = Field(default="MyRag", description="RAG名称")
    user_id: str = Field(index=True, description="所属用户ID")


class Rag(RagBase, table=True):
    """RAG知识库表模型"""
    __tablename__ = "rag"
    
    rag_id: str = Field(primary_key=True, default_factory=lambda: str(uuid4()), description="RAG唯一标识")
    created_at: datetime = Field(default_factory=datetime.now, description="创建时间")
    updated_at: Optional[datetime] = Field(default=None, description="更新时间") 
    deleted_at: Optional[datetime] = Field(default=None, description="删除时间")
    is_valid: bool = Field(default=True, description="是否有效")


class RagCreate(SQLModel):
    """创建RAG请求模型"""
    rag_name: str = Field(default="MyRag", description="RAG名称")


class RagUpdate(SQLModel):
    """更新RAG请求模型"""
    rag_name: Optional[str] = None


class RagRead(RagBase):
    """RAG响应模型"""
    rag_id: str
    created_at: datetime
    updated_at: Optional[datetime] = None
    is_valid: bool


class RagFileBase(SQLModel):
    """RAG文件基础模型"""
    rag_id: str = Field(index=True, description="所属RAG ID")
    user_id: str = Field(index=True, description="所属用户ID")
    file_type: str = Field(description="文件类型")
    file_name: str = Field(description="文件名称")
    file_extension: str = Field(description="文件后缀")
    file_path: str = Field(description="文件路径")
    file_hash: str = Field(description="文件SHA256哈希值")
    file_size: int = Field(description="文件大小（字节）")
    memory_type: str = Field(index=True, description="记忆库类型：kb或metadata")


class RagFile(RagFileBase, table=True):
    """RAG文件表模型"""
    __tablename__ = "rag_files"
    
    rag_file_id: str = Field(primary_key=True, default_factory=lambda: str(uuid4()), description="文件唯一标识")
    created_at: datetime = Field(default_factory=datetime.now, description="创建时间")
    deleted_at: Optional[datetime] = Field(default=None, description="删除时间")
    is_valid: bool = Field(default=True, description="是否有效")
    status: str = Field(description="处理状态", default=RagFileStatus.PROCESSING.value)
    process_fail_reason: Optional[str] = Field(default=None, description="处理失败原因")


class RagFileCreate(RagFileBase):
    """创建RAG文件请求模型"""
    status: str = Field(default=RagFileStatus.PROCESSING.value, description="初始状态为processing")


class RagFileRead(RagFileBase):
    """RAG文件响应模型"""
    rag_file_id: str
    created_at: datetime
    is_valid: bool
    status: str
    file_hash: str
    file_size: int
    memory_type: str
    process_fail_reason: Optional[str] = None


class RagFileUpdate(SQLModel):
    """更新RAG文件请求模型"""
    status: Optional[str] = None
    is_valid: Optional[bool] = None
    process_fail_reason: Optional[str] = None


class RagFileBatchDelete(SQLModel):
    """批量删除RAG文件请求模型"""
    rag_file_ids: list[str] = Field(description="要删除的文件ID列表")