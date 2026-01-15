from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from loguru import logger

from server.config.server_config_manager import get_config
from .controllers import user_router
from .controllers.conversation_controller import router as conversation_router
from .controllers.rag_controller import router as rag_router
from server.database import create_db_and_tables

# 创建FastAPI应用实例
app = FastAPI(
    title="DataPilot",
    version="1.0.0"
)

# 配置CORS中间件
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # 在生产环境中应该设置具体的域名
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 配置静态文件路径
static_dir = get_config("SERVER.backend_static_dir", "/static")
app.mount("/static", StaticFiles(directory=static_dir), name="static")


# 注册路由
app.include_router(user_router)
app.include_router(conversation_router)
app.include_router(rag_router)

static_dir = get_config("SERVER.backend_static_dir", "/static")
app.mount("/static", StaticFiles(directory=static_dir), name="static")


# 基础健康检查接口
@app.get("/")
async def root():
    return {"message": "DataPilot API 正在运行中"}

@app.get("/health")
async def health_check():
    return {"status": "healthy", "service": "DataPilot API"}

@app.on_event("startup")
async def startup_event():
    """应用启动时执行"""
    create_db_and_tables()
    logger.info("数据库表创建完成")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
