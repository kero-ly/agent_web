import os
import shutil
import asyncio
import hashlib
import traceback
import aiohttp
import io
from typing import List, Optional, Tuple, Dict, Any
from uuid import UUID
from sqlmodel import Session
from datetime import datetime
from pathlib import Path
from loguru import logger

from .base_service import BaseService
from ..dao.rag_dao import RagDAO, RagFileDAO
from ..models.rag import (
    Rag, RagFile, RagCreate, RagUpdate, RagRead, 
    RagFileCreate, RagFileRead, RagFileUpdate, RagFileStatus
)
from ferry.config import get_config
from ferry.knowledge_base.memory import Memory, MemoryFactory


class RagService(BaseService):
    """RAG知识库服务"""
    
    def __init__(self, session: Session):
        super().__init__(session)
        self.rag_dao = RagDAO(session)
        self.rag_file_dao = RagFileDAO(session)
        
        # 从配置文件读取文件存储路径
        upload_dir_str = get_config("STORAGE.rag_upload_dir", "uploads/rag_files")
        self.upload_dir = Path(upload_dir_str)
        self.upload_dir.mkdir(parents=True, exist_ok=True)
        
        # 其他配置项
        self.max_file_size = get_config("STORAGE.max_file_size", 50) * 1024 * 1024  # 转换为字节
        self.allowed_kb_extensions = get_config("STORAGE.allowed_kb_extensions", [".md", ".pdf", ".json"])
        self.allowed_metadata_extensions = get_config("STORAGE.allowed_metadata_extensions", [".csv"])
        self.allowed_extensions = self.allowed_kb_extensions + self.allowed_metadata_extensions

        self.processing_timeout = get_config("STORAGE.file_processing_timeout", 15) * 60  # 转换为秒
        
        # 数据预处理服务配置
        self.preprocess_endpoint = get_config("STORAGE.preprocess_service.endpoint", "http://localhost:8192")
        self.preprocess_max_wait_time = get_config("STORAGE.preprocess_service.max_wait_time", 3600)
        self.preprocess_poll_interval = get_config("STORAGE.preprocess_service.poll_interval", 60)
        

    
    def create_rag(self, rag_data: RagCreate, user_id: str) -> RagRead:
        """创建RAG知识库"""
        try:
            rag = self.rag_dao.create_rag(
                rag_name=rag_data.rag_name,
                user_id=user_id
            )
            
            return RagRead(
                rag_id=rag.rag_id,
                rag_name=rag.rag_name,
                user_id=rag.user_id,
                created_at=rag.created_at,
                updated_at=rag.updated_at,
                is_valid=rag.is_valid
            )
        except Exception as e:
            logger.error(f"创建RAG知识库失败: {e}")
            raise
    
    def get_rag(self, rag_id: str, user_id: str) -> Optional[RagRead]:
        """获取RAG知识库详情"""
        try:
            rag = self.rag_dao.get_rag_by_id_and_user_id(rag_id, user_id)
            if not rag:
                return None
            
            return RagRead(
                rag_id=rag.rag_id,
                rag_name=rag.rag_name,
                user_id=rag.user_id,
                created_at=rag.created_at,
                updated_at=rag.updated_at,
                is_valid=rag.is_valid
            )
        except Exception as e:
            logger.error(f"获取RAG知识库失败: {e}")
            raise
    
    def get_user_rags(self, user_id: UUID, page: int = 1, size: int = 10) -> Tuple[List[RagRead], int]:
        """获取用户的RAG知识库列表"""
        try:
            rags, total = self.rag_dao.get_user_rags(user_id, page, size)
            
            rag_reads = [
                RagRead(
                    rag_id=rag.rag_id,
                    rag_name=rag.rag_name,
                    user_id=rag.user_id,
                    created_at=rag.created_at,
                    updated_at=rag.updated_at,
                    is_valid=rag.is_valid
                )
                for rag in rags
            ]
            
            return rag_reads, total
        except Exception as e:
            logger.error(f"获取用户RAG列表失败: {e}")
            raise
    
    def update_rag(self, rag_id: str, rag_data: RagUpdate, user_id: str) -> Optional[RagRead]:
        """更新RAG知识库"""
        try:
            updated_data = rag_data.model_dump(exclude_unset=True)
            rag = self.rag_dao.update_rag_by_id_and_user_id(rag_id, user_id, **updated_data)
            
            if not rag:
                return None
            
            return RagRead(
                rag_id=rag.rag_id,
                rag_name=rag.rag_name,
                user_id=rag.user_id,
                created_at=rag.created_at,
                updated_at=rag.updated_at,
                is_valid=rag.is_valid
            )
        except Exception as e:
            logger.error(f"更新RAG知识库失败: {e}")
            raise
    
    def delete_rag(self, rag_id: str, user_id: str) -> bool:
        """删除RAG知识库"""
        try:
            # 首先验证用户权限
            rag = self.rag_dao.get_rag_by_id_and_user_id(rag_id, user_id)
            if not rag:
                return False
            
            # 获取RAG知识库的所有文件
            files, _ = self.rag_file_dao.get_rag_files(rag_id, page=1, size=1000)  # 获取所有文件
            
            # 从Memory中删除所有相关知识
            for rag_file in files:
                try:
                    user_memory = MemoryFactory.get_memory(rag_id=rag_file.rag_id)
                    file_extension = Path(rag_file.file_path).suffix.lower()
                    
                    if file_extension == '.md':
                        # 删除Markdown知识
                        success = user_memory.remove_knowledge(json_path=rag_file.file_path)
                    elif file_extension == '.csv':
                        # 删除表格知识
                        success = user_memory.remove_table(table_path=rag_file.file_path)
                    else:
                        logger.info(f"文件类型 {file_extension} 暂不支持从Memory中删除，跳过: {rag_file.file_name}")

                    if success:
                        logger.info(f"已从Memory中删除知识: {rag_file.file_name}")
                    else:
                        logger.warning(f"从Memory中删除知识失败: {rag_file.file_name}")
                except Exception as memory_error:
                    logger.error(f"从Memory中删除知识失败: {rag_file.file_name}, 错误: {memory_error}")
            
            # 删除相关文件
            self._cleanup_rag_files(rag_id)
            
            # 软删除数据库记录
            return self.rag_dao.delete_rag_by_id_and_user_id(rag_id, user_id)
        except Exception as e:
            logger.error(f"删除RAG知识库失败: {e}")
            raise

    
    def upload_file(self, rag_id: str, user_id: str, file_content: bytes, 
                   file_name: str, file_type: str, memory_type: str, prompt_template: Optional[str] = None,
                   prompt_file_content: Optional[bytes] = None, prompt_file_name: Optional[str] = None) -> RagFileRead:
        """上传文件到RAG知识库并注册到KnowledgeBase"""
        try:
            # 解析文件信息
            file_path = Path(file_name)
            file_extension = file_path.suffix.lower()
            file_size = len(file_content)
            
            # 校验文件类型
            if not self.validate_file_type(file_name):
                raise ValueError(f"不支持的文件类型 {file_extension}。支持的类型: {', '.join(self.allowed_extensions)}")
            
            # 校验文件大小
            if not self.validate_file_size(file_size):
                raise ValueError(f"文件大小超出限制。最大允许: {self.get_max_file_size_mb()}MB，实际大小: {file_size / (1024 * 1024):.2f}MB")
            
            # 计算文件哈希
            file_hash = self.calculate_file_hash(file_content)
            
            # 检查文件重复
            is_duplicate, duplicate_type, existing_file = self.check_duplicate_file(rag_id, file_name, file_hash)
            if is_duplicate:
                if duplicate_type == "filename":
                    raise ValueError(f"文件 '{file_name}' 已存在于该RAG知识库中")
                else:  # duplicate_type == "content"
                    raise ValueError(f"文件内容已存在于该RAG知识库中（文件名: {existing_file.file_name}）")
            
            # 生成唯一文件名
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            unique_filename = f"{timestamp}_{file_name}"
            
            # 创建存储路径
            rag_dir = self.upload_dir / rag_id
            rag_dir.mkdir(parents=True, exist_ok=True)
            
            # 保存文件
            file_save_path = rag_dir / unique_filename
            with open(file_save_path, "wb") as f:
                f.write(file_content)
            
            # 创建数据库记录
            rag_file = self.rag_file_dao.create_rag_file(
                rag_id=rag_id,
                user_id=user_id,
                file_type=file_type,
                file_name=file_name,
                file_extension=file_extension,
                file_path=str(file_save_path),
                file_hash=file_hash,
                file_size=file_size,
                memory_type=memory_type,
                status="processing"
            )
            
            # 使用任务管理器创建带超时的异步处理任务
            task_manager.create_task(
                rag_file.rag_file_id,
                self._process_file_with_timeout(
                    rag_file.rag_file_id, file_content, file_name, 
                    prompt_template, prompt_file_content, prompt_file_name
                )
            )
            
            return RagFileRead(
                rag_file_id=rag_file.rag_file_id,
                rag_id=rag_file.rag_id,
                user_id=rag_file.user_id,
                file_type=rag_file.file_type,
                file_name=rag_file.file_name,
                file_extension=rag_file.file_extension,
                file_path=rag_file.file_path,
                file_hash=rag_file.file_hash,
                file_size=rag_file.file_size,
                memory_type=rag_file.memory_type,
                created_at=rag_file.created_at,
                is_valid=rag_file.is_valid,
                status=rag_file.status
            )
        except Exception as e:
            logger.error(f"文件上传失败: {e}")
            raise
    
    def get_rag_files(self, rag_id: str, user_id: str, page: int = 1, size: int = 10, memory_type: Optional[str] = None) -> Tuple[List[RagFileRead], int]:
        """获取RAG文件列表"""
        try:
            # 首先验证用户权限
            rag = self.rag_dao.get_rag_by_id_and_user_id(rag_id, user_id)
            if not rag:
                return [], 0
            
            files, total = self.rag_file_dao.get_rag_files(rag_id, page, size, memory_type)
            
            file_reads = [
                RagFileRead(
                    rag_file_id=file.rag_file_id,
                    rag_id=file.rag_id,
                    user_id=file.user_id,
                    file_type=file.file_type,
                    file_name=file.file_name,
                    file_extension=file.file_extension,
                    file_path=file.file_path,
                    file_hash=file.file_hash,
                    file_size=file.file_size,
                    memory_type=file.memory_type,
                    created_at=file.created_at,
                    is_valid=file.is_valid,
                    status=file.status
                )
                for file in files
            ]
            
            return file_reads, total
        except Exception as e:
            logger.error(f"获取RAG文件列表失败: {e}")
            raise
    
    def delete_file(self, rag_file_id: str, user_id: str) -> bool:
        """删除RAG文件"""
        try:
            # 获取文件信息并验证用户权限
            rag_file = self.rag_file_dao.get_rag_file_by_id_and_user_id(rag_file_id, user_id)
            if not rag_file:
                return False
            
            # 从Memory中删除相关知识
            success = False
            try:
                user_memory = MemoryFactory.get_memory(rag_id=rag_file.rag_id)
                file_extension = Path(rag_file.file_path).suffix.lower()
                
                if file_extension == '.md':
                    # 删除Markdown知识
                    success = user_memory.remove_knowledge(json_path=rag_file.file_path)
                elif file_extension == '.csv':
                    # 删除表格知识
                    success = user_memory.remove_table(table_path=rag_file.file_path)
                else:
                    logger.info(f"文件类型 {file_extension} 暂不支持从Memory中删除，跳过: {rag_file.file_name}")

                if success:
                    logger.info(f"已从Memory中删除知识: {rag_file.file_name}")
                else:
                    logger.warning(f"从Memory中删除知识失败: {rag_file.file_name}")
            except Exception as memory_error:
                logger.error(f"从Memory中删除知识失败: {rag_file.file_name}, 错误: {memory_error}")
            
            # 删除物理文件
            if os.path.exists(rag_file.file_path):
                os.remove(rag_file.file_path)
            # 如果是PDF文件，还要删除对应的JSON文件（预处理生成的）
            if rag_file.file_path.lower().endswith('.pdf'):
                json_file_path = rag_file.file_path.rsplit('.', 1)[0] + '.json'
                if os.path.exists(json_file_path):
                    try:
                        os.remove(json_file_path)
                        logger.info(f"已删除PDF对应的JSON文件: {json_file_path}")
                    except Exception as json_error:
                        logger.error(f"删除PDF对应的JSON文件失败: {json_file_path}, 错误: {json_error}")
            
            # 软删除数据库记录
            return self.rag_file_dao.delete_rag_file(rag_file_id)
        except Exception as e:
            logger.error(f"删除RAG文件失败: {e}")
            raise
    
    def delete_files_batch(self, rag_file_ids: List[str], user_id: str) -> Dict[str, bool]:
        """批量删除RAG文件"""
        results = {}
        
        for rag_file_id in rag_file_ids:
            try:
                success = self.delete_file(rag_file_id, user_id)
                results[rag_file_id] = success
                if success:
                    logger.info(f"批量删除文件成功: {rag_file_id}")
                else:
                    logger.warning(f"批量删除文件失败: {rag_file_id}")
            except Exception as e:
                logger.error(f"批量删除文件异常: {rag_file_id}, 错误: {e}")
                results[rag_file_id] = False
        
        return results
    
    async def _process_file_async(self, rag_file_id: str, 
                                 file_content: Optional[bytes] = None, 
                                 file_name: Optional[str] = None,
                                 prompt_template: Optional[str] = None,
                                 prompt_file_content: Optional[bytes] = None,
                                 prompt_file_name: Optional[str] = None):
        """异步处理文件"""
        try:
            logger.info(f"开始处理文件: {rag_file_id}")
            
            # 注册知识到Memory
            rag_file = self.rag_file_dao.get_rag_file_by_id(rag_file_id)
            if rag_file:
                logger.info(f"获取到RAG文件信息: ID={rag_file.rag_file_id}, 文件名={rag_file.file_name}, 用户ID={rag_file.user_id}, 文件路径={rag_file.file_path}")
                
                # 根据用户ID获取对应的Memory实例
                user_memory = MemoryFactory.get_memory(rag_id=rag_file.rag_id)
                
                # 根据文件类型决定注册方式
                file_path = rag_file.file_path
                file_extension = Path(file_path).suffix.lower()
                logger.info(f"开始处理文件: {rag_file.file_name}")
                
                if file_extension == '.md':
                    # Markdown文件
                    success = user_memory.register_knowledge(type="markdown", markdown_path=file_path)
                elif file_extension == '.csv':
                    # CSV文件
                    success = user_memory.register_table(table_path=file_path)
                elif file_extension == '.json':
                    # JSON文件
                    success = user_memory.parse_kb(json_path=file_path)
                elif file_extension == ".pdf":
                    # PDF文件 - 需要通过预处理服务处理
                    if file_content and file_name:
                        logger.info(f"开始处理PDF文件: {rag_file.file_name}")
                        
                        # 调用数据预处理服务
                        preprocess_result = await self._call_preprocess_service(
                            file_content, file_name, prompt_template, prompt_file_content, prompt_file_name
                        )
                        
                        # 从返回结果中提取task_id
                        task_id = preprocess_result.get('task_id')
                        if not task_id:
                            raise Exception("预处理服务未返回有效的task_id")
                        
                        logger.info(f"获得预处理任务ID: {task_id}, 文件: {rag_file_id}")
                        
                        # 更新状态为processing状态
                        self.rag_file_dao.update_file_status(rag_file_id, RagFileStatus.PROCESSING.value)
                        logger.info(f"PDF文件预处理任务已提交: {rag_file_id}, task_id: {task_id}")
                        
                        # 轮询任务状态直到完成
                        result_data = await self._poll_preprocess_task(task_id, rag_file_id)
                        
                        # 保存JSON文件到PDF文件同目录下
                        pdf_path = Path(rag_file.file_path)
                        json_filename = pdf_path.stem + ".json"  # PDF文件名去掉扩展名后加.json
                        json_file_path = pdf_path.parent / json_filename
                        
                        # 将JSON数据写入文件
                        import json
                        with open(json_file_path, 'w', encoding='utf-8') as f:
                            json.dump(result_data, f, ensure_ascii=False, indent=2)
                        
                        logger.info(f"JSON文件已保存: {json_file_path}")
                        
                        # 调用Memory接口注册JSON文件
                        try:
                            success = user_memory.parse_kb(json_path=str(json_file_path))
                            if success:
                                logger.info(f"JSON文件已成功注册到Memory: {json_file_path}")
                            else:
                                logger.warning(f"JSON文件注册到Memory失败: {json_file_path}")
                        except Exception as memory_error:
                            logger.error(f"调用Memory接口失败: {json_file_path}, 错误: {memory_error}")
                            success = False
                        
                    else:
                        logger.warning(f"PDF文件缺少必要的处理参数: {rag_file.file_name}")
                        success = False
                else:
                    # 其他文件类型，暂时跳过
                    logger.info(f"文件类型 {file_extension} 暂不支持注册到Memory，跳过: {rag_file.file_name}")
                    success = False

                if success:
                    self.rag_file_dao.update_file_status(rag_file_id, RagFileStatus.PROCESSED.value)
                    logger.info(f"文件 {rag_file.file_name} 已成功注册到用户 {rag_file.user_id} 的Memory")
                else:
                    self.rag_file_dao.update_file_status(rag_file_id, RagFileStatus.FAILED.value)
                    self.rag_file_dao.update_file_process_fail_reason(rag_file_id, "Register failed.")
                    logger.warning(f"文件 {rag_file.file_name} 注册到用户 {rag_file.user_id} 的Memory失败")
            else:
                logger.error(f"未找到RAG文件: {rag_file_id}")
            
        except asyncio.TimeoutError:
            logger.error(f"文件处理超时: {rag_file_id}")
            # 更新状态为失败
            self.rag_file_dao.update_file_status(rag_file_id, RagFileStatus.FAILED.value)
        except Exception as e:
            logger.error(f"文件处理失败: {rag_file_id}, 错误: {e}")
            logger.error(f"完整错误堆栈: {traceback.format_exc()}")
            # 更新状态为失败
            self.rag_file_dao.update_file_status(rag_file_id, RagFileStatus.FAILED.value)
    
    async def _call_preprocess_service(self, file_content: bytes, file_name: str, 
                                      prompt_template: Optional[str] = None,
                                      prompt_file_content: Optional[bytes] = None,
                                      prompt_file_name: Optional[str] = None) -> Dict[str, Any]:
        """调用数据预处理服务处理PDF文件"""
        try:
            url = f"{self.preprocess_endpoint}/process"
            
            # 构建FormData
            data = aiohttp.FormData()
            
            # 添加PDF文件
            data.add_field('file', io.BytesIO(file_content), filename=file_name, content_type='application/pdf')
            
            # 添加skip_owl参数（暂固定为False）
            data.add_field('skip_owl', 'false')
            
            # 添加prompt相关参数
            if prompt_template:
                data.add_field('prompt_template', prompt_template)
            elif prompt_file_content and prompt_file_name:
                data.add_field('prompt_file', io.BytesIO(prompt_file_content), filename=prompt_file_name)
            
            # 发送请求
            timeout = aiohttp.ClientTimeout(total=300)  # 5分钟超时
            async with aiohttp.ClientSession(timeout=timeout) as session:
                async with session.post(url, data=data) as response:
                    if response.status == 200:
                        result = await response.json()
                        logger.info(f"预处理服务调用成功: {result}")
                        return result
                    else:
                        error_text = await response.text()
                        logger.error(f"预处理服务调用失败: HTTP {response.status}, {error_text}")
                        raise Exception(f"预处理服务调用失败: HTTP {response.status}")
        
        except Exception as e:
            logger.error(f"调用预处理服务失败: {e}")
            raise

    async def _check_preprocess_status(self, task_id: str) -> Dict[str, Any]:
        """查询预处理任务状态"""
        try:
            url = f"{self.preprocess_endpoint}/status/{task_id}"
            
            timeout = aiohttp.ClientTimeout(total=30)  # 30秒超时
            async with aiohttp.ClientSession(timeout=timeout) as session:
                async with session.get(url) as response:
                    if response.status == 200:
                        result = await response.json()
                        logger.debug(f"查询任务状态成功: task_id={task_id}, status={result.get('status')}")
                        return result
                    else:
                        error_text = await response.text()
                        logger.error(f"查询任务状态失败: HTTP {response.status}, {error_text}")
                        raise Exception(f"查询任务状态失败: HTTP {response.status}")
        
        except Exception as e:
            logger.error(f"查询预处理任务状态失败: {e}")
            raise

    async def _download_preprocess_result(self, task_id: str, file_type: str = "annotation") -> Dict[str, Any]:
        """下载预处理结果文件"""
        try:
            url = f"{self.preprocess_endpoint}/download/{task_id}/{file_type}"
            
            timeout = aiohttp.ClientTimeout(total=120)  # 2分钟超时
            async with aiohttp.ClientSession(timeout=timeout) as session:
                async with session.get(url) as response:
                    if response.status == 200:
                        # 检查Content-Type来决定如何处理响应
                        content_type = response.headers.get('content-type', '').lower()
                        
                        if 'application/json' in content_type:
                            # JSON响应
                            result = await response.json()
                            logger.info(f"下载预处理结果成功(JSON): task_id={task_id}")
                            return result
                        else:
                            # 文件流响应，读取为文本然后解析为JSON
                            content = await response.text()
                            try:
                                import json
                                result = json.loads(content)
                                logger.info(f"下载预处理结果成功(文件流): task_id={task_id}")
                                return result
                            except json.JSONDecodeError as e:
                                logger.error(f"无法解析下载的文件内容为JSON: {e}")
                                logger.error(f"文件内容前500字符: {content[:500]}")
                                raise Exception(f"下载的文件不是有效的JSON格式: {e}")
                    else:
                        error_text = await response.text()
                        logger.error(f"下载预处理结果失败: HTTP {response.status}, {error_text}")
                        raise Exception(f"下载预处理结果失败: HTTP {response.status}")
        
        except Exception as e:
            logger.error(f"下载预处理结果失败: {e}")
            raise

    async def _poll_preprocess_task(self, task_id: str, rag_file_id: str) -> Dict[str, Any]:
        """轮询预处理任务状态直到完成或超时"""
        max_wait_time = self.preprocess_max_wait_time
        poll_interval = self.preprocess_poll_interval
        start_time = asyncio.get_event_loop().time()
        
        logger.info(f"开始轮询预处理任务状态: task_id={task_id}, rag_file_id={rag_file_id}")
        
        while True:
            try:
                # 检查是否超时
                elapsed_time = asyncio.get_event_loop().time() - start_time
                if elapsed_time > max_wait_time:
                    logger.error(f"预处理任务超时: task_id={task_id}, 已等待{elapsed_time:.1f}秒")
                    raise Exception(f"预处理任务超时，等待时间超过{max_wait_time}秒")
                
                # 查询任务状态
                status_result = await self._check_preprocess_status(task_id)
                status = status_result.get('status', '').upper()
                progress = status_result.get('progress', 0)
                current_step = status_result.get('current_step', '')
                
                logger.info(f"任务状态查询: task_id={task_id}, status={status}, progress={progress}%, step={current_step}")
                
                if status == 'SUCCESS':
                    logger.info(f"预处理任务成功完成: task_id={task_id}")
                    
                    try:
                        # 下载结果文件
                        result_data = await self._download_preprocess_result(task_id)
                        logger.info(f"预处理结果下载成功: task_id={task_id}")
                        return result_data
                    except Exception as download_error:
                        # 下载失败，抛出异常而不是继续重试
                        error_msg = f"预处理任务完成但下载结果失败: task_id={task_id}, 错误={download_error}"
                        logger.error(error_msg)
                        raise Exception(error_msg)
                    
                elif status == 'FAILED':
                    error_msg = f"预处理任务失败: task_id={task_id}, status={status}"
                    logger.error(error_msg)
                    raise Exception(error_msg)
                    
                elif status in ['PENDING', 'RUNNING']:
                    # 任务还在处理中，继续等待
                    logger.debug(f"任务处理中: task_id={task_id}, status={status}, 已等待{elapsed_time:.1f}秒")
                    await asyncio.sleep(poll_interval)
                    
                else:
                    # 未知状态
                    logger.warning(f"未知任务状态: task_id={task_id}, status={status}")
                    await asyncio.sleep(poll_interval)
                    
            except Exception as e:
                if ("超时" in str(e) or "timeout" in str(e).lower() or 
                    "下载结果失败" in str(e) or "预处理任务完成但下载结果失败" in str(e)):
                    # 超时错误或下载失败，直接抛出
                    raise
                else:
                    # 其他错误（如网络临时问题），记录日志但继续尝试
                    logger.warning(f"查询任务状态出错，将重试: task_id={task_id}, 错误={e}")
                    await asyncio.sleep(poll_interval)

    async def _process_file_with_timeout(self, rag_file_id: str, 
                                        file_content: Optional[bytes] = None, 
                                        file_name: Optional[str] = None,
                                        prompt_template: Optional[str] = None,
                                        prompt_file_content: Optional[bytes] = None,
                                        prompt_file_name: Optional[str] = None):
        """带超时控制的文件处理"""
        try:
            logger.info(f"开始处理文件 (带超时): {rag_file_id}, 超时时间: {self.processing_timeout}秒")
            
            # 使用asyncio.wait_for添加超时控制
            await asyncio.wait_for(
                self._process_file_async(
                    rag_file_id, file_content, file_name, 
                    prompt_template, prompt_file_content, prompt_file_name
                ),
                timeout=self.processing_timeout
            )
                
        except asyncio.TimeoutError:
            logger.error(f"文件处理超时: {rag_file_id}, 超时时间: {self.processing_timeout}秒")
            # 确保状态被设置为失败
            try:
                self.rag_file_dao.update_file_status(rag_file_id, RagFileStatus.FAILED.value)
            except Exception as update_error:
                logger.error(f"更新文件状态失败: {rag_file_id}, 错误: {update_error}")
        except Exception as e:
            logger.error(f"文件处理异常: {rag_file_id}, 错误: {e}")
            logger.error(f"完整错误堆栈: {traceback.format_exc()}")
            try:
                # 根据错误类型设置不同的失败原因
                if "预处理" in str(e):
                    self.rag_file_dao.update_file_process_fail_reason(rag_file_id, f"预处理失败: {str(e)}")
                self.rag_file_dao.update_file_status(rag_file_id, RagFileStatus.FAILED.value)
            except Exception as update_error:
                logger.error(f"更新文件状态失败: {rag_file_id}, 错误: {update_error}")
    
    def _cleanup_rag_files(self, rag_id: str):
        """清理RAG相关的文件"""
        try:
            rag_dir = self.upload_dir / rag_id
            if rag_dir.exists():
                shutil.rmtree(rag_dir)
            logger.info(f"清理RAG文件目录: {rag_dir}")
        except Exception as e:
            logger.error(f"清理RAG文件失败: {e}")
    
    def get_supported_file_types(self) -> List[str]:
        """获取支持的文件类型"""
        return self.allowed_extensions

    def get_supported_kb_file_types(self) -> List[str]:
        """获取支持的kb文件类型"""
        return self.allowed_kb_extensions

    def get_supported_metadata_file_types(self) -> List[str]:
        """获取支持的metadata文件类型"""
        return self.allowed_metadata_extensions

    def validate_file_type(self, file_name: str) -> bool:
        """验证文件类型是否支持"""
        file_extension = Path(file_name).suffix.lower()
        return file_extension in self.get_supported_file_types()
    
    def validate_file_size(self, file_size: int) -> bool:
        """验证文件大小是否在允许范围内"""
        return file_size <= self.max_file_size
    
    def get_max_file_size_mb(self) -> int:
        """获取最大文件大小（MB）"""
        return self.max_file_size // (1024 * 1024)
    
    def get_processing_timeout_minutes(self) -> int:
        """获取文件处理超时时间（分钟）"""
        return self.processing_timeout // 60
    
    def calculate_file_hash(self, file_content: bytes) -> str:
        """计算文件的SHA256哈希值"""
        return hashlib.sha256(file_content).hexdigest()
    
    def check_duplicate_file(self, rag_id: str, file_name: str, file_hash: str) -> tuple[bool, str, Optional[RagFile]]:
        """
        检查文件是否重复
        返回: (是否重复, 重复类型, 重复文件对象)
        """
        # 检查文件名重复
        existing_by_name = self.rag_file_dao.check_file_exists_by_name(rag_id, file_name)
        if existing_by_name:
            return True, "filename", existing_by_name
        
        # 检查文件哈希重复
        existing_by_hash = self.rag_file_dao.check_file_exists_by_hash(rag_id, file_hash)
        if existing_by_hash:
            return True, "content", existing_by_hash
        
        return False, "", None
    
    def get_task_status(self, rag_file_id: str, user_id: str) -> Optional[str]:
        """获取文件处理任务状态"""
        # 验证用户权限
        rag_file = self.rag_file_dao.get_rag_file_by_id_and_user_id(rag_file_id, user_id)
        if not rag_file:
            return None
        return task_manager.get_task_status(rag_file_id)
    
    def cancel_file_processing(self, rag_file_id: str, user_id: str) -> bool:
        """取消文件处理任务"""
        # 验证用户权限
        rag_file = self.rag_file_dao.get_rag_file_by_id_and_user_id(rag_file_id, user_id)
        if not rag_file:
            return False
        success = task_manager.cancel_task(rag_file_id)
        if success:
            # 更新数据库状态为已取消
            try:
                self.rag_file_dao.update_file_status(rag_file_id, RagFileStatus.CANCELLED.value)
                logger.info(f"文件处理任务已取消: {rag_file_id}")
            except Exception as e:
                logger.error(f"更新取消状态失败: {rag_file_id}, 错误: {e}")
        return success
    
    def get_rag_visualization(self, rag_id: str, visualized_type: str, user_id: str) -> str:
        """
        获取RAG知识库可视化HTML文件路径
        
        Args:
            rag_id: RAG知识库ID
            visualized_type: 可视化类型 ("enhancd_metadata" 或 "knowledge_graph")
            
        Returns:
            str: HTML文件的完整路径
            
        Raises:
            ValueError: 当visualized_type无效时
            FileNotFoundError: 当RAG不存在时
            Exception: 当HTML文件生成失败时
        """
        # 验证可视化类型
        valid_types = ["enhanced_metadata", "knowledge_graph"]
        if visualized_type not in valid_types:
            raise ValueError(f"无效的可视化类型。支持的类型: {', '.join(valid_types)}")
        
        # 获取RAG信息并验证用户权限
        rag = self.rag_dao.get_rag_by_id_and_user_id(rag_id, user_id)
        if not rag:
            raise FileNotFoundError("RAG知识库不存在或您没有权限访问")
        memory = MemoryFactory.get_memory(rag_id=rag_id)

        # 构建HTML文件路径
        graph_type = "G1" if visualized_type == "enhanced_metadata" else "G2"
        html_file_path = os.path.join(memory.path_prefix, f"{rag_id}", "graph", f"{graph_type}.html")
        
        if os.path.exists(html_file_path):
            logger.info(f"可视化文件已存在，直接返回: {html_file_path}")
            return html_file_path
        try:
            # 根据可视化类型生成相应的图表
            if visualized_type == "enhanced_metadata":
                memory.show_graph("G1")
            elif visualized_type == "knowledge_graph":
                memory.show_graph("G2")
            
            # 检查文件是否存在
            if not os.path.exists(html_file_path):
                raise Exception("HTML文件生成失败")
            
            logger.info(f"成功生成可视化文件: {html_file_path}")
            return html_file_path
            
        except Exception as e:
            logger.error(f"生成RAG可视化失败: rag_id={rag_id}, type={visualized_type}, error={e}")
            raise Exception("HTML文件生成失败") from e
    
    def chat_with_graph(self, rag_id: str, prompt: str, user_id: str) -> str:
        """与知识图谱对话
        
        Args:
            rag_id (str): RAG知识库ID
            prompt (str): 用户输入的问题或提示
            
        Returns:
            str: 对话结果
            
        Raises:
            ValueError: 当RAG不存在时
            Exception: 其他错误
        """
        try:
            # 验证RAG是否存在并验证用户权限
            rag = self.rag_dao.get_rag_by_id_and_user_id(rag_id, user_id)
            if not rag:
                raise ValueError(f"RAG知识库不存在或您没有权限访问: {rag_id}")
            
            # 初始化memory
            memory = MemoryFactory.get_memory(rag_id=rag_id)
            
            # 调用ask_graph方法
            result = memory.ask_graph(prompt)
            
            logger.info(f"知识图谱对话成功: rag_id={rag_id}, prompt_length={len(result['Response'])}")
            return result["Response"]
            
        except ValueError:
            # 重新抛出ValueError
            raise
        except Exception as e:
            logger.error(f"知识图谱对话失败: rag_id={rag_id}, error={e}")
            logger.error(f"完整错误堆栈: {traceback.format_exc()}")
            raise Exception(f"对话处理失败: {str(e)}")


class AsyncTaskManager:
    """异步任务管理器"""
    
    def __init__(self):
        self.tasks: Dict[str, asyncio.Task] = {}
    
    def create_task(self, task_id: str, coro) -> asyncio.Task:
        """创建异步任务"""
        task = asyncio.create_task(coro)
        self.tasks[task_id] = task
        
        # 任务完成后自动清理
        task.add_done_callback(lambda t: self.tasks.pop(task_id, None))
        
        return task
    
    def get_task(self, task_id: str) -> Optional[asyncio.Task]:
        """获取任务"""
        return self.tasks.get(task_id)
    
    def cancel_task(self, task_id: str) -> bool:
        """取消任务"""
        task = self.tasks.get(task_id)
        if task and not task.done():
            task.cancel()
            return True
        return False
    
    def get_task_status(self, task_id: str) -> Optional[str]:
        """获取任务状态"""
        task = self.tasks.get(task_id)
        if not task:
            return None
        
        if task.done():
            if task.cancelled():
                return "cancelled"
            elif task.exception():
                return "failed"
            else:
                return "completed"
        else:
            return "running"

# 全局任务管理器实例
task_manager = AsyncTaskManager()