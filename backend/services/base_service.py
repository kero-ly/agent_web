from typing import Dict, Any
from sqlmodel import Session
from ..models.base import ResponseModel

class BaseService:
    """基础服务类"""
    
    def __init__(self, session: Session):
        self.session = session
    
    def success_response(self, data: Any = None, message: str = "操作成功") -> ResponseModel:
        """成功响应"""
        return ResponseModel(code=200, message=message, data=data)
    
    def error_response(self, code: int = 400, message: str = "操作失败", data: Any = None) -> ResponseModel:
        """错误响应"""
        return ResponseModel(code=code, message=message, data=data)
    
    def not_found_response(self, message: str = "资源不存在") -> ResponseModel:
        """资源不存在响应"""
        return ResponseModel(code=404, message=message)
    
    def conflict_response(self, message: str = "资源冲突") -> ResponseModel:
        """资源冲突响应"""
        return ResponseModel(code=409, message=message)
    
    def validation_error_response(self, message: str = "参数验证失败") -> ResponseModel:
        """参数验证失败响应"""
        return ResponseModel(code=422, message=message)