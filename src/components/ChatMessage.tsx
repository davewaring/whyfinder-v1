/**
 * ChatMessage Component
 * Renders a single chat message with markdown support
 */

import { memo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

export interface ChatMessageProps {
  id: string;
  sender: 'user' | 'coach';
  content: string;
  isStreaming?: boolean;
}

/**
 * Memoized chat message component to prevent unnecessary re-renders
 * during streaming updates to other messages.
 */
export const ChatMessage = memo(function ChatMessage({
  sender,
  content,
  isStreaming = false,
}: ChatMessageProps) {
  return (
    <div className={`chat-message ${sender}`}>
      <div className={`message-bubble ${isStreaming ? 'streaming' : ''}`}>
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        {isStreaming && <span className="typing-cursor">▋</span>}
      </div>
    </div>
  );
});

export default ChatMessage;
