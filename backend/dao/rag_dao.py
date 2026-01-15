from typing import List, Optional, Tuple
from sqlmodel import Session, select, func
from datetime import datetime
from uuid import UUID

from .base_dao import BaseDAO
from ..models.rag import Rag, RagFile, RagFileStatus


class RagDAO(BaseDAO[Rag]):
    """RAG知识库数据访问对象"""
    
    def __init__(self, session: Session):
        super().__init__(Rag, session)
    
    def create_rag(self, rag_name: str, user_id: UUID) -> Rag:
        """创建RAG知识库"""
        rag = Rag(
            rag_name=rag_name,
            user_id=user_id
        )
        return self.create(rag)
    
    def get_rag_by_id_and_user_id(self, rag_id: str, user_id: str) -> Optional[Rag]:
        """根据RAG ID获取知识库"""
        statement = select(Rag).where(
            Rag.rag_id == rag_id,
            Rag.user_id == user_id,
            Rag.is_valid == True,
            Rag.deleted_at.is_(None)
        )
        return self.session.exec(statement).first()
    
    def get_user_rags(self, user_id: UUID, page: int = 1, size: int = 10) -> Tuple[List[Rag], int]:
        """获取用户的RAG知识库列表"""
        # 查询总数
        count_statement = select(func.count(Rag.rag_id)).where(
            Rag.user_id == user_id,
            Rag.is_valid == True,
            Rag.deleted_at.is_(None)
        )
        total = self.session.exec(count_statement).one()
        
        # 分页查询
        offset = (page - 1) * size
        statement = select(Rag).where(
            Rag.user_id == user_id,
            Rag.is_valid == True,
            Rag.deleted_at.is_(None)
        ).order_by(Rag.created_at.desc()).offset(offset).limit(size)
        
        rags = self.session.exec(statement).all()
        return list(rags), total
    
    def update_rag_by_id_and_user_id(self, rag_id: str, user_id: str, **kwargs) -> Optional[Rag]:
        """更新RAG知识库"""
        rag = self.get_rag_by_id_and_user_id(rag_id, user_id)
        if not rag:
            return None
        
        for key, value in kwargs.items():
            if hasattr(rag, key) and value is not None:
                setattr(rag, key, value)
        
        rag.updated_at = datetime.now()
        self.session.add(rag)
        self.session.commit()
        self.session.refresh(rag)
        return rag
    
    def delete_rag_by_id_and_user_id(self, rag_id: str, user_id: str) -> bool:
        """软删除RAG知识库"""
        rag = self.get_rag_by_id_and_user_id(rag_id, user_id)
        if not rag:
            return False
        
        rag.deleted_at = datetime.now()
        rag.is_valid = False
        self.session.add(rag)
        self.session.commit()
        return True


class RagFileDAO(BaseDAO[RagFile]):
    """RAG文件数据访问对象"""
    
    def __init__(self, session: Session):
        super().__init__(RagFile, session)
    
    def create_rag_file(self, rag_id: str, user_id: str, file_type: str, 
                       file_name: str, file_extension: str, file_path: str,
                       file_hash: str, file_size: int, memory_type: str, status: str = RagFileStatus.PROCESSING.value) -> RagFile:
        """创建RAG文件记录"""
        rag_file = RagFile(
            rag_id=rag_id,
            user_id=user_id,
            file_type=file_type,
            file_name=file_name,
            file_extension=file_extension,
            file_path=file_path,
            file_hash=file_hash,
            file_size=file_size,
            memory_type=memory_type,
            status=status
        )
        return self.create(rag_file)
    
    def check_file_exists_by_name(self, rag_id: str, file_name: str) -> Optional[RagFile]:
        """检查同一RAG下是否已存在相同文件名的文件"""
        statement = select(RagFile).where(
            RagFile.rag_id == rag_id,
            RagFile.file_name == file_name,
            RagFile.is_valid == True,
            RagFile.deleted_at.is_(None)
        )
        return self.session.exec(statement).first()
    
    def check_file_exists_by_hash(self, rag_id: str, file_hash: str) -> Optional[RagFile]:
        """检查同一RAG下是否已存在相同哈希值的文件"""
        statement = select(RagFile).where(
            RagFile.rag_id == rag_id,
            RagFile.file_hash == file_hash,
            RagFile.is_valid == True,
            RagFile.deleted_at.is_(None)
        )
        return self.session.exec(statement).first()
    
    def get_rag_file_by_id(self, rag_file_id: str) -> Optional[RagFile]:
        """根据文件ID获取RAG文件"""
        statement = select(RagFile).where(
            RagFile.rag_file_id == rag_file_id,
            RagFile.is_valid == True,
            RagFile.deleted_at.is_(None)
        )
        return self.session.exec(statement).first()
    
    def get_rag_file_by_id_and_user_id(self, rag_file_id: str, user_id: str) -> Optional[RagFile]:
        """根据文件ID和用户ID获取RAG文件"""
        statement = select(RagFile).where(
            RagFile.rag_file_id == rag_file_id,
            RagFile.user_id == user_id,
            RagFile.is_valid == True,
            RagFile.deleted_at.is_(None)
        )
        return self.session.exec(statement).first()
    
    def get_rag_files(self, rag_id: str, page: int = 1, size: int = 10, memory_type: Optional[str] = None) -> Tuple[List[RagFile], int]:
        """获取指定RAG的文件列表"""
        # 构建查询条件
        base_conditions = [
            RagFile.rag_id == rag_id,
            RagFile.is_valid == True,
            RagFile.deleted_at.is_(None)
        ]
        
        # 添加memory_type过滤条件
        if memory_type:
            base_conditions.append(RagFile.memory_type == memory_type)
        
        # 查询总数
        count_statement = select(func.count(RagFile.rag_file_id)).where(*base_conditions)
        total = self.session.exec(count_statement).one()
        
        # 分页查询
        offset = (page - 1) * size
        statement = select(RagFile).where(*base_conditions).order_by(RagFile.created_at.desc()).offset(offset).limit(size)
        
        files = self.session.exec(statement).all()
        return list(files), total
    
    def update_file_status(self, rag_file_id: str, status: str) -> Optional[RagFile]:
        """更新文件处理状态"""
        rag_file = self.get_rag_file_by_id(rag_file_id)
        if not rag_file:
            return None
        
        rag_file.status = status
        self.session.add(rag_file)
        self.session.commit()
        self.session.refresh(rag_file)
        return rag_file
    
    def update_file_process_fail_reason(self, rag_file_id: str, process_fail_reason: str) -> Optional[RagFile]:
        """更新文件处理失败原因"""
        rag_file = self.get_rag_file_by_id(rag_file_id)
        if not rag_file:
            return None
        
        rag_file.process_fail_reason = process_fail_reason
        self.session.add(rag_file)
        self.session.commit()
        self.session.refresh(rag_file)
        return rag_file
    
    def delete_rag_file(self, rag_file_id: str) -> bool:
        """软删除RAG文件"""
        rag_file = self.get_rag_file_by_id(rag_file_id)
        if not rag_file:
            return False
        
        rag_file.deleted_at = datetime.now()
        rag_file.is_valid = False
        self.session.add(rag_file)
        self.session.commit()
        return True