from sqlmodel import SQLModel, Field
from typing import Optional
from datetime import datetime
import uuid

class User(SQLModel, table=True):
    """User model"""
    # Consistent with the conversation model style: use 32-character UUID (hex) as primary key
    user_id: str = Field(
        default_factory=lambda: uuid.uuid4().hex,
        primary_key=True,
        max_length=32,
        description="Primary key, 32-character UUID (hex, without hyphens)"
    )
    username: str = Field(index=True, unique=True, max_length=50, description="Username, indexed and globally unique")
    nickname: str = Field(max_length=100, description="User nickname")
    email: str = Field(index=True, unique=True, max_length=255, description="Email, indexed and globally unique")
    created_at: datetime = Field(default_factory=datetime.now, description="Record creation time")
    updated_at: Optional[datetime] = Field(default=None, description="Last updated time")
    is_valid: bool = Field(default=True, description="Flag indicating whether the user is active/valid")
    description: str = Field(default="", max_length=500, description="Profile bio")
    avatar: str = Field(default="https://avatars.githubusercontent.com/default", max_length=255, description="Avatar")
    # Store password hash in the password field (do not store plaintext passwords)
    password: Optional[str] = Field(default=None, max_length=128, description="Password hash")
    # Provide index for querying by token
    jwt_token: str = Field(index=True, max_length=512, description="User token, non-null, no time limit")

class UserCreate(SQLModel):
    """Request model for creating a user"""
    username: str = Field(min_length=3, max_length=50)
    nickname: str = Field(min_length=1, max_length=100)
    email: str = Field(regex=r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$')
    description: str = Field(default="", max_length=500)
    avatar: str = Field(default="https://avatars.githubusercontent.com/default")
    # Input password (only for creation; service layer will hash and store to password field)
    password: str = Field(min_length=6, description="Password")

class UserUpdate(SQLModel):
    """Request model for updating a user"""
    username: Optional[str] = Field(None, min_length=3, max_length=50)
    nickname: Optional[str] = Field(None, min_length=1, max_length=100)
    email: Optional[str] = Field(None, regex=r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$')
    is_valid: Optional[bool] = None
    description: Optional[str] = Field(None, max_length=500)
    avatar: Optional[str] = None
    # If provided, the service layer will hash and save
    password: Optional[str] = Field(None, min_length=6, description="Password")
    # Removed: jwt_token

class UserLogin(SQLModel):
    """User login request model"""
    identifier: str = Field(min_length=3, description="Username or email")
    password: str = Field(min_length=6, description="Password")

class UserLoginResponse(SQLModel):
    """User login response model"""
    access_token: str = Field(description="Access token")
    token_type: str = Field(default="bearer", description="Token type")
    user_info: dict = Field(description="User info")

class TokenResponse(SQLModel):
    """Response model containing only the token"""
    token: str

class UserRead(SQLModel):
    """Response model for returning user info"""
    user_id: str
    username: str
    nickname: str
    email: str
    created_at: datetime
    updated_at: Optional[datetime]
    is_valid: bool
    description: str
    avatar: str
    jwt_token: str