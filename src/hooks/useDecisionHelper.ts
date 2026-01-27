/**
 * useDecisionHelper Hook
 * Handles Decision Helper session logic
 */

import { useCallback, useRef } from 'react';
import { ChatMessage, ModelInfo, IkigaiProfile, generateId } from '../types';
import { AIService } from '../services';
import { DECISION_HELPER_INTRO } from '../prompts';

export interface UseDecisionHelperProps {
  aiService: AIService | null;
  selectedModel: ModelInfo | null;
  selectedIkigaiProfileId: string | null;
  ikigaiProfiles: IkigaiProfile[];
  messages: ChatMessage[];
  onMessagesChange: (messages: ChatMessage[]) => void;
  onLoadingChange: (loading: boolean) => void;
  onStreamingChange: (streaming: boolean) => void;
  onError: (error: string) => void;
}

export interface UseDecisionHelperReturn {
  sendDecisionHelperMessage: (userMessage: string) => Promise<void>;
  stopGeneration: () => void;
}

/**
 * Hook for managing Decision Helper session logic
 */
export function useDecisionHelper({
  aiService,
  selectedModel,
  selectedIkigaiProfileId,
  ikigaiProfiles,
  messages,
  onMessagesChange,
  onLoadingChange,
  onStreamingChange,
  onError,
}: UseDecisionHelperProps): UseDecisionHelperReturn {
  const abortControllerRef = useRef<AbortController | null>(null);

  /**
   * Send message to Decision Helper
   */
  const sendDecisionHelperMessage = useCallback(
    async (userMessage: string) => {
      if (!aiService || !selectedModel) {
        onError('No model selected');
        return;
      }

      const profile = ikigaiProfiles.find((p) => p.id === selectedIkigaiProfileId);
      if (!profile) {
        onError('Could not load profile');
        return;
      }

      const isSpecialCommand = userMessage === 'START_DECISION_HELPER';

      // Add user message if not a special command
      let currentMessages = [...messages];
      if (!isSpecialCommand) {
        const userMsg: ChatMessage = {
          id: generateId('msg'),
          sender: 'user',
          content: userMessage,
          timestamp: new Date().toISOString(),
          mode: 'decision_helper',
        };
        currentMessages = [...currentMessages, userMsg];
      }

      // Create coach message placeholder
      const coachMsgId = generateId('msg');
      const coachMsg: ChatMessage = {
        id: coachMsgId,
        sender: 'coach',
        content: isSpecialCommand ? DECISION_HELPER_INTRO : '',
        timestamp: new Date().toISOString(),
        isStreaming: !isSpecialCommand,
        mode: 'decision_helper',
      };

      const updatedMessages = [...currentMessages, coachMsg];
      onMessagesChange(updatedMessages);
      onLoadingChange(true);
      onStreamingChange(!isSpecialCommand);

      if (isSpecialCommand) {
        onLoadingChange(false);
        return;
      }

      abortControllerRef.current = new AbortController();

      try {
        const context = aiService.buildFullContext(
          messages.filter((m) => m.mode === 'decision_helper')
        );

        await aiService.sendToDecisionHelper(
          userMessage,
          profile,
          context,
          selectedModel,
          (chunk: string) => {
            onMessagesChange(
              updatedMessages.map((m) =>
                m.id === coachMsgId ? { ...m, content: m.content + chunk } : m
              )
            );
          },
          abortControllerRef.current
        );

        onMessagesChange(
          updatedMessages.map((m) =>
            m.id === coachMsgId ? { ...m, isStreaming: false } : m
          )
        );
        onLoadingChange(false);
        onStreamingChange(false);
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') {
          onMessagesChange(
            updatedMessages.map((m) =>
              m.id === coachMsgId
                ? { ...m, isStreaming: false, content: m.content + ' [Stopped]' }
                : m
            )
          );
        } else {
          onError(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
        onLoadingChange(false);
        onStreamingChange(false);
      }
    },
    [
      aiService,
      selectedModel,
      selectedIkigaiProfileId,
      ikigaiProfiles,
      messages,
      onMessagesChange,
      onLoadingChange,
      onStreamingChange,
      onError,
    ]
  );

  /**
   * Stop current generation
   */
  const stopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  }, []);

  return {
    sendDecisionHelperMessage,
    stopGeneration,
  };
}

export default useDecisionHelper;
