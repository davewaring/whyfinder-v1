/**
 * useWhyFinder Hook
 * Handles Why Finder session logic: message sending, phase tracking, strength extraction
 */

import { useCallback, useRef } from 'react';
import {
  ChatMessage,
  SessionData,
  SessionPhase,
  ModelInfo,
  generateId,
  WHY_FINDER_TOTAL_EXCHANGES,
} from '../types';
import { AIService } from '../services';
import { INITIAL_GREETING } from '../prompts';

/**
 * Strip trailing questions from completed Why statement
 */
export function stripTrailingQuestions(response: string): string {
  if (!response || !/YOUR WHY IS:/i.test(response)) return response;
  const lines = response.split('\n');
  const filtered = lines.filter((line, i) => {
    const trimmed = line.trim();
    if (i >= lines.length - 3 && trimmed.endsWith('?') && trimmed.length < 100) return false;
    return true;
  });
  return filtered.join('\n').trim();
}

/**
 * HARD ENFORCEMENT: Strip out any premature Why statement from model response.
 * If model tries to give Why before exchange 12, we remove it and keep only questions.
 */
export function enforceNoEarlyWhy(
  response: string,
  exchangeCount: number,
  totalExchanges: number
): { cleanedContent: string; hadPrematureWhy: boolean } {
  const hasWhyStatement =
    /YOUR WHY IS:?/i.test(response) ||
    /\*\*YOUR WHY[:\s]/i.test(response) ||
    /Your Why[:\s]/i.test(response);

  if (exchangeCount >= totalExchanges) {
    return { cleanedContent: response, hadPrematureWhy: false };
  }

  if (!hasWhyStatement) {
    return { cleanedContent: response, hadPrematureWhy: false };
  }

  console.warn(`PREMATURE WHY DETECTED at exchange ${exchangeCount}/${totalExchanges} - stripping`);

  const whyIndex = response.search(/\*?\*?YOUR WHY[:\s]/i);
  if (whyIndex > 0) {
    let cleaned = response.substring(0, whyIndex).trim();

    if (cleaned.length < 50) {
      cleaned =
        "I'm still learning about you. Tell me more about a time when you felt completely in your element - what were you doing and why did it matter to you?";
    }

    if (!cleaned.endsWith('?')) {
      cleaned += '\n\nWhat else would you like to share about this?';
    }

    return { cleanedContent: cleaned, hadPrematureWhy: true };
  }

  return {
    cleanedContent:
      "That's really interesting. Can you tell me more about a specific moment when you felt most alive and engaged? What were you doing?",
    hadPrematureWhy: true,
  };
}

export interface UseWhyFinderProps {
  aiService: AIService | null;
  selectedModel: ModelInfo | null;
  currentPhase: SessionPhase;
  sessionData: SessionData;
  messages: ChatMessage[];
  sessionMode: 'why_finder' | 'ikigai_builder' | 'decision_helper';
  whyFinderExchangeCount: number;
  whyFinderSessionId: string | null;
  onMessagesChange: (messages: ChatMessage[]) => void;
  onSessionDataChange: (data: SessionData) => void;
  onPhaseChange: (phase: SessionPhase) => void;
  onExchangeCountChange: (count: number) => void;
  onLoadingChange: (loading: boolean) => void;
  onStreamingChange: (streaming: boolean) => void;
  onShowSaveWhyPrompt: (show: boolean) => void;
  onError: (error: string) => void;
  onSendIkigaiMessage: (message: string) => void;
  onSendDecisionMessage: (message: string) => void;
}

export interface UseWhyFinderReturn {
  sendCoachMessage: (userMessage: string) => Promise<void>;
  stopGeneration: () => void;
  abortControllerRef: React.MutableRefObject<AbortController | null>;
}

/**
 * Hook for managing Why Finder session logic
 */
