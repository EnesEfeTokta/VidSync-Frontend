import type { ChatBotMessage } from '../../types';
import styles from './ChatBotMessageBubble.module.css';

interface ChatBotMessageBubbleProps {
  message: ChatBotMessage;
}

const ChatBotMessageBubble = ({ message }: ChatBotMessageBubbleProps) => {
  const isUser = message.sender === 'user';
  const containerClass = isUser ? styles.user : styles.bot;

  return (
    <div className={`${styles.ChatBotMessageBubble} ${containerClass}`}>
      <div className={styles.bubble}>{message.text}</div>
    </div>
  );
};

export default ChatBotMessageBubble;
