from typing import List, Optional
from datetime import datetime
from sqlmodel import Session
from sqlalchemy.exc import SQLAlchemyError
import uuid
from passlib.context import CryptContext

from .base_service import BaseService
from ..dao.user_dao import UserDAO
from ..models.user import User, UserCreate, UserUpdate, UserRead
from ..models.base import ResponseModel, PaginationModel
from ..utils.jwt_utils import create_access_token, verify_token

# Password hashing context (bcrypt)
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

class UserService(BaseService):
    """User service"""
    
    def __init__(self, session: Session):
        super().__init__(session)
        self.user_dao = UserDAO(session)
    
    def create_user(self, user_create: UserCreate) -> ResponseModel:
        """Create user"""
        try:
            # Check if username already exists
            if self.user_dao.exists_by_username(user_create.username):
                return self.conflict_response("Username already exists")
            # Check if email already exists
            if self.user_dao.exists_by_email(user_create.email):
                return self.conflict_response("Email already exists")
            
            # Create user, generate 32-char UUID (hex, no hyphen)
            user_data = user_create.model_dump()
            user_data['user_id'] = uuid.uuid4().hex  # 32-char UUID
            
            # Extract and hash password, save to password field
            raw_password = user_data.pop('password')
            password_hash = pwd_context.hash(raw_password)
            user_data['password'] = password_hash
            
            # Generate JWT token (use user_id as subject), no password info included
            access_token = create_access_token({"user_id": user_data['user_id'], "username": user_data['username']})
            user_data['jwt_token'] = access_token

            user = User(**user_data)
            created_user = self.user_dao.create(user)
            
            # Return user info (including jwt_token)
            user_read = UserRead.model_validate(created_user)
            return self.success_response(data=user_read.model_dump(), message="User created successfully")
            
        except SQLAlchemyError as e:
            return self.error_response(message=f"Database operation failed: {str(e)}")
        except Exception as e:
            return self.error_response(message=f"Create user failed: {str(e)}")
    
    def get_user(self, user_id: str) -> ResponseModel:
        """Get user info"""
        try:
            user = self.user_dao.get_by_id(user_id)
            if not user:
                return self.not_found_response("User not found")
            
            user_read = UserRead.model_validate(user)
            return self.success_response(data=user_read.model_dump())
            
        except SQLAlchemyError as e:
            return self.error_response(message=f"Database operation failed: {str(e)}")
        except Exception as e:
            return self.error_response(message=f"Get user failed: {str(e)}")
    
    def update_user(self, user_id: str, user_update: UserUpdate) -> ResponseModel:
        """Update user info"""
        try:
            # Check if user exists
            existing_user = self.user_dao.get_by_id(user_id)
            if not existing_user:
                return self.not_found_response("User not found")
            
            # Check username conflict
            if user_update.username and user_update.username != existing_user.username:
                if self.user_dao.exists_by_username(user_update.username):
                    return self.conflict_response("Username already exists")
            
            # Check email conflict
            if user_update.email and user_update.email != existing_user.email:
                if self.user_dao.exists_by_email(user_update.email):
                    return self.conflict_response("Email already exists")
            
            # Update user
            update_data = user_update.model_dump(exclude_unset=True)
            # If plaintext password is included, hash it before saving to password
            if 'password' in update_data and update_data['password']:
                update_data['password'] = pwd_context.hash(update_data['password'])
            update_data['updated_at'] = datetime.now()
            
            updated_user = self.user_dao.update(user_id, update_data)
            if not updated_user:
                return self.error_response(message="Update user failed")
            
            user_read = UserRead.model_validate(updated_user)
            return self.success_response(data=user_read.model_dump(), message="User updated successfully")
            
        except SQLAlchemyError as e:
            return self.error_response(message=f"Database operation failed: {str(e)}")
        except Exception as e:
            return self.error_response(message=f"Update user failed: {str(e)}")
    
    def delete_user(self, user_id: str) -> ResponseModel:
        """Delete user"""
        try:
            success = self.user_dao.delete(user_id)
            if not success:
                return self.not_found_response("User not found")
            
            return self.success_response(message="User deleted successfully")
            
        except SQLAlchemyError as e:
            return self.error_response(message=f"Database operation failed: {str(e)}")
        except Exception as e:
            return self.error_response(message=f"Delete user failed: {str(e)}")
    
    def get_users(self, page: int = 1, size: int = 10, active_only: bool = True) -> ResponseModel:
        """Get user list"""
        try:
            skip = (page - 1) * size
            
            if active_only:
                users = self.user_dao.get_active_users(skip=skip, limit=size)
            else:
                users = self.user_dao.get_all(skip=skip, limit=size)
            
            # Convert to response model
            users_data = [UserRead.model_validate(user).model_dump() for user in users]
            
            # Get total count
            total = self.user_dao.count()
            pages = (total + size - 1) // size
            
            pagination = PaginationModel(
                page=page,
                size=size,
                total=total,
                pages=pages
            )
            
            result_data = {
                "users": users_data,
                "pagination": pagination.model_dump()
            }
            
            return self.success_response(data=result_data)
            
        except SQLAlchemyError as e:
            return self.error_response(message=f"Database operation failed: {str(e)}")
        except Exception as e:
            return self.error_response(message=f"Get user list failed: {str(e)}")
    
    def search_users(self, keyword: str, page: int = 1, size: int = 10) -> ResponseModel:
        """Search users"""
        try:
            skip = (page - 1) * size
            users = self.user_dao.search_users(keyword=keyword, skip=skip, limit=size)
            
            users_data = [UserRead.model_validate(user).model_dump() for user in users]
            
            return self.success_response(data={"users": users_data}, message=f"Found {len(users_data)} users")
            
        except SQLAlchemyError as e:
            return self.error_response(message=f"Database operation failed: {str(e)}")
        except Exception as e:
            return self.error_response(message=f"Search users failed: {str(e)}")

    def logout(self, token: str) -> ResponseModel:
        """Logout: clear the user's JWT token based on the current token to invalidate it"""
        try:
            if not token:
                return self.error_response(message="Token not provided")

            user = self.user_dao.get_by_token(token)
            if not user:
                return self.error_response(message="Invalid token or user not found")

            # Clear current token (invalidate existing token)
            self.user_dao.update(user.user_id, {"jwt_token": ""})

            return self.success_response(message="Logout successful")
        except SQLAlchemyError as e:
            return self.error_response(message=f"Database operation failed: {str(e)}")
        except Exception as e:
            return self.error_response(message=f"Logout failed: {str(e)}")
    
    def login(self, identifier: str, password: str) -> ResponseModel:
        """User login: find user by username or email, verify password and return JWT token"""
        try:
            user: Optional[User] = None
            # Try email first (contains @), otherwise by username
            if "@" in identifier:
                user = self.user_dao.get_by_email(identifier)
            else:
                user = self.user_dao.get_by_username(identifier)

            if not user:
                return self.error_response(message="Username or email does not exist")

            if not user.is_valid:
                return self.error_response(message="User is disabled")

            # Verify password hash (password field stores hashed value)
            if not getattr(user, 'password', None):
                return self.error_response(message="Password not set for this user. Please reset the password and try again")
            # Use passlib bcrypt to verify plaintext password against stored hash
            if not pwd_context.verify(password, user.password):
                return self.error_response(message="Incorrect password")

            # Check if existing token is valid before generating a new one
            token = user.jwt_token
            should_generate_new_token = False
            
            if not token:
                # No token exists, need to generate one
                should_generate_new_token = True
            else:
                # Token exists, check if it's still valid
                try:
                    verify_token(token)
                    # Token is valid, no need to regenerate
                except (ValueError, Exception):
                    # Token is invalid/expired, need to generate new one
                    should_generate_new_token = True
            
            if should_generate_new_token:
                token = create_access_token({"user_id": user.user_id, "username": user.username})
                self.user_dao.update(user.user_id, {"jwt_token": token})

            user_read = UserRead.model_validate(user)
            data = user_read.model_dump()
            return self.success_response(data=data, message="Login successful")
        except SQLAlchemyError as e:
            return self.error_response(message=f"Database operation failed: {str(e)}")
        except Exception as e:
            return self.error_response(message=f"Login failed: {str(e)}")