export function useWhyFinder({
  aiService,
  selectedModel,
  currentPhase,
  sessionData,
  messages,
  sessionMode,
  whyFinderExchangeCount,
  whyFinderSessionId,
  onMessagesChange,
  onSessionDataChange,
  onPhaseChange,
  onExchangeCountChange,
  onLoadingChange,
  onStreamingChange,
  onShowSaveWhyPrompt,
  onError,
  onSendIkigaiMessage,
  onSendDecisionMessage,
}: UseWhyFinderProps): UseWhyFinderReturn {
  const abortControllerRef = useRef<AbortController | null>(null);

  /**
   * Analyze user message and update phase based on exchange count
   */
  const analyzeAndUpdatePhase = useCallback(
    (userMessage: string, newSessionData: SessionData) => {
      let newPhase: SessionPhase = currentPhase;
      let updatedData = { ...newSessionData };

      if (userMessage.length > 30) {
        if (currentPhase === 'energy_map') {
          if (updatedData.energizers.length < 3) {
            updatedData.energizers = [...updatedData.energizers, userMessage.substring(0, 150)];
          } else if (updatedData.drainers.length < 3) {
            updatedData.drainers = [...updatedData.drainers, userMessage.substring(0, 150)];
          }
        }
        if (currentPhase === 'stories') {
          updatedData.stories = [...updatedData.stories, userMessage.substring(0, 200)];
        }
      }

      if (whyFinderExchangeCount <= 3) newPhase = 'intro';
      else if (whyFinderExchangeCount <= 6) newPhase = 'energy_map';
      else if (whyFinderExchangeCount <= 10) newPhase = 'stories';
      else newPhase = 'your_why';

      if (newPhase !== currentPhase) {
        onPhaseChange(newPhase);
      }
      if (JSON.stringify(updatedData) !== JSON.stringify(sessionData)) {
        onSessionDataChange(updatedData);
      }
    },
    [currentPhase, whyFinderExchangeCount, sessionData, onPhaseChange, onSessionDataChange]
  );

  /**
   * Extract strengths from user message in background
   */
  const extractAndSaveStrengths = useCallback(
    async (userMessage: string, phase: string) => {
      if (!aiService || !selectedModel) return;
      try {
        const strengths = await aiService.extractStrengths(userMessage, phase, selectedModel);
        if (strengths.length > 0) {
          onSessionDataChange({
            ...sessionData,
            candidateStrengths: [...sessionData.candidateStrengths, ...strengths],
          });
        }
      } catch (error) {
        console.error('Error extracting strengths:', error);
      }
    },
    [aiService, selectedModel, sessionData, onSessionDataChange]
  );

  /**
   * Send message to Why Finder coach
   */
  const sendCoachMessage = useCallback(
    async (userMessage: string) => {
      if (!aiService || !selectedModel) {
        onError('No model selected');
        return;
      }

      // Delegate to other modes if not in why_finder
      if (sessionMode === 'ikigai_builder') {
        onSendIkigaiMessage(userMessage);
        return;
      }
      if (sessionMode === 'decision_helper') {
        onSendDecisionMessage(userMessage);
        return;
      }

      const isSpecialCommand = userMessage === 'START_SESSION';
      let newExchangeCount = whyFinderExchangeCount;

      // Create user message object
      let userMsg: ChatMessage | null = null;
      if (!isSpecialCommand) {
        newExchangeCount = whyFinderExchangeCount + 1;
        userMsg = {
          id: generateId('msg'),
          sender: 'user',
          content: userMessage,
          timestamp: new Date().toISOString(),
          phase: currentPhase,
          mode: 'why_finder',
        };
      }

      const coachMsgId = generateId('msg');
      const coachMsg: ChatMessage = {
        id: coachMsgId,
        sender: 'coach',
        content: userMessage === 'START_SESSION' ? INITIAL_GREETING : '',
        timestamp: new Date().toISOString(),
        isStreaming: userMessage !== 'START_SESSION',
        phase: currentPhase,
        mode: 'why_finder',
      };

      // Build the FULL messages array INCLUDING the new user message
      const updatedMessages = userMsg ? [...messages, userMsg, coachMsg] : [...messages, coachMsg];

      onMessagesChange(updatedMessages);
      onExchangeCountChange(newExchangeCount);
      onLoadingChange(true);
      onStreamingChange(userMessage !== 'START_SESSION');

      if (userMessage === 'START_SESSION') {
        onLoadingChange(false);
        return;
      }

      abortControllerRef.current = new AbortController();

      try {
        // Build context excluding the streaming placeholder and current user message
        const contextMessages = updatedMessages.filter(
          (m) => m.id !== coachMsgId && (userMsg ? m.id !== userMsg.id : true)
        );
        const context = aiService.buildFullContext(contextMessages);

        // Extract strengths in background for relevant phases
        if ((currentPhase === 'stories' || currentPhase === 'energy_map') && userMessage.length > 50) {
          extractAndSaveStrengths(userMessage, currentPhase);
        }

        // Stream response from AI
        await aiService.sendToCoach(
          userMessage,
          currentPhase,
          sessionData,
          context,
          newExchangeCount,
          selectedModel,
          (chunk: string) => {
            onMessagesChange(
              updatedMessages.map((m) =>
                m.id === coachMsgId ? { ...m, content: m.content + chunk } : m
              )
            );
          },
          abortControllerRef.current,
          whyFinderSessionId || undefined
        );

        // Process the final response
        const finalMessages = [...updatedMessages];
        const coachMessageIndex = finalMessages.findIndex((m) => m.id === coachMsgId);

        if (coachMessageIndex === -1) {
          onLoadingChange(false);
          onStreamingChange(false);
          return;
        }

        const coachMessage = finalMessages[coachMessageIndex];

        // ENFORCE: Strip premature Why statements
        const { cleanedContent, hadPrematureWhy } = enforceNoEarlyWhy(
          coachMessage.content,
          newExchangeCount,
          WHY_FINDER_TOTAL_EXCHANGES
        );

        if (hadPrematureWhy) {
          console.warn(`Blocked premature Why at exchange ${newExchangeCount}`);
        }

        // HARD STOP: At exchange 12, FORCE COMPLETE
        const isExchange12 = newExchangeCount >= WHY_FINDER_TOTAL_EXCHANGES;
        const isComplete = isExchange12;

        console.log(`[WHY FINDER] Exchange ${newExchangeCount}: isComplete=${isComplete} (FORCED AT 12)`);

        let newSessionData = { ...sessionData };

        // Extract ALL sections from the final response
        if (isComplete) {
          // Extract SUMMARY OF WHAT I LEARNED
          const summaryMatch = cleanedContent.match(
            /SUMMARY OF WHAT I LEARNED:?([\s\S]*?)(?=THE PATTERNS|PATTERNS I SEE|YOUR WHY|$)/i
          );
          if (summaryMatch) {
            newSessionData.summary = summaryMatch[1].replace(/\*+/g, '').trim().substring(0, 1000);
          }

          // Extract PATTERNS I SEE
          const patternsMatch = cleanedContent.match(
            /(?:THE )?PATTERNS I SEE:?([\s\S]*?)(?=YOUR WHY|$)/i
          );
          if (patternsMatch) {
            newSessionData.patterns = patternsMatch[1].replace(/\*+/g, '').trim().substring(0, 1000);
          }

          // Extract YOUR WHY IS
          let whyMatch = cleanedContent.match(/YOUR WHY IS:?\s*\*?\*?\s*([^\n]+)/i);
          if (!whyMatch) {
            whyMatch = cleanedContent.match(/\*\*YOUR WHY[:\s]+\*?\*?\s*([^\n]+)/i);
          }
          if (whyMatch) {
            newSessionData.whyStatement = whyMatch[1].replace(/^\*+|\*+$/g, '').trim();
          }

          // Extract WHY THIS FITS YOU
          const explanationMatch = cleanedContent.match(
            /WHY THIS FITS YOU:?([\s\S]*?)(?=WHAT YOU LOVE|$)/i
          );
          if (explanationMatch) {
            newSessionData.whyExplanation = explanationMatch[1]
              .replace(/\*+/g, '')
              .trim()
              .substring(0, 1000);
          }

          // Extract WHAT YOU LOVE
          const loveMatch = cleanedContent.match(/WHAT YOU LOVE[^:]*:?([\s\S]*?)(?=WHAT YOU|$)/i);
          if (loveMatch) {
            const loveItems = loveMatch[1].match(/[•\-\*]\s*([^\n•\-\*]+)/g) || [];
            newSessionData.whatYouLove = loveItems
              .map((item) => item.replace(/^[•\-\*\s]+/, '').replace(/\*+/g, '').trim())
              .filter((item) => item.length > 3);
          }

          // Extract WHAT YOU'RE GOOD AT
          const goodAtMatch =
            cleanedContent.match(/WHAT YOU[''']?RE GOOD AT[^:]*:?([\s\S]*?)$/i) ||
            cleanedContent.match(/WHAT YOU ARE GOOD AT[^:]*:?([\s\S]*?)$/i) ||
            cleanedContent.match(/YOUR STRENGTHS[^:]*:?([\s\S]*?)$/i) ||
            cleanedContent.match(/GOOD AT[^:]*:?([\s\S]*?)$/i);
          if (goodAtMatch) {
            const goodAtItems = goodAtMatch[1].match(/[•\-\*]\s*([^\n•\-\*]+)/g) || [];
            newSessionData.whatYouAreGoodAt = goodAtItems
              .map((item) => item.replace(/^[•\-\*\s]+/, '').replace(/\*+/g, '').trim())
              .filter((item) => item.length > 3);
            console.log('[WHY FINDER] Found goodAt items:', newSessionData.whatYouAreGoodAt);
          }

          console.log('[WHY FINDER] Extracted data:', {
            summary: newSessionData.summary?.substring(0, 50) + '...',
            patterns: newSessionData.patterns?.substring(0, 50) + '...',
            whyStatement: newSessionData.whyStatement,
            whyExplanation: newSessionData.whyExplanation?.substring(0, 50) + '...',
            whatYouLove: newSessionData.whatYouLove,
            whatYouAreGoodAt: newSessionData.whatYouAreGoodAt,
          });
        }

        // Update messages with cleaned content
        const finalContent = isComplete
          ? stripTrailingQuestions(cleanedContent)
          : cleanedContent;

        finalMessages[coachMessageIndex] = {
          ...coachMessage,
          content: finalContent,
          isStreaming: false,
        };

        onMessagesChange(finalMessages);
        onSessionDataChange(newSessionData);

        if (isComplete) {
          onPhaseChange('completed');
          onShowSaveWhyPrompt(true);
        } else {
          analyzeAndUpdatePhase(userMessage, newSessionData);
        }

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
      currentPhase,
      sessionData,
      messages,
      sessionMode,
      whyFinderExchangeCount,
      whyFinderSessionId,
      onMessagesChange,
      onSessionDataChange,
      onPhaseChange,
      onExchangeCountChange,
      onLoadingChange,
      onStreamingChange,
      onShowSaveWhyPrompt,
      onError,
      onSendIkigaiMessage,
      onSendDecisionMessage,
      extractAndSaveStrengths,
      analyzeAndUpdatePhase,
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
    sendCoachMessage,
    stopGeneration,
    abortControllerRef,
  };
}

export default useWhyFinder;
