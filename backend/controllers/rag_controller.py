from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form, Query
from fastapi.responses import FileResponse
from sqlmodel import Session
from typing import List, Optional
from loguru import logger
import os
import asyncio

from ..database import get_session
from ..services.rag_service import RagService
from ..models.rag import (
    RagCreate, RagUpdate, RagRead, RagFileRead, RagFileBatchDelete
)
from ..models.base import ResponseModel, PaginationModel
from ..models.user import User
from ..utils.auth import get_current_user

router = APIRouter(prefix="/api/rag", tags=["rag"])

def get_rag_service(session: Session = Depends(get_session)) -> RagService:
    """获取RAG服务实例"""
    return RagService(session)

@router.post("/create", response_model=ResponseModel)
async def create_rag(
    rag_data: RagCreate,
    service: RagService = Depends(get_rag_service),
    user: User = Depends(get_current_user)
):
    """创建RAG知识库"""
    try:
        rag = service.create_rag(rag_data, user.user_id)
        return ResponseModel(
            code=200,
            message="RAG知识库创建成功",
            data=rag.model_dump()
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )

@router.get("/list", response_model=ResponseModel)
async def get_user_rags(
    page: int = 1,
    size: int = 10,
    service: RagService = Depends(get_rag_service),
    user: User = Depends(get_current_user)
):
    """获取用户的RAG知识库列表"""
    try:
        rags, total = service.get_user_rags(
            user_id=user.user_id,
            page=page,
            size=size
        )
        logger.info(f"rags: {rags}")
        
        pagination = PaginationModel(
            current_page=page,
            page_size=size,
            total=total,
            data=[rag.model_dump() for rag in rags]
        )

        return ResponseModel(
            code=200,
            message="获取RAG列表成功",
            data=pagination.model_dump()
        )
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="无效的用户ID格式"
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )

@router.get("/supported-types", response_model=ResponseModel)
async def get_supported_file_types(
    service: RagService = Depends(get_rag_service)
):
    """获取支持的文件类型"""
    try:
        file_types = service.get_supported_file_types()
        return ResponseModel(
            code=200,
            message="获取支持的文件类型成功",
            data={"supported_types": file_types}
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )

@router.get("/{rag_id}", response_model=ResponseModel)
async def get_rag(
    rag_id: str,
    service: RagService = Depends(get_rag_service),
    user: User = Depends(get_current_user)
):
    """获取RAG知识库详情"""
    try:
        rag = service.get_rag(rag_id, user.user_id)
        if not rag:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="RAG知识库不存在或您没有权限访问"
            )
        
        return ResponseModel(
            code=200,
            message="获取RAG详情成功",
            data=rag.model_dump()
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )

@router.put("/{rag_id}", response_model=ResponseModel)
async def update_rag(
    rag_id: str,
    rag_data: RagUpdate,
    service: RagService = Depends(get_rag_service),
    user: User = Depends(get_current_user)
):
    """更新RAG知识库"""
    try:
        rag = service.update_rag(rag_id, rag_data, user.user_id)
        if not rag:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="RAG知识库不存在或您没有权限访问"
            )
        
        return ResponseModel(
            code=200,
            message="RAG知识库更新成功",
            data=rag.model_dump()
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )

@router.delete("/{rag_id}", response_model=ResponseModel)
async def delete_rag(
    rag_id: str,
    service: RagService = Depends(get_rag_service),
    user: User = Depends(get_current_user)
):
    """删除RAG知识库"""
    try:
        success = service.delete_rag(rag_id, user.user_id)
        if not success:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="RAG知识库不存在或您没有权限访问"
            )
        
        return ResponseModel(
            code=200,
            message="RAG知识库删除成功",
            data={"rag_id": rag_id}
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )



