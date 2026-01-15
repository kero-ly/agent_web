from typing import Generic, TypeVar, Type, Optional, List
from sqlmodel import SQLModel, Session, select
from sqlalchemy.exc import SQLAlchemyError

T = TypeVar("T", bound=SQLModel)

class BaseDAO(Generic[T]):
    """基础 DAO 类，提供通用的数据库操作"""
    
    def __init__(self, model: Type[T], session: Session):
        self.model = model
        self.session = session
    
    def create(self, obj: T) -> T:
        """创建记录"""
        try:
            self.session.add(obj)
            self.session.commit()
            self.session.refresh(obj)
            return obj
        except SQLAlchemyError as e:
            self.session.rollback()
            raise e
    
    def get_by_id(self, id: int) -> Optional[T]:
        """根据ID获取记录"""
        try:
            statement = select(self.model).where(self.model.user_id == id)
            result = self.session.exec(statement).first()
            return result
        except SQLAlchemyError as e:
            raise e
    
    def get_all(self, skip: int = 0, limit: int = 100) -> List[T]:
        """获取所有记录"""
        try:
            statement = select(self.model).offset(skip).limit(limit)
            results = self.session.exec(statement).all()
            return list(results)
        except SQLAlchemyError as e:
            raise e
    
    def update(self, id: int, update_data: dict) -> Optional[T]:
        """更新记录"""
        try:
            obj = self.get_by_id(id)
            if not obj:
                return None
            
            for field, value in update_data.items():
                if hasattr(obj, field) and value is not None:
                    setattr(obj, field, value)
            
            self.session.add(obj)
            self.session.commit()
            self.session.refresh(obj)
            return obj
        except SQLAlchemyError as e:
            self.session.rollback()
            raise e
    
    def delete(self, id: int) -> bool:
        """删除记录"""
        try:
            obj = self.get_by_id(id)
            if not obj:
                return False
            
            self.session.delete(obj)
            self.session.commit()
            return True
        except SQLAlchemyError as e:
            self.session.rollback()
            raise e
    
    def count(self) -> int:
        """统计记录数量"""
        try:
            statement = select(self.model)
            results = self.session.exec(statement).all()
            return len(list(results))
        except SQLAlchemyError as e:
            raise e