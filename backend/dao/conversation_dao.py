from sqlmodel import Session, select, func, desc
from typing import List, Optional, Tuple
from datetime import datetime
import uuid

from .base_dao import BaseDAO
from ..models.conversation import Conversation, Message, SpeakerType, MessageCreate, MessageUpdate

class ConversationDAO(BaseDAO[Conversation]):
    """会话数据访问对象"""
    
    def __init__(self, session: Session):
        super().__init__(Conversation, session)
    
    def get_by_conversation_id(self, conversation_id: str) -> Optional[Conversation]:
        """根据conversation_id获取会话"""
        query = select(Conversation).where(
            Conversation.conversation_id == conversation_id,
            Conversation.is_valid == True,
            Conversation.deleted_at.is_(None)
        )
        return self.session.exec(query).first()

    def get_by_conversation_id_and_user_id(self, conversation_id: str, user_id: str) -> Optional[Conversation]:
        """根据conversation_id获取会话"""
        query = select(Conversation).where(
            Conversation.conversation_id == conversation_id,
            Conversation.user_id == user_id,
            Conversation.is_valid == True,
            Conversation.deleted_at.is_(None)
        )
        return self.session.exec(query).first()

    def update_conversation_by_conversation_id_and_user_id(self, conversation_id: str, user_id: str, title: Optional[str] = None) -> Optional[Conversation]:
        """根据conversation_id更新会话信息"""
        conversation = self.get_by_conversation_id_and_user_id(conversation_id, user_id)
        if not conversation:
            return None
        
        if title is not None:
            conversation.title = title
        
        conversation.updated_at = datetime.now()
        
        self.session.add(conversation)
        self.session.commit()
        self.session.refresh(conversation)
        
        return conversation
    
    def create_conversation(self, title: str, user_id: str) -> Conversation:
        """创建新会话"""
        now = datetime.now()
        conversation = Conversation(
            title=title,
            user_id=user_id,
            updated_at=now
        )
        return self.create(conversation)
    
    def get_conversations_by_user(
        self, 
        user_id: str, 
        page: int = 1, 
        size: int = 10,
        valid_only: bool = True
    ) -> Tuple[List[Conversation], int]:
        """获取用户的会话列表"""
        query = select(Conversation).where(Conversation.user_id == user_id)
        
        if valid_only:
            query = query.where(Conversation.is_valid == True, Conversation.deleted_at.is_(None))
        
        # 按更新时间倒序排列
        query = query.order_by(desc(Conversation.updated_at), desc(Conversation.created_at))
        
        # 获取总数
        count_query = select(func.count(Conversation.conversation_id)).where(Conversation.user_id == user_id)
        if valid_only:
            count_query = count_query.where(Conversation.is_valid == True, Conversation.deleted_at.is_(None))
        total = self.session.exec(count_query).one()
        
        # 分页查询
        offset = (page - 1) * size
        conversations = self.session.exec(query.offset(offset).limit(size)).all()
        
        return conversations, total
    
    def get_conversation_with_messages(self, conversation_id: str, user_id: str) -> Optional[Conversation]:
        """获取包含消息的会话详情"""
        query = select(Conversation).where(
            Conversation.conversation_id == conversation_id,
            Conversation.user_id == user_id,
            Conversation.is_valid == True,
            Conversation.deleted_at.is_(None)
        )
        conversation = self.session.exec(query).first()
        
        if conversation:
            # 预加载消息
            messages_query = select(Message).where(
                Message.conversation_id == conversation_id,
                Message.is_valid == True,
                Message.deleted_at.is_(None)
            ).order_by(Message.index, Message.created_at)
            conversation.messages = list(self.session.exec(messages_query).all())
        
        return conversation
    
    def update_conversation_timestamp(self, conversation_id: str, latest_message_id: Optional[str] = None) -> None:
        """更新会话的最后更新时间和最新消息ID"""
        query = select(Conversation).where(Conversation.conversation_id == conversation_id)
        conversation = self.session.exec(query).first()
        if conversation:
            conversation.updated_at = datetime.now()
            if latest_message_id:
                conversation.latest_message_id = latest_message_id
            self.session.add(conversation)
            self.session.commit()
            self.session.refresh(conversation)
    
    def soft_delete_conversation_and_messages(self, conversation_id: str, user_id: str) -> bool:
        """软删除会话"""
        try:
            query = select(Conversation).where(
                Conversation.conversation_id == conversation_id,
                Conversation.user_id == user_id,
                Conversation.is_valid == True,
                Conversation.deleted_at.is_(None)
            )
            conversation = self.session.exec(query).first()
            if not conversation:
                return False
            
            # 软删除会话
            now = datetime.now()
            conversation.is_valid = False
            conversation.deleted_at = now
            conversation.updated_at = now
            self.session.add(conversation)
            
            # 同时软删除该会话下的所有消息
            messages_query = select(Message).where(
                Message.conversation_id == conversation_id,
                Message.is_valid == True,
                Message.deleted_at.is_(None)
            )
            messages = self.session.exec(messages_query).all()
            
            for message in messages:
                message.is_valid = False
                message.deleted_at = now
                message.updated_at = now
                self.session.add(message)
            
            self.session.commit()
            return True
            
        except Exception:
            self.session.rollback()
            return False

    def permanently_delete_conversation(self, conversation_id: str) -> bool:
        """永久删除会话"""
        query = select(Conversation).where(Conversation.conversation_id == conversation_id)
        conversation = self.session.exec(query).first()
        if conversation:
            self.session.delete(conversation)
            self.session.commit()
            return True
        return False

