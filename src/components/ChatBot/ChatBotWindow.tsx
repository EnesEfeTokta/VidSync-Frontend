import React, { useState, useEffect, useRef } from 'react';
import type { ChatBotMessage } from '../../types';
import { useAuth } from '../../context/useAuth';
import { aiService } from '../../services/aiService';
import ChatBotMessageBubble from './ChatBotMessageBubble';
import ChatBotMessageInput from './ChatBotMessageInput';
import styles from './ChatBotWindow.module.css';

const initialMessage: ChatBotMessage[] = [
  { id: 1, text: 'Hello! I am VidSync AI Assistant. How can I help you?', sender: 'bot' }
];

const ChatBotWindow: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const [isSending, setIsSending] = useState(false);
  const [messages, setMessages] = useState<ChatBotMessage[]>(() => {
    try {
      const savedMessages = localStorage.getItem('chat_bot_messages');
      return savedMessages ? JSON.parse(savedMessages) : initialMessage;
    } catch (error) {
      console.error("An error occurred while loading bot messages:", error);
      return initialMessage;
    }
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    localStorage.setItem('chat_bot_messages', JSON.stringify(messages));
  }, [messages]);

  const handleSendMessage = async (text: string) => {
    if (!text.trim() || isSending) return;

    const newUserMessage: ChatBotMessage = {
      id: Date.now(),
      text,
      sender: 'user',
    };

    setMessages(prevMessages => [...prevMessages, newUserMessage]);

    if (!isAuthenticated) {
      setMessages(prevMessages => [
        ...prevMessages,
        {
          id: Date.now() + 1,
          text: 'Please sign in to chat with VidSync AI Assistant.',
          sender: 'bot',
        },
      ]);
      return;
    }

    setIsSending(true);
    try {
      const reply = await aiService.askChatbot(text);
      setMessages(prevMessages => [
        ...prevMessages,
        {
          id: Date.now() + 1,
          text: reply || 'I could not generate a response right now.',
          sender: 'bot',
        },
      ]);
    } catch (error) {
      console.error('AI Chatbot error:', error);
      setMessages(prevMessages => [
        ...prevMessages,
        {
          id: Date.now() + 1,
          text: 'AI Assistant is currently unavailable. Please try again shortly.',
          sender: 'bot',
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className={styles.ChatBotWindow}>
      <div className={styles.chatHeader}>
        VidSync AI Assistant
      </div>
      <div className={styles.messagesContainer}>
        {messages.map(message => (
          <ChatBotMessageBubble key={message.id} message={message} />
        ))}
        {isSending && (
          <ChatBotMessageBubble
            message={{ id: -1, text: 'Thinking...', sender: 'bot' }}
          />
        )}
        <div ref={messagesEndRef} />
      </div>
      <ChatBotMessageInput onSendMessage={handleSendMessage} />
    </div>
  );
};

export default ChatBotWindow;
