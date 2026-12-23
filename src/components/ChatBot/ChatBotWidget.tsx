import { useState } from 'react';
import { MessageSquare, X } from 'lucide-react';
import ChatBotWindow from './ChatBotWindow';
import styles from './ChatBotWidget.module.css';

const ChatBotWidget = () => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className={styles.ChatBotWidget}>
      <div className={`${styles.chatPopup} ${isOpen ? styles.open : styles.closed}`}>
        {isOpen && <ChatBotWindow />}
      </div>
      <button className={styles.chatToggleButton} onClick={() => setIsOpen((prev) => !prev)}>
        {isOpen ? <X size={26} /> : <MessageSquare size={26} />}
      </button>
    </div>
  );
};

export default ChatBotWidget;
