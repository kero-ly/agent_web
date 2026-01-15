from sqlmodel import SQLModel, Field
from typing import Optional
from datetime import datetime

class BaseModel(SQLModel):
    """基础模型，包含通用字段"""
    created_at: datetime = Field(default_factory=datetime.now)
    updated_at: Optional[datetime] = Field(default=None)

class ResponseModel(SQLModel):
    """通用响应模型"""
    code: int = Field(default=200)
    message: str = Field(default="success")
    data: Optional[dict] = None

class PaginationModel(SQLModel):
    """分页模型"""
    current_page: int = Field(default=1, ge=1)
    page_size: int = Field(default=10, ge=1, le=100)
    total: int = Field(default=0)
    pages: int = Field(default=0)
    data: Optional[list] = None