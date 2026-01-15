import uuid
from fastapi import APIRouter, Depends, HTTPException, status, Request
from fastapi.responses import StreamingResponse
from sqlmodel import Session
from typing import List, Optional

from ..database import get_session
from ..services.conversation_service import ConversationService
from ..models.conversation import (
    ConversationCreate, ConversationUpdate, ConversationRead, 
    ConversationWithMessages, ChatRequest, MessageCreate, MessageRead
)
from ..models.base import ResponseModel, PaginationModel
from ..models.user import User
from ..utils.auth import get_current_user
from ..utils.jwt_utils import get_token_subject

router = APIRouter(prefix="/api", tags=["conversations"])

def get_conversation_service(session: Session = Depends(get_session)) -> ConversationService:
    """获取会话服务实例"""
    return ConversationService(session)

@router.get("/conversations/list", response_model=ResponseModel)
async def get_conversations_list(
    page: int = 1,
    size: int = 10,
    service: ConversationService = Depends(get_conversation_service),
    user: User = Depends(get_current_user)
):
    """获取用户的会话列表"""
    try:
        conversations, total = service.get_user_conversations(
            user_id=user.user_id,
            page=page,
            size=size
        )
        
        pages = (total + size - 1) // size
        pagination = PaginationModel(
            page=page,
            size=size,
            total=total,
            pages=pages
        )
        
        return ResponseModel(
            code=200,
            message="获取会话列表成功",
            data={
                "conversations": [conv.model_dump() for conv in conversations],
                "pagination": pagination.model_dump()
            }
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Internal error: {str(e)}"
        )

@router.get("/conversation/{conversation_id}", response_model=ResponseModel)
async def get_conversation_detail(
    conversation_id: str,
    service: ConversationService = Depends(get_conversation_service),
    user: User = Depends(get_current_user)
):
    """获取会话详情（包含消息）"""
    try:
        conversation = service.get_conversation_detail(conversation_id, user.user_id)
        if not conversation:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="会话不存在"
            )
        
        return ResponseModel(
            code=200,
            message="获取会话详情成功",
            data=conversation.model_dump()
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )

@router.put("/conversation/{conversation_id}", response_model=ResponseModel)
async def update_conversation(
    conversation_id: str,
    update_data: ConversationUpdate,
    service: ConversationService = Depends(get_conversation_service),
    user: User = Depends(get_current_user)
):
    """更新会话"""
    try:
        conversation = service.update_conversation(conversation_id, user.user_id, update_data)
        if not conversation:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="会话不存在"
            )
        
        return ResponseModel(
            code=200,
            message="会话更新成功",
            data=conversation.model_dump()
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )

@router.delete("/conversation/{conversation_id}", response_model=ResponseModel)
async def delete_conversation(
    conversation_id: str,
    service: ConversationService = Depends(get_conversation_service),
    user: User = Depends(get_current_user)
):
    """删除会话"""
    try:
        success = service.delete_conversation(conversation_id, user.user_id)
        if not success:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="会话不存在"
            )
        
        return ResponseModel(
            code=200,
            message="会话删除成功"
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )

@router.post("/chat")
async def chat_with_agent(
    request: Request,
    chat_request: ChatRequest,
    service: ConversationService = Depends(get_conversation_service),
    user: User = Depends(get_current_user)
):
    """与AI聊天（流式返回）- 支持自动创建会话"""
    request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
    chat_request.request_id = request_id
    try:
        if chat_request.scenario_id == "ecommerce":
            if chat_request.stream:
                # 返回流式响应
                return StreamingResponse(
                    service.chat_with_agent(chat_request, user.user_id),
                    media_type="text/event-stream",
                    headers={
                        "Cache-Control": "no-cache",
                        "Connection": "keep-alive",
                        "Access-Control-Allow-Origin": "*",
                        "Access-Control-Allow-Headers": "*",
                        "Access-Control-Allow-Methods": "*"
                    }
                )
            else:
                # 非流式响应
                response_generator = service.chat_with_agent(chat_request, user.user_id)
                response_data = ""
                async for chunk in response_generator:
                    response_data += chunk
                
                return ResponseModel(
                    code=200,
                    message="聊天响应成功",
                    data={"response": response_data}
                )
        elif chat_request.scenario_id == "yzw":
                return StreamingResponse(
                    service.chat_with_agent_yzw(chat_request, user.user_id),
                    media_type="text/event-stream",
                    headers={
                        "Cache-Control": "no-cache",
                        "Connection": "keep-alive",
                        "Access-Control-Allow-Origin": "*",
                        "Access-Control-Allow-Headers": "*",
                        "Access-Control-Allow-Methods": "*"
                    }
                )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )


@router.get("/conversation/{conversation_id}/messages", response_model=ResponseModel)
async def get_conversation_messages(
    conversation_id: str,
    limit: Optional[int] = None,
    service: ConversationService = Depends(get_conversation_service),
    user: User = Depends(get_current_user)
):
    """获取会话消息列表"""
    try:
        messages = service.get_conversation_messages(conversation_id, limit, user.user_id)
        return ResponseModel(
            code=200,
            message="获取消息列表成功",
            data={"messages": [msg.model_dump() for msg in messages]}
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )