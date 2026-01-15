from typing import Optional, List
from sqlmodel import Session, select
from sqlalchemy.exc import SQLAlchemyError
from .base_dao import BaseDAO
from ..models.user import User

class UserDAO(BaseDAO[User]):
    """User Data Access Object"""
    
    def __init__(self, session: Session):
        super().__init__(User, session)
    
    def get_by_id(self, user_id: str) -> Optional[User]:
        """Get user by user_id (override to adapt to user_id as primary key)"""
        try:
            statement = select(User).where(User.user_id == user_id)
            result = self.session.exec(statement).first()
            return result
        except SQLAlchemyError as e:
            raise e
    
    def get_by_username(self, username: str) -> Optional[User]:
        """Get user by username"""
        try:
            statement = select(User).where(User.username == username)
            result = self.session.exec(statement).first()
            return result
        except SQLAlchemyError as e:
            raise e
    
    def get_by_email(self, email: str) -> Optional[User]:
        """Get user by email"""
        try:
            statement = select(User).where(User.email == email)
            result = self.session.exec(statement).first()
            return result
        except SQLAlchemyError as e:
            raise e
    
    def get_active_users(self, skip: int = 0, limit: int = 100) -> List[User]:
        """Get active users"""
        try:
            statement = select(User).where(User.is_valid == True).offset(skip).limit(limit)
            results = self.session.exec(statement).all()
            return list(results)
        except SQLAlchemyError as e:
            raise e
    
    def search_users(self, keyword: str, skip: int = 0, limit: int = 100) -> List[User]:
        """Search users"""
        try:
            statement = select(User).where(
                (User.username.contains(keyword)) | 
                (User.email.contains(keyword))
            ).offset(skip).limit(limit)
            results = self.session.exec(statement).all()
            return list(results)
        except SQLAlchemyError as e:
            raise e
    
    def exists_by_username(self, username: str) -> bool:
        """Check if username exists"""
        return self.get_by_username(username) is not None
    
    def exists_by_email(self, email: str) -> bool:
        """Check if email exists"""
        return self.get_by_email(email) is not None
    
    def get_by_token(self, token: str) -> Optional[User]:
        """Get user by JWT token"""
        try:
            statement = select(User).where(User.jwt_token == token)
            result = self.session.exec(statement).first()
            return result
        except SQLAlchemyError as e:
            raise e