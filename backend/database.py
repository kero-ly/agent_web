from sqlmodel import SQLModel, create_engine, Session
from sqlalchemy import text
import sys
import os
from loguru import logger

# 添加项目根目录到Python路径
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from server.config import get_config

# 导入所有模型以确保表能正确创建，请勿删除
from .models import User
from .models.conversation import Conversation, Message
from .models.rag import Rag, RagFile

# 数据库连接配置
DATABASE_URL = get_config("DATABASE_URL")

# 数据库引擎配置参数
engine_kwargs = {
    "echo": get_config("DATABASE.echo", False)
}

# PostgreSQL 连接参数配置
if DATABASE_URL and DATABASE_URL.startswith("postgresql://"):
    # 从配置文件获取数据库连接池参数
    engine_kwargs.update({
        "pool_size": get_config("DATABASE.pool_size", 10),
        "max_overflow": get_config("DATABASE.max_overflow", 20),
        "pool_timeout": get_config("DATABASE.pool_timeout", 30),
        "pool_pre_ping": get_config("DATABASE.pool_pre_ping", True),
        "pool_recycle": get_config("DATABASE.pool_recycle", 3600),
        "connect_args": {
            "connect_timeout": get_config("DATABASE.connect_args.connect_timeout", 10),
            "application_name": get_config("DATABASE.connect_args.application_name", "DataPilot"),
        }
    })
else:
    raise ValueError("只支持 PostgreSQL 数据库。请确保 DATABASE_URL 以 'postgresql://' 开头。")

# 创建数据库引擎
engine = create_engine(DATABASE_URL, **engine_kwargs)


def create_db_and_tables():
    """创建数据库和表"""
    try:
        SQLModel.metadata.create_all(engine)
    except Exception as e:
        logger.error(f"数据库表创建失败: {e}")
        raise


def get_session():
    """获取数据库会话"""
    with Session(engine) as session:
        yield session
