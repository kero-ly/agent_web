from typing import Callable, Optional, Set

from fastapi import Request
from fastapi.routing import APIRoute
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.responses import JSONResponse, Response

from ..database import engine
from sqlmodel import Session
from ..utils.jwt_utils import verify_token
from ..dao.user_dao import UserDAO

# Built-in path whitelist (no auth required), also supports decorator-marked exemptions
DEFAULT_PUBLIC_PATHS: Set[str] = {
    "/",  # Root path
    "/health",  # Health check
    "/docs", "/redoc", "/openapi.json", "/favicon.ico",
    
}


def public_endpoint(func: Callable) -> Callable:
    """Mark a route function as public (no JWT authentication required).

    The middleware will recognize this mark by matching APIRoute before route resolution.
    """
    setattr(func, "is_public", True)
    return func


class AuthMiddleware(BaseHTTPMiddleware):
    """Global authentication middleware: by default, all endpoints require JWT validation.
    - If the route is marked with @public_endpoint or hits the built-in whitelist, skip validation
    - After successful validation, inject context into request.state.user / request.state.token
    """

    def __init__(self, app):
        super().__init__(app)

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        path: str = request.url.path

        # Preflight requests or whitelisted paths are allowed directly
        if request.method == "OPTIONS" or self._is_public_path(path):
            return await call_next(request)

        # Identify whether it is marked by @public_endpoint by traversing routes
        if self._is_public_by_decorator(request):
            return await call_next(request)

        # Perform JWT authentication
        auth_header: Optional[str] = request.headers.get("Authorization")
        if not auth_header or not auth_header.lower().startswith("bearer "):
            return JSONResponse(status_code=401, content={"detail": "Missing or invalid authentication"})

        token = auth_header.split(" ", 1)[1].strip()
        if not token:
            return JSONResponse(status_code=401, content={"detail": "Token not provided"})

        # Signature and expiration check
        try:
            verify_token(token)
        except Exception:
            return JSONResponse(status_code=401, content={"detail": "Invalid or expired token"})

        # Query user by token
        try:
            with Session(engine) as session:
                user = UserDAO(session).get_by_token(token)
                if not user or not getattr(user, "is_valid", False):
                    return JSONResponse(status_code=401, content={"detail": "User does not exist or is disabled"})
                # Inject context
                request.state.user = user
                request.state.token = token
        except Exception:
            return JSONResponse(status_code=500, content={"detail": "Authentication service error"})

        return await call_next(request)

    @staticmethod
    def _is_public_path(path: str) -> bool:
        if path in DEFAULT_PUBLIC_PATHS:
            return True
        # Handle prefixes for /docs, /redoc static assets, etc.
        for prefix in ("/docs", "/redoc"):
            if path.startswith(prefix):
                return True
        return False

    def _is_public_by_decorator(self, request: Request) -> bool:
        path = request.url.path
        method = request.method
        for route in request.app.routes:
            if isinstance(route, APIRoute):
                if method not in route.methods:
                    continue
                # In FastAPI, APIRoute has path_regex available for matching
                if route.path_regex.match(path):
                    endpoint = route.endpoint
                    return getattr(endpoint, "is_public", False)
        return False