@router.post("/{rag_id}/upload", response_model=ResponseModel)
async def upload_file(
    rag_id: str,
    file: UploadFile = File(...),
    memory_type: str = Form(..., description="内类型：kb或metadata"),
    prompt_template: Optional[str] = Form(None),
    prompt_file: Optional[UploadFile] = File(None),
    service: RagService = Depends(get_rag_service),
    user: User = Depends(get_current_user)
):
    """上传文件到RAG知识库"""
    try:
        # 验证memory_type参数
        if memory_type not in ["kb", "metadata"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="memory_type参数无效。支持的值: kb, metadata"
            )
        
        # 验证文件类型与memory_type的匹配
        file_extension = file.filename.lower().split('.')[-1] if '.' in file.filename else ''
        if memory_type == "kb":
            allowed_extensions = ["md", "json", "pdf"]
            if file_extension not in allowed_extensions:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"memory_type为kb时，文件后缀必须是: {', '.join(allowed_extensions)}。当前文件后缀: {file_extension}"
                )
        elif memory_type == "metadata":
            allowed_extensions = ["csv"]
            if file_extension not in allowed_extensions:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"memory_type为metadata时，文件后缀必须是: {', '.join(allowed_extensions)}。当前文件后缀: {file_extension}"
                )
        
        # 验证文件类型
        if not service.validate_file_type(file.filename):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"不支持的文件类型。支持的类型: {', '.join(service.get_supported_file_types())}"
            )
        
        # 检查文件扩展名是否为PDF
        is_pdf = file.filename.lower().endswith('.pdf')
        
        # 如果是PDF文件，验证prompt参数
        if is_pdf:
            if not prompt_template and not prompt_file:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="PDF文件上传时必须提供prompt_template或prompt_file之一"
                )
            if prompt_template and prompt_file:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="PDF文件上传时prompt_template和prompt_file只能选择其中一个"
                )
        
        # 读取文件内容
        file_content = await file.read()
        
        # 验证文件大小
        if not service.validate_file_size(len(file_content)):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"文件大小超出限制。最大允许: {service.get_max_file_size_mb()}MB，实际大小: {len(file_content) / (1024 * 1024):.2f}MB"
            )
        
        # 处理prompt_file（如果有的话）
        prompt_file_content = None
        if prompt_file:
            prompt_file_content = await prompt_file.read()
        
        # 上传文件
        rag_file = service.upload_file(
            rag_id=rag_id,
            user_id=user.user_id,
            file_content=file_content,
            file_name=file.filename,
            file_type=file.content_type or "application/octet-stream",
            memory_type=memory_type,
            prompt_template=prompt_template,
            prompt_file_content=prompt_file_content,
            prompt_file_name=prompt_file.filename if prompt_file else None
        )
        
        return ResponseModel(
            code=200,
            message="文件上传成功",
            data=rag_file.model_dump()
        )
    except HTTPException:
        raise
    except ValueError as e:
        # 业务逻辑错误，如文件重复、文件类型不支持等
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT if "已存在" in str(e) else status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )
@router.get("/{rag_id}/files", response_model=ResponseModel)
async def get_rag_files(
    rag_id: str,
    page: int = 1,
    size: int = 10,
    memory_type: Optional[str] = Query(None, description="记忆库类型过滤：kb或metadata"),
    service: RagService = Depends(get_rag_service),
    user: User = Depends(get_current_user)
):
    """获取RAG文件列表"""
    try:
        files, total = service.get_rag_files(
            rag_id=rag_id,
            user_id=user.user_id,
            page=page,
            size=size,
            memory_type=memory_type
        )
        
        pagination = PaginationModel(
            current_page=page,
            page_size=size,
            total=total,
            data=[file.model_dump() for file in files]
        )
        
        return ResponseModel(
            code=200,
            message="获取文件列表成功",
            data=pagination.model_dump()
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )

@router.delete("/files/batch", response_model=ResponseModel)
async def delete_rag_files_batch(
    delete_data: RagFileBatchDelete,
    service: RagService = Depends(get_rag_service),
    user: User = Depends(get_current_user)
):
    """批量删除RAG文件"""
    try:
        if not delete_data.rag_file_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="文件ID列表不能为空"
            )
        
        results = service.delete_files_batch(delete_data.rag_file_ids, user.user_id)
        
        # 统计删除结果
        success_count = sum(1 for success in results.values() if success)
        failed_count = len(results) - success_count
        
        return ResponseModel(
            code=200,
            message=f"批量删除完成。成功: {success_count}, 失败: {failed_count}",
            data={
                "total_count": len(results),
                "success_count": success_count,
                "failed_count": failed_count,
                "results": results
            }
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )

