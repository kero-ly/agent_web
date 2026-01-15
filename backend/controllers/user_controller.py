from fastapi import APIRouter, Depends, HTTPException, Query, Path
from sqlmodel import Session
from typing import Optional
from fastapi.security import HTTPAuthorizationCredentials

from ..database import get_session
from ..services.user_service import UserService
from ..models.user import UserCreate, UserUpdate, UserRead, UserLogin, UserLoginResponse, User, TokenResponse
from ..models.base import ResponseModel
from ..utils.auth import get_current_user, security
from ..utils.jwt_utils import get_token_subject
from ..config.auth import public_endpoint
from loguru import logger

router = APIRouter(prefix="/api/v1/users", tags=["User"]) 

def get_user_service(session: Session = Depends(get_session)) -> UserService:
    """Get user service instance"""
    return UserService(session)

@router.post("/register", response_model=TokenResponse, summary="Create user (returns token only on success)")
@public_endpoint
async def create_user(
    user_create: UserCreate,
    user_service: UserService = Depends(get_user_service)
):
    """Create a new user and return only the JSON object {"token": "..."}"""
    result = user_service.create_user(user_create)
    if result.code != 200:
        raise HTTPException(status_code=result.code, detail=result.message)
    if not result.data or "jwt_token" not in result.data:
        raise HTTPException(status_code=500, detail="Created successfully but token not generated")
    return {"token": result.data["jwt_token"]}

@router.post("/login", response_model=ResponseModel, summary="User login (return JWT)")
@public_endpoint
async def login(
    payload: UserLogin,
    user_service: UserService = Depends(get_user_service)
):
    """User login API: accept username/email and password, verify password (bcrypt), and return JWT token and user info"""
    result = user_service.login(identifier=payload.identifier, password=payload.password)
    if result.code != 200:
        raise HTTPException(status_code=result.code, detail=result.message)
    return result
    
@router.post("/logout", response_model=ResponseModel, summary="Logout")
async def logout(
    user_service: UserService = Depends(get_user_service),
    current_user: User = Depends(get_current_user)
):
    """Logout: invalidate current session using the Bearer token carried by the current request"""
    token = getattr(current_user, "jwt_token", "")
    result = user_service.logout(token)
    if result.code != 200:
        raise HTTPException(status_code=result.code, detail=result.message)
    return result

@router.get("/me", response_model=ResponseModel, summary="Get current user info")
async def get_me(
    user_service: UserService = Depends(get_user_service),
    current_user: User = Depends(get_current_user)
):
    """Parse user_id from the Authorization Bearer Token and return personal info (without relying on server-side persistent token validation)"""
    try:
        result = user_service.get_user(current_user.user_id)    
        if result.code != 200:
            raise HTTPException(status_code=result.code, detail=result.message)
        return result
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"/users/me UNHANDLED ERROR: {e}")
        raise HTTPException(status_code=500, detail=f"Internal error: {str(e)}")

@router.get("/{user_id}", response_model=ResponseModel, summary="Get user info")
async def get_user(
    user_id: str = Path(..., pattern=r"^[0-9a-f]{32}$"),
    user_service: UserService = Depends(get_user_service),
    current_user: User = Depends(get_current_user)
):
    """Get user info by user ID"""
    result = user_service.get_user(user_id)
    
    if result.code != 200:
        raise HTTPException(status_code=result.code, detail=result.message)
    
    return result

@router.put("/{user_id}", response_model=ResponseModel, summary="Update user info")
async def update_user(
    user_update: UserUpdate,
    user_id: str = Path(..., pattern=r"^[0-9a-f]{32}$"),
    user_service: UserService = Depends(get_user_service),
    current_user: User = Depends(get_current_user)
):
    """Update user info"""
    result = user_service.update_user(user_id, user_update)
    
    if result.code != 200:
        raise HTTPException(status_code=result.code, detail=result.message)
    
    return result

@router.delete("/{user_id}", response_model=ResponseModel, summary="Delete user")
async def delete_user(
    user_id: str = Path(..., pattern=r"^[0-9a-f]{32}$"),
    user_service: UserService = Depends(get_user_service),
    current_user: User = Depends(get_current_user)
):
    """Delete user"""
    result = user_service.delete_user(user_id)
    
    if result.code != 200:
        raise HTTPException(status_code=result.code, detail=result.message)
    
    return result

@router.get("/", response_model=ResponseModel, summary="List users")
async def get_users(
    page: int = Query(1, ge=1, description="Page number"),
    size: int = Query(10, ge=1, le=100, description="Page size"),
    active_only: bool = Query(True, description="Only show active users"),
    user_service: UserService = Depends(get_user_service),
    current_user: User = Depends(get_current_user)
):
    """List users with pagination"""
    result = user_service.get_users(page=page, size=size, active_only=active_only)
    
    if result.code != 200:
        raise HTTPException(status_code=result.code, detail=result.message)
    
    return result

@router.get("/search/", response_model=ResponseModel, summary="Search users")
async def search_users(
    keyword: str = Query(..., min_length=1, description="Search keyword"),
    page: int = Query(1, ge=1, description="Page number"),
    size: int = Query(10, ge=1, le=100, description="Page size"),
    user_service: UserService = Depends(get_user_service),
    current_user: User = Depends(get_current_user)
):
    """Search users by keyword"""
    result = user_service.search_users(keyword=keyword, page=page, size=size)
    
    if result.code != 200:
        raise HTTPException(status_code=result.code, detail=result.message)
    
    return result