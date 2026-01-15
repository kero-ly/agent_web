#!/usr/bin/env python3
"""
DataPilot 后端服务启动脚本
"""

import uvicorn
import sys
import os

# 添加项目根目录到 Python 路径
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '../../')))

# 首先初始化统一日志系统
from loguru import logger
from server.database import create_db_and_tables
from server.config.server_config_manager import config

def start_server():
    """启动服务器"""
    # 获取配置
    server_config = config.settings.get('SERVER', {})
    
    # 创建数据库和表
    create_db_and_tables()
    
    # 从配置文件读取服务器参数，并设置默认值
    host = server_config.get('host', '0.0.0.0')
    port = server_config.get('port', 8000)
    workers = server_config.get('workers', 1)
    reload = server_config.get('reload', False)
    log_level = server_config.get('log_level', 'info')
    # 动态计算项目根目录作为默认app_dir
    default_app_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../'))
    app_dir = server_config.get('app_dir', default_app_dir)
    
    logger.info(f"服务器配置: host={host}, port={port}, workers={workers}, reload={reload}, log_level={log_level}")
    logger.info(f"统一日志系统已启用，日志文件: {config.settings.get('LOGGING', {}).get('file_path', 'N/A')}")
    
    # 启动FastAPI服务
    uvicorn.run(
        "server.main:app",
        host=host,
        port=port,
        workers=workers,
        reload=reload,
        log_level=log_level,
        app_dir=app_dir
    )

if __name__ == "__main__":
    logger.info("正在启动 DataPilot 后端服务...")
    start_server()