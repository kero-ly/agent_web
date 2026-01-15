from datetime import datetime, timedelta, timezone
from typing import Optional, Dict, Any
from jose import jwt, JWTError
from server.config.server_config_manager import get_config
from loguru import logger

# Default configuration (can be overridden by config center)
JWT_SECRET_KEY = get_config("JWT_SECRET_KEY", "dev-secret-change-me")
JWT_ALGORITHM = get_config("JWT_ALGORITHM", "HS256")
JWT_EXPIRE_MINUTES = get_config("JWT_EXPIRE_MINUTES", 60 * 24 * 7)  # Default 7 days


def create_access_token(data: Dict[str, Any], expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=JWT_EXPIRE_MINUTES))
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)
    return encoded_jwt


def verify_token(token: str) -> Dict[str, Any]:
    try:
        payload = jwt.decode(token, JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM])
        return payload
    except JWTError as e:
        raise ValueError(f"Token invalid: {str(e)}")


def get_token_subject(token: str, subject_key: str = "sub") -> str:
    payload = verify_token(token)
    # Try to obtain user identifier by multiple common keys for backward compatibility (sub/user_id/uid/id)
    sub = (
        payload.get(subject_key)
        or payload.get("user_id")
        or payload.get("uid")
        or payload.get("id")
    )
    logger.info(f"get_token_subject: resolved user_id={sub}")
    if not sub:
        raise ValueError("Token subject missing")
    return str(sub)