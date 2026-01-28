/**
 * ChatInput Component
 * Textarea with send/stop button for chat messages
 */

import { memo, forwardRef, KeyboardEvent, ChangeEvent } from 'react';
import {
  IkigaiPhase,
  PhaseAnswerCounts,
  WHY_FINDER_TOTAL_EXCHANGES,
  MIN_ANSWERS_PER_PHASE,
  IKIGAI_PHASE_LABELS,
} from '../types';
import { LIMITS } from '../utils';

export interface ChatInputProps {
  inputText: string;
  isLoading: boolean;
  isStreaming: boolean;
  sessionMode: 'why_finder' | 'ikigai_builder' | 'decision_helper';
  currentPhase: string;
  currentIkigaiPhase: IkigaiPhase;
  whyFinderExchangeCount: number;
  phaseAnswerCounts: PhaseAnswerCounts;
  isIkigaiComplete: boolean;
  showSaveWhyPrompt: boolean;
  onInputChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  onKeyPress: (e: KeyboardEvent) => void;
}

function getInputPlaceholder(
  sessionMode: 'why_finder' | 'ikigai_builder' | 'decision_helper',
  currentIkigaiPhase: IkigaiPhase,
  whyFinderExchangeCount: number,
  phaseAnswerCounts: PhaseAnswerCounts
): string {
  switch (sessionMode) {
    case 'why_finder':
      return `Exchange ${whyFinderExchangeCount + 1}/${WHY_FINDER_TOTAL_EXCHANGES} - Share your thoughts...`;
    case 'ikigai_builder': {
      let count = 0;
      if (currentIkigaiPhase === 'phase1_love') count = phaseAnswerCounts.love;
      else if (currentIkigaiPhase === 'phase2_good_at') count = phaseAnswerCounts.goodAt;
      else if (currentIkigaiPhase === 'phase3_world') count = phaseAnswerCounts.worldNeeds;
      else if (currentIkigaiPhase === 'phase4_paid') count = phaseAnswerCounts.paidFor;
      return `${IKIGAI_PHASE_LABELS[currentIkigaiPhase]} (${count}/${MIN_ANSWERS_PER_PHASE}) - Share your answer...`;
    }
    case 'decision_helper':
      return 'What decision are you thinking through?';
    default:
      return 'Share your thoughts...';
  }
}

/**
 * ChatInput - Text input area with send/stop controls
 * Uses forwardRef to allow parent to focus the textarea
 */
export const ChatInput = memo(
  forwardRef<HTMLTextAreaElement, ChatInputProps>(function ChatInput(
    {
      inputText,
      isLoading,
      isStreaming,
      sessionMode,
      currentPhase,
      currentIkigaiPhase,
      whyFinderExchangeCount,
      phaseAnswerCounts,
      isIkigaiComplete,
      showSaveWhyPrompt,
      onInputChange,
      onSend,
      onStop,
      onKeyPress,
    },
    ref
  ) {
    const isWhyFinderComplete = sessionMode === 'why_finder' && currentPhase === 'completed';
    const shouldHideInput = (isWhyFinderComplete && !showSaveWhyPrompt) || isIkigaiComplete;

    if (shouldHideInput) {
      return (
        <div className="why-input">
          <div className="session-complete">
            <span>
              ✅ {sessionMode === 'why_finder' ? 'Why Discovery Complete!' : 'Ikigai Profile Ready!'}
            </span>
          </div>
        </div>
      );
    }

    const placeholder = getInputPlaceholder(
      sessionMode,
      currentIkigaiPhase,
      whyFinderExchangeCount,
      phaseAnswerCounts
    );

    const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
      onInputChange(e.target.value);
    };

    const charCount = inputText.length;
    const showCharCount = charCount > LIMITS.USER_MESSAGE_MAX * 0.8;

    return (
      <div className="why-input">
        <div className="input-wrapper">
          <textarea
            ref={ref}
            className="input-textarea"
            value={inputText}
            onChange={handleChange}
            onKeyPress={onKeyPress}
            placeholder={placeholder}
            disabled={isLoading || showSaveWhyPrompt}
            maxLength={LIMITS.USER_MESSAGE_MAX}
            rows={1}
          />
          {showCharCount && (
            <span className="char-count" style={{
              position: 'absolute',
              bottom: '4px',
              right: '8px',
              fontSize: '0.7rem',
              color: charCount >= LIMITS.USER_MESSAGE_MAX ? '#e53935' : '#999',
            }}>
              {charCount}/{LIMITS.USER_MESSAGE_MAX}
            </span>
          )}
        </div>

        {isStreaming ? (
          <button className="btn-stop" onClick={onStop}>
            ■
          </button>
        ) : (
          <button
            className="btn-send"
            onClick={onSend}
            disabled={!inputText.trim() || isLoading || showSaveWhyPrompt}
          >
            ➤
          </button>
        )}
      </div>
    );
  })
);

export default ChatInput;