class MessageDAO(BaseDAO[Message]):
    """消息数据访问对象"""
    
    def __init__(self, session: Session):
        super().__init__(Message, session)
    
    def create_message(
        self, 
        conversation_id: str, 
        content: str, 
        speaker_type: SpeakerType,
        speaker: str
    ) -> Message:
        """创建新消息"""
        # 获取当前会话中的消息数量作为index
        index = self.get_next_message_index(conversation_id)
        
        # 生成message_id
        message_id = f"{conversation_id}_{index}"
        
        now = datetime.now()
        message = Message(
            message_id=message_id,
            conversation_id=conversation_id,
            index=index,
            content=content,
            speaker_type=speaker_type,
            speaker=speaker,
            updated_at=now
        )
        return self.create(message)
    
    def get_next_message_index(self, conversation_id: str) -> int:
        """获取会话中下一个消息的索引"""
        query = select(func.count(Message.message_id)).where(
            Message.conversation_id == conversation_id,
            Message.is_valid == True,
            Message.deleted_at.is_(None)
        )
        return self.session.exec(query).one()
    
    def get_messages_by_conversation(
        self, 
        conversation_id: str, 
        limit: Optional[int] = None
    ) -> List[Message]:
        """获取会话的消息列表"""
        query = select(Message).where(
            Message.conversation_id == conversation_id,
            Message.is_valid == True,
            Message.deleted_at.is_(None)
        ).order_by(Message.index, Message.created_at)
        
        if limit:
            query = query.limit(limit)
        
        return list(self.session.exec(query).all())
    
    def get_latest_messages(
        self, 
        conversation_id: str, 
        limit: int = 10
    ) -> List[Message]:
        """获取会话的最新消息"""
        query = (
            select(Message)
            .where(
                Message.conversation_id == conversation_id,
                Message.is_valid == True,
                Message.deleted_at.is_(None)
            )
            .order_by(desc(Message.index), desc(Message.created_at))
            .limit(limit)
        )
        messages = list(self.session.exec(query).all())
        return list(reversed(messages))  # 按索引正序返回
    
    def count_messages_in_conversation(self, conversation_id: str) -> int:
        """统计会话中的消息数量"""
        query = select(func.count(Message.message_id)).where(
            Message.conversation_id == conversation_id,
            Message.is_valid == True,
            Message.deleted_at.is_(None)
        )
        return self.session.exec(query).one()
    
    def add_message(self, message_data: MessageCreate) -> Message:
        """添加新消息（别名方法）"""
        # 验证会话是否存在
        conversation_query = select(Conversation).where(
            Conversation.conversation_id == message_data.conversation_id,
            Conversation.is_valid == True,
            Conversation.deleted_at.is_(None)
        )
        conversation = self.session.exec(conversation_query).first()
        if not conversation:
            raise ValueError(f"Conversation with id {message_data.conversation_id} does not exist")
        
        return self.create_message(
            conversation_id=message_data.conversation_id,
            content=message_data.content,
            speaker_type=message_data.speaker_type,
            speaker=message_data.speaker
        )
    
    def get_message_by_id(self, message_id: str) -> Optional[Message]:
        """根据消息ID获取消息"""
        query = select(Message).where(
            Message.message_id == message_id,
            Message.is_valid == True,
            Message.deleted_at.is_(None)
        )
        return self.session.exec(query).first()
    
    def get_messages_by_conversation_id(
        self, 
        conversation_id: str, 
        limit: Optional[int] = None
    ) -> List[Message]:
        """根据会话ID获取消息列表（别名方法）"""
        return self.get_messages_by_conversation(conversation_id, limit)
    
    def update_message(self, message_id: str, update_data: MessageUpdate) -> Optional[Message]:
        """更新消息"""
        query = select(Message).where(Message.message_id == message_id)
        message = self.session.exec(query).first()
        
        if not message:
            return None
        
        # 更新字段
        if update_data.content is not None:
            message.content = update_data.content
        if update_data.speaker_type is not None:
            message.speaker_type = update_data.speaker_type
        if update_data.speaker is not None:
            message.speaker = update_data.speaker
        
        message.updated_at = datetime.now()
        
        self.session.add(message)
        self.session.commit()
        self.session.refresh(message)
        return message
    
    def soft_delete_message(self, message_id: str) -> bool:
        """软删除消息"""
        query = select(Message).where(Message.message_id == message_id)
        message = self.session.exec(query).first()
        
        if not message:
            return False
        
        message.is_valid = False
        message.deleted_at = datetime.now()
        message.updated_at = datetime.now()
        
        self.session.add(message)
        self.session.commit()
        return True
    
    def permanently_delete_message(self, message_id: str) -> bool:
        """永久删除消息"""
        query = select(Message).where(Message.message_id == message_id)
        message = self.session.exec(query).first()
        
        if not message:
            return False
        
        self.session.delete(message)
        self.session.commit()
        return True
    
    def get_latest_message_index(self, conversation_id: str) -> int:
        """获取会话中最新消息的索引"""
        query = select(func.max(Message.index)).where(
            Message.conversation_id == conversation_id,
            Message.is_valid == True,
            Message.deleted_at.is_(None)
        )
        result = self.session.exec(query).first()
        return result if result is not None else -1
    
    def update_conversation_by_conversation_id(self, conversation_id: str, title: Optional[str] = None) -> Optional[Conversation]:
        """根据conversation_id更新会话信息"""
        conversation = self.get_by_conversation_id(conversation_id)
        if not conversation:
            return None
        
        if title is not None:
            conversation.title = title
        
        conversation.updated_at = datetime.now()
        
        self.session.add(conversation)
        self.session.commit()
        self.session.refresh(conversation)
        
        return conversation