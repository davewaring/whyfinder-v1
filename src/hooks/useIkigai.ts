/**
 * useIkigai Hook
 * Handles Ikigai Builder session logic: 4-phase conversation, phase transitions, overlap computation
 */

import { useCallback, useRef } from 'react';
import {
  ChatMessage,
  ModelInfo,
  IkigaiPhase,
  PhaseStorageData,
  PhaseAnswerCounts,
  AutoFilledPhases,
  WhyProfile,
  generateId,
  MIN_ANSWERS_PER_PHASE,
  hasEnoughAnswers,
} from '../types';
import { AIService } from '../services';
import {
  IKIGAI_PHASE1_INTRO,
  IKIGAI_PHASE2_INTRO,
  IKIGAI_PHASE3_INTRO,
  IKIGAI_PHASE4_INTRO,
  IKIGAI_COMPLETE_MESSAGE,
} from '../prompts';

// Minimum message length to count as a meaningful answer
const MIN_ANSWER_LENGTH = 15;

export interface UseIkigaiProps {
  aiService: AIService | null;
  selectedModel: ModelInfo | null;
  currentIkigaiPhase: IkigaiPhase;
  phaseStorage: PhaseStorageData;
  phaseAnswerCounts: PhaseAnswerCounts;
  autoFilledPhases: AutoFilledPhases;
  selectedWhyProfileId: string | null;
  whyProfiles: WhyProfile[];
  messages: ChatMessage[];
  isLoading: boolean;
  sessionMode: 'why_finder' | 'ikigai_builder' | 'decision_helper';
  onMessagesChange: (messages: ChatMessage[]) => void;
  onPhaseStorageChange: (storage: PhaseStorageData) => void;
  onPhaseChange: (phase: IkigaiPhase) => void;
  onAnswerCountsChange: (counts: PhaseAnswerCounts) => void;
  onAutoFilledChange: (autoFilled: AutoFilledPhases) => void;
  onLoadingChange: (loading: boolean) => void;
  onStreamingChange: (streaming: boolean) => void;
  onIkigaiCompleteChange: (complete: boolean) => void;
  onError: (error: string) => void;
}

export interface UseIkigaiReturn {
  sendIkigaiBuilderMessage: (userMessage: string) => Promise<void>;
  stopGeneration: () => void;
  generateIkigaiSummary: (storage: PhaseStorageData) => string;
}

/**
 * Get introduction message for a given Ikigai phase
 */
function getIkigaiPhaseIntroMessage(phase: IkigaiPhase): string {
  switch (phase) {
    case 'phase1_love':
      return IKIGAI_PHASE1_INTRO;
    case 'phase2_good_at':
      return IKIGAI_PHASE2_INTRO;
    case 'phase3_world':
      return IKIGAI_PHASE3_INTRO;
    case 'phase4_paid':
      return IKIGAI_PHASE4_INTRO;
    case 'complete':
      return IKIGAI_COMPLETE_MESSAGE;
    default:
      return '';
  }
}

/**
 * Hook for managing Ikigai Builder session logic
 */