@router.delete("/files/{file_id}", response_model=ResponseModel)
async def delete_rag_file(
    file_id: str,
    service: RagService = Depends(get_rag_service),
    user: User = Depends(get_current_user)
):
    """删除RAG文件"""
    try:
        success = service.delete_file(file_id, user.user_id)
        if not success:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="文件不存在或您没有权限访问"
            )
        
        return ResponseModel(
            code=200,
            message="文件删除成功",
            data={"file_id": file_id}
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


@router.get("/files/{rag_file_id}/task-status", response_model=ResponseModel)
async def get_file_task_status(
    rag_file_id: str,
    service: RagService = Depends(get_rag_service),
    user: User = Depends(get_current_user)
):
    """获取文件处理任务状态"""
    try:
        task_status = service.get_task_status(rag_file_id, user.user_id)
        return ResponseModel(
            code=200,
            message="获取任务状态成功",
            data={
                "rag_file_id": rag_file_id,
                "task_status": task_status,
                "processing_timeout_minutes": service.get_processing_timeout_minutes()
            }
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


@router.post("/files/{rag_file_id}/cancel", response_model=ResponseModel)
async def cancel_file_processing(
    rag_file_id: str,
    service: RagService = Depends(get_rag_service),
    user: User = Depends(get_current_user)
):
    """取消文件处理任务"""
    try:
        success = service.cancel_file_processing(rag_file_id, user.user_id)
        if success:
            return ResponseModel(
                code=200,
                message="文件处理任务已取消",
                data={"rag_file_id": rag_file_id, "cancelled": True}
            )
        else:
            return ResponseModel(
                code=400,
                message="无法取消任务（任务可能已完成或不存在）",
                data={"rag_file_id": rag_file_id, "cancelled": False}
            )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )

@router.get("/visualization/{rag_id}")
async def get_rag_visualization(
    rag_id: str,
    visualized_type: str = Query(..., description="可视化类型，支持 'enhanced_metadata' 或 'knowledge_graph'"),
    service: RagService = Depends(get_rag_service),
    user: User = Depends(get_current_user)
):
    """获取RAG知识库可视化页面
    
    Args:
        rag_id: RAG知识库ID (路径参数)
        visualized_type: 可视化类型 (查询参数)，支持 "enhanced_metadata" 或 "knowledge_graph"
    """
    try:
        logger.info(f"获取RAG可视化页面: rag_id={rag_id}, visualized_type={visualized_type}, user_id={user.user_id}")
        # 调用服务层方法获取HTML文件路径
        html_file_path = service.get_rag_visualization(rag_id, visualized_type, user.user_id)
        
        logger.info(f"HTML文件路径: {html_file_path}")
        
        # 返回HTML文件给前端
        response = FileResponse(
            path=html_file_path,
            media_type="text/html",
            filename=f"rag_visualization_{visualized_type}.html"
        )
        
        # 设置响应头，确保浏览器能正确显示HTML
        response.headers["Content-Disposition"] = f"inline; filename=rag_visualization_{visualized_type}.html"
        
        # 在响应发送后删除HTML文件
        async def delete_file_after_response():
            await asyncio.sleep(5)  # 等待5秒确保响应已发送
            try:
                if os.path.exists(html_file_path):
                    os.remove(html_file_path)
                    logger.info(f"已删除临时HTML文件: {html_file_path}")
            except Exception as e:
                logger.error(f"删除临时HTML文件失败: {e}")
        
        # 启动后台任务删除文件
        asyncio.create_task(delete_file_after_response())
        
        return response
        
    except ValueError as e:
        # 参数验证错误
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    except FileNotFoundError as e:
        # RAG不存在
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        # 其他错误
        logger.error(f"获取RAG可视化页面失败: rag_id={rag_id}, type={visualized_type}, error={e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="HTML文件生成失败"
        )

@router.get("/{rag_id}/chat", response_model=ResponseModel)
async def chat_with_graph(
    rag_id: str,
    prompt: str = Query(..., description="用户输入的问题或提示"),
    service: RagService = Depends(get_rag_service),
    user: User = Depends(get_current_user)
):
    """与知识图谱对话"""
    try:
        result = service.chat_with_graph(rag_id, prompt, user.user_id)
        return ResponseModel(
            code=200,
            message="对话成功",
            data={"response": result}
        )
    except ValueError as e:
        # RAG不存在或无权限
        logger.error(f"与知识图谱对话失败: rag_id={rag_id}, error={e}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        # 其他错误
        logger.error(f"与知识图谱对话失败: rag_id={rag_id}, error={e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="对话处理失败"
        )