export function useIkigai({
  aiService,
  selectedModel,
  currentIkigaiPhase,
  phaseStorage,
  phaseAnswerCounts,
  autoFilledPhases,
  selectedWhyProfileId,
  whyProfiles,
  messages,
  isLoading,
  sessionMode,
  onMessagesChange,
  onPhaseStorageChange,
  onPhaseChange,
  onAnswerCountsChange,
  onAutoFilledChange,
  onLoadingChange,
  onStreamingChange,
  onIkigaiCompleteChange,
  onError,
}: UseIkigaiProps): UseIkigaiReturn {
  const abortControllerRef = useRef<AbortController | null>(null);

  /**
   * Save current phase data to temp state
   */
  const saveTempState = useCallback(
    async (storage: PhaseStorageData, currentMessages?: ChatMessage[]) => {
      if (!aiService) return;

      try {
        await aiService.saveTempState({
          sessionMode,
          currentIkigaiPhase,
          phaseStorage: storage,
          messages: currentMessages || messages,
          autoFilledPhases,
          phaseAnswerCounts,
          selectedWhyProfileId,
          lastUpdated: new Date().toISOString(),
        });
        console.log('Temp state saved successfully');
      } catch (error) {
        console.error('Error saving temp state:', error);
      }
    },
    [
      aiService,
      sessionMode,
      currentIkigaiPhase,
      messages,
      autoFilledPhases,
      phaseAnswerCounts,
      selectedWhyProfileId,
    ]
  );


  /**
   * Generate Ikigai summary from storage
   */
  const generateIkigaiSummary = useCallback((storage: PhaseStorageData): string => {
    const love = storage.phase1?.love.bullets || [];
    const goodAt = storage.phase2?.goodAt.bullets || [];
    const worldNeeds = storage.phase3?.worldNeeds.bullets || [];
    const paidFor = storage.phase4?.paidFor.bullets || [];
    const overlaps = storage.overlaps;

    return `---

**What You Love:** ${love.map((b) => `• ${b}`).join('\n')}

**What You're Good At:** ${goodAt.map((b) => `• ${b}`).join('\n')}

**What the World Needs:** ${worldNeeds.map((b) => `• ${b}`).join('\n')}

**What You Can Be Paid For:** ${paidFor.map((b) => `• ${b}`).join('\n')}

---

**Your Ikigai Overlaps:**
🔥 **Passion**: ${overlaps?.passion.summary || '...'}
🌍 **Mission**: ${overlaps?.mission.summary || '...'}
💼 **Profession**: ${overlaps?.profession.summary || '...'}
🎯 **Vocation**: ${overlaps?.vocation.summary || '...'}`;
  }, []);

  /**
   * Compute overlaps and show completion
   */
  const computeAndShowOverlaps = useCallback(
    async (storageWithPhase4: PhaseStorageData) => {
      if (!aiService || !selectedModel) {
        onError('No model available to compute overlaps');
        onLoadingChange(false);
        return;
      }

      const whyProfile = selectedWhyProfileId
        ? whyProfiles.find((p) => p.id === selectedWhyProfileId)
        : null;

      const love =
        storageWithPhase4.phase1?.love.bullets ||
        (autoFilledPhases.phase1_love && whyProfile ? whyProfile.whatYouLove : []);
      const goodAt =
        storageWithPhase4.phase2?.goodAt.bullets ||
        (autoFilledPhases.phase2_good_at && whyProfile ? whyProfile.whatYouAreGoodAt : []);
      const worldNeeds = storageWithPhase4.phase3?.worldNeeds.bullets || [];
      const paidFor = storageWithPhase4.phase4?.paidFor.bullets || [];
      const whyStatement = whyProfile?.whyStatement || '';

      try {
        const overlaps = await aiService.computeOverlaps(
          whyStatement,
          love,
          goodAt,
          worldNeeds,
          paidFor,
          selectedModel
        );

        if (overlaps) {
          const finalStorage: PhaseStorageData = { ...storageWithPhase4, overlaps };

          await saveTempState(finalStorage);

          onPhaseStorageChange(finalStorage);
          onPhaseChange('complete');
          onIkigaiCompleteChange(true);
          onMessagesChange([]);
          onLoadingChange(false);

          // Add completion message
          const completeMsg: ChatMessage = {
            id: generateId('msg'),
            sender: 'coach',
            content: IKIGAI_COMPLETE_MESSAGE + '\n\n' + generateIkigaiSummary(finalStorage),
            timestamp: new Date().toISOString(),
            phase: 'complete',
            mode: 'ikigai_builder',
          };
          onMessagesChange([completeMsg]);
        } else {
          console.error('computeOverlaps returned null');
          onError('Failed to compute Ikigai overlaps. Please try saving again.');
          onIkigaiCompleteChange(true);
          onPhaseChange('complete');
          onLoadingChange(false);

          // Create fallback overlaps
          const fallbackOverlaps = {
            passion: { bullets: [], summary: 'Could not compute - please add manually' },
            mission: { bullets: [], summary: 'Could not compute - please add manually' },
            profession: { bullets: [], summary: 'Could not compute - please add manually' },
            vocation: { bullets: [], summary: 'Could not compute - please add manually' },
            computedAt: new Date().toISOString(),
          };
          const finalStorage: PhaseStorageData = {
            ...storageWithPhase4,
            overlaps: fallbackOverlaps,
          };
          onPhaseStorageChange(finalStorage);
        }
      } catch (error) {
        console.error('Error computing overlaps:', error);
        onError('Failed to compute overlaps. You can still save your profile.');
        onLoadingChange(false);
      }
    },
    [
      aiService,
      selectedModel,
      selectedWhyProfileId,
      whyProfiles,
      autoFilledPhases,
      onMessagesChange,
      onPhaseStorageChange,
      onPhaseChange,
      onIkigaiCompleteChange,
      onLoadingChange,
      onError,
      saveTempState,
      generateIkigaiSummary,
    ]
  );

  /**
   * Transition to next Ikigai phase
   */
  const transitionToNextPhase = useCallback(
    (nextPhase: IkigaiPhase, newStorage: PhaseStorageData) => {
      onPhaseStorageChange(newStorage);
      onPhaseChange(nextPhase);
      // Clear Ikigai messages when transitioning
      onMessagesChange(messages.filter((m) => m.mode !== 'ikigai_builder'));
      onLoadingChange(false);

      // Send phase start message after state update
      setTimeout(() => {
        const phaseIntro = getIkigaiPhaseIntroMessage(nextPhase);
        const introMsg: ChatMessage = {
          id: generateId('msg'),
          sender: 'coach',
          content: phaseIntro,
          timestamp: new Date().toISOString(),
          phase: nextPhase,
          mode: 'ikigai_builder',
        };
        onMessagesChange([introMsg]);
      }, 100);
    },
    [messages, onMessagesChange, onPhaseStorageChange, onPhaseChange, onLoadingChange]
  );

  /**
   * Check if current phase is complete and handle transition
   */
  const checkAndCompletePhase = useCallback(async () => {
    if (!aiService || !selectedModel) return;

    const phaseMessages = messages.filter(
      (m) => m.mode === 'ikigai_builder' && m.phase === currentIkigaiPhase
    );
    const whyProfile = selectedWhyProfileId
      ? whyProfiles.find((p) => p.id === selectedWhyProfileId)
      : null;

    onLoadingChange(true);

    try {
      const summaryRaw = await aiService.summarizePhase(
        currentIkigaiPhase,
        phaseMessages,
        selectedModel
      );
      // Type assertion for phase summary data from AI
      const summary = summaryRaw as {
        love?: { bullets?: string[]; quotes?: string[]; summary?: string };
        good_at?: { bullets?: string[]; quotes?: string[]; summary?: string };
        world_needs?: { bullets?: string[]; quotes?: string[]; who_to_help?: string[]; summary?: string };
        paid_for?: { current?: string[]; potential?: string[]; constraints?: string[]; quotes?: string[]; summary?: string };
        key_insights?: string[];
        context_summary?: string;
      };
      let newStorage = { ...phaseStorage, whyProfileId: selectedWhyProfileId || undefined };

      if (currentIkigaiPhase === 'phase1_love') {
        newStorage.phase1 = {
          fullConversation: phaseMessages,
          love: {
            bullets: summary.love?.bullets || [],
            quotes: summary.love?.quotes || [],
            summary: summary.love?.summary || '',
          },
          keyInsights: summary.key_insights || [],
          contextSummary: summary.context_summary || '',
          completedAt: new Date().toISOString(),
          exchangeCount: phaseMessages.filter((m) => m.sender === 'user').length,
          autoFilled: false,
        };

        // Check if Phase 2 can be auto-filled from Why Profile
        const canAutoFillPhase2 =
          whyProfile && whyProfile.whatYouAreGoodAt.length >= MIN_ANSWERS_PER_PHASE;

        if (canAutoFillPhase2 && whyProfile) {
          newStorage.phase2 = {
            fullConversation: [],
            goodAt: {
              bullets: whyProfile.whatYouAreGoodAt,
              quotes: [],
              summary: `Auto-filled from Why Profile: ${whyProfile.name}`,
            },
            keyInsights: [],
            contextSummary: '',
            completedAt: new Date().toISOString(),
            exchangeCount: 0,
            autoFilled: true,
          };

          onAutoFilledChange({ ...autoFilledPhases, phase2_good_at: true });
          onAnswerCountsChange({
            ...phaseAnswerCounts,
            goodAt: whyProfile.whatYouAreGoodAt.length,
          });

          await saveTempState(newStorage);
          transitionToNextPhase('phase3_world', newStorage);
        } else {
          await saveTempState(newStorage);
          transitionToNextPhase('phase2_good_at', newStorage);
        }
      } else if (currentIkigaiPhase === 'phase2_good_at') {
        newStorage.phase2 = {
          fullConversation: phaseMessages,
          goodAt: {
            bullets: summary.good_at?.bullets || [],
            quotes: summary.good_at?.quotes || [],
            summary: summary.good_at?.summary || '',
          },
          keyInsights: summary.key_insights || [],
          contextSummary: summary.context_summary || '',
          completedAt: new Date().toISOString(),
          exchangeCount: phaseMessages.filter((m) => m.sender === 'user').length,
          autoFilled: false,
        };
        await saveTempState(newStorage);
        transitionToNextPhase('phase3_world', newStorage);
      } else if (currentIkigaiPhase === 'phase3_world') {
        newStorage.phase3 = {
          fullConversation: phaseMessages,
          worldNeeds: {
            bullets: summary.world_needs?.bullets || [],
            quotes: summary.world_needs?.quotes || [],
            summary: summary.world_needs?.summary || '',
            whoToHelp: summary.world_needs?.who_to_help || [],
          },
          keyInsights: summary.key_insights || [],
          contextSummary: summary.context_summary || '',
          completedAt: new Date().toISOString(),
          exchangeCount: phaseMessages.filter((m) => m.sender === 'user').length,
        };
        await saveTempState(newStorage);
        transitionToNextPhase('phase4_paid', newStorage);
      } else if (currentIkigaiPhase === 'phase4_paid') {
        newStorage.phase4 = {
          fullConversation: phaseMessages,
          paidFor: {
            bullets: [
              ...(summary.paid_for?.current || []),
              ...(summary.paid_for?.potential || []),
            ],
            quotes: summary.paid_for?.quotes || [],
            summary: summary.paid_for?.summary || '',
            currentPaths: summary.paid_for?.current || [],
            potentialPaths: summary.paid_for?.potential || [],
            constraints: summary.paid_for?.constraints || [],
          },
          keyInsights: summary.key_insights || [],
          contextSummary: summary.context_summary || '',
          completedAt: new Date().toISOString(),
          exchangeCount: phaseMessages.filter((m) => m.sender === 'user').length,
        };
        await saveTempState(newStorage);
        await computeAndShowOverlaps(newStorage);
      }
    } catch (error) {
      console.error('Error completing phase:', error);
      onError('Error saving phase data. Please continue.');
      onLoadingChange(false);
    }
  }, [
    aiService,
    selectedModel,
    currentIkigaiPhase,
    messages,
    phaseStorage,
    phaseAnswerCounts,
    autoFilledPhases,
    selectedWhyProfileId,
    whyProfiles,
    onAnswerCountsChange,
    onAutoFilledChange,
    onLoadingChange,
    onError,
    saveTempState,
    transitionToNextPhase,
    computeAndShowOverlaps,
  ]);

  /**
   * Update phase answer count
   */
  const updatePhaseAnswerCount = useCallback(
    (userMessage: string) => {
      const trimmedMessage = userMessage.trim().toLowerCase();
      const fillerResponses = [
        'ok',
        'okay',
        'yes',
        'no',
        'maybe',
        'sure',
        'i guess',
        'i think so',
        'not sure',
        'idk',
      ];

      const isMeaningful =
        trimmedMessage.length >= MIN_ANSWER_LENGTH &&
        !fillerResponses.includes(trimmedMessage);

      if (!isMeaningful) {
        console.log(`Answer too short or filler: "${userMessage}" - not counting`);
        return;
      }

      let newCounts = { ...phaseAnswerCounts };

      switch (currentIkigaiPhase) {
        case 'phase1_love':
          newCounts.love++;
          break;
        case 'phase2_good_at':
          newCounts.goodAt++;
          break;
        case 'phase3_world':
          newCounts.worldNeeds++;
          break;
        case 'phase4_paid':
          newCounts.paidFor++;
          break;
      }

      console.log(`Phase ${currentIkigaiPhase} answer count: ${JSON.stringify(newCounts)}`);

      onAnswerCountsChange(newCounts);

      if (hasEnoughAnswers(newCounts, currentIkigaiPhase)) {
        checkAndCompletePhase();
      }
    },
    [currentIkigaiPhase, phaseAnswerCounts, onAnswerCountsChange, checkAndCompletePhase]
  );

  /**
   * Send message to Ikigai Builder
   */
  const sendIkigaiBuilderMessage = useCallback(
    async (userMessage: string) => {
      // PREVENT RAPID CLICKS
      if (isLoading) {
        console.log('[IKIGAI] Already loading, ignoring message');
        return;
      }

      if (!aiService || !selectedModel) {
        onError('No model selected');
        return;
      }

      const isPhaseStart = userMessage.startsWith('START_PHASE_');

      if (isPhaseStart) {
        const phaseIntro = getIkigaiPhaseIntroMessage(currentIkigaiPhase);
        const introMsg: ChatMessage = {
          id: generateId('msg'),
          sender: 'coach',
          content: phaseIntro,
          timestamp: new Date().toISOString(),
          phase: currentIkigaiPhase,
          mode: 'ikigai_builder',
        };
        onMessagesChange([...messages, introMsg]);
        return;
      }

      // Create user message
      const userMsg: ChatMessage = {
        id: generateId('msg'),
        sender: 'user',
        content: userMessage,
        timestamp: new Date().toISOString(),
        phase: currentIkigaiPhase,
        mode: 'ikigai_builder',
      };

      // Check if this answer will complete the phase
      const trimmedMessage = userMessage.trim().toLowerCase();
      const fillerResponses = [
        'ok',
        'okay',
        'yes',
        'no',
        'maybe',
        'sure',
        'i guess',
        'i think so',
        'not sure',
        'idk',
      ];
      const isMeaningful =
        trimmedMessage.length >= MIN_ANSWER_LENGTH &&
        !fillerResponses.includes(trimmedMessage);

      let currentCount = 0;
      switch (currentIkigaiPhase) {
        case 'phase1_love':
          currentCount = phaseAnswerCounts.love;
          break;
        case 'phase2_good_at':
          currentCount = phaseAnswerCounts.goodAt;
          break;
        case 'phase3_world':
          currentCount = phaseAnswerCounts.worldNeeds;
          break;
        case 'phase4_paid':
          currentCount = phaseAnswerCounts.paidFor;
          break;
      }
      const willCompletePhase = isMeaningful && currentCount + 1 >= MIN_ANSWERS_PER_PHASE;

      console.log(
        `[IKIGAI] Phase ${currentIkigaiPhase}: count=${currentCount}, willComplete=${willCompletePhase}`
      );

      // If this will complete the phase, skip coach call and move on
      if (willCompletePhase) {
        console.log(
          `[IKIGAI] *** Phase ${currentIkigaiPhase} complete with 3rd answer - skipping coach, moving to next phase ***`
        );

        const processingMsg: ChatMessage = {
          id: generateId('msg'),
          sender: 'coach',
          content: '✅ Got it! Processing your answers and preparing the next phase...',
          timestamp: new Date().toISOString(),
          phase: currentIkigaiPhase,
          mode: 'ikigai_builder',
          isStreaming: true,
        };

        onMessagesChange([...messages, userMsg, processingMsg]);
        onLoadingChange(true);
        updatePhaseAnswerCount(userMessage);
        return;
      }

      // Create placeholder for coach response
      const coachMsgId = generateId('msg');
      const coachMsg: ChatMessage = {
        id: coachMsgId,
        sender: 'coach',
        content: '',
        timestamp: new Date().toISOString(),
        isStreaming: true,
        phase: currentIkigaiPhase,
        mode: 'ikigai_builder',
      };

      // Build context BEFORE setting state
      const historyMessages = messages
        .filter((m) => m.mode === 'ikigai_builder' && m.phase === currentIkigaiPhase)
        .map((m) => ({
          role: m.sender === 'user' ? 'user' : 'assistant',
          content: m.content,
        }));

      console.log('[IKIGAI] Context being sent to model:', historyMessages.length, 'messages');

      const updatedMessages = [...messages, userMsg, coachMsg];

      onMessagesChange(updatedMessages);
      onLoadingChange(true);
      onStreamingChange(true);

      // Count answer immediately
      updatePhaseAnswerCount(userMessage);

      abortControllerRef.current = new AbortController();

      try {
        const whyProfile = selectedWhyProfileId
          ? whyProfiles.find((p) => p.id === selectedWhyProfileId) || null
          : null;

        await aiService.sendToIkigaiBuilder(
          userMessage,
          currentIkigaiPhase,
          phaseStorage,
          phaseAnswerCounts,
          historyMessages,
          selectedModel,
          (chunk: string) => {
            onMessagesChange(
              updatedMessages.map((m) =>
                m.id === coachMsgId ? { ...m, content: m.content + chunk } : m
              )
            );
          },
          abortControllerRef.current,
          whyProfile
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
      currentIkigaiPhase,
      phaseStorage,
      phaseAnswerCounts,
      selectedWhyProfileId,
      whyProfiles,
      messages,
      isLoading,
      onMessagesChange,
      onLoadingChange,
      onStreamingChange,
      onError,
      updatePhaseAnswerCount,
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
    sendIkigaiBuilderMessage,
    stopGeneration,
    generateIkigaiSummary,
  };
}

export default useIkigai;
