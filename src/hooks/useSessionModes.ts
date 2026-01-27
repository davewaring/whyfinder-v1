/**
 * useSessionModes Hook
 * Handles session mode switching: Why Finder, Ikigai Builder, Decision Helper
 */

import { useCallback } from 'react';
import {
  ChatMessage,
  IkigaiPhase,
  SessionMode,
  SessionData,
  WhyProfile,
  IkigaiProfile,
  PhaseStorageData,
  PhaseAnswerCounts,
  AutoFilledPhases,
  SessionPhase,
  generateId,
  createEmptyPhaseStorage,
  INITIAL_SESSION_DATA,
  INITIAL_PHASE_COUNTS,
  INITIAL_AUTO_FILLED,
  MIN_ANSWERS_PER_PHASE,
} from '../types';
import {
  getIkigaiAnalysisResult,
  IKIGAI_REQUIRES_WHY_PROFILE,
  IKIGAI_SELECT_WHY_PROFILE,
  NO_IKIGAI_PROFILE_MESSAGE,
} from '../prompts';

export interface UseSessionModesProps {
  whyProfiles: WhyProfile[];
  ikigaiProfiles: IkigaiProfile[];
  selectedWhyProfileId: string | null;
  selectedIkigaiProfileId: string | null;
  messages: ChatMessage[];
  onSessionModeChange: (mode: SessionMode) => void;
  onCurrentPhaseChange: (phase: SessionPhase) => void;
  onCurrentIkigaiPhaseChange: (phase: IkigaiPhase) => void;
  onMessagesChange: (messages: ChatMessage[]) => void;
  onSessionDataChange: (data: SessionData) => void;
  onPhaseStorageChange: (storage: PhaseStorageData) => void;
  onPhaseAnswerCountsChange: (counts: PhaseAnswerCounts) => void;
  onAutoFilledPhasesChange: (phases: AutoFilledPhases) => void;
  onShowBuildIkigaiPromptChange: (show: boolean) => void;
  onShowSaveWhyPromptChange: (show: boolean) => void;
  onWhyFinderExchangeCountChange: (count: number) => void;
  onIkigaiCompleteChange: (complete: boolean) => void;
  onError: (error: string) => void;
  clearTempState: () => Promise<void>;
  sendCoachMessage: (message: string) => void;
  sendIkigaiBuilderMessage: (message: string) => void;
  sendDecisionHelperMessage: (message: string) => void;
}

export interface UseSessionModesReturn {
  handleStartIkigaiBuilder: () => void;
  handleStartDecisionHelper: () => void;
  handleBackToWhyFinder: () => Promise<void>;
}

/**
 * Hook for managing session mode switching
 */
export function useSessionModes({
  whyProfiles,
  ikigaiProfiles,
  selectedWhyProfileId,
  selectedIkigaiProfileId,
  messages,
  onSessionModeChange,
  onCurrentPhaseChange,
  onCurrentIkigaiPhaseChange,
  onMessagesChange,
  onSessionDataChange,
  onPhaseStorageChange,
  onPhaseAnswerCountsChange,
  onAutoFilledPhasesChange,
  onShowBuildIkigaiPromptChange,
  onShowSaveWhyPromptChange,
  onWhyFinderExchangeCountChange,
  onIkigaiCompleteChange,
  onError,
  clearTempState,
  sendCoachMessage,
  sendIkigaiBuilderMessage,
  sendDecisionHelperMessage,
}: UseSessionModesProps): UseSessionModesReturn {
  /**
   * Start Ikigai Builder mode
   */
  const handleStartIkigaiBuilder = useCallback(() => {
    if (whyProfiles.length === 0) {
      const errorMsg: ChatMessage = {
        id: generateId('msg'),
        sender: 'coach',
        content: IKIGAI_REQUIRES_WHY_PROFILE,
        timestamp: new Date().toISOString(),
        mode: 'why_finder',
      };
      onError('No saved Why Profile found. Complete a Why Discovery first!');
      onMessagesChange([...messages, errorMsg]);
      onShowBuildIkigaiPromptChange(false);
      return;
    }

    if (!selectedWhyProfileId) {
      const selectMsg: ChatMessage = {
        id: generateId('msg'),
        sender: 'coach',
        content: IKIGAI_SELECT_WHY_PROFILE,
        timestamp: new Date().toISOString(),
        mode: 'why_finder',
      };
      onError('Please select a Why Profile from the dropdown first.');
      onMessagesChange([...messages, selectMsg]);
      onShowBuildIkigaiPromptChange(false);
      return;
    }

    const whyProfile = whyProfiles.find((p) => p.id === selectedWhyProfileId);
    if (!whyProfile) {
      onError('Selected Why Profile not found. Please select another one.');
      return;
    }

    // Analyze Why profile
    const loveCount = whyProfile.whatYouLove.length;
    const goodAtCount = whyProfile.whatYouAreGoodAt.length;
    const hasEnoughLove = loveCount >= MIN_ANSWERS_PER_PHASE;
    const hasEnoughGoodAt = goodAtCount >= MIN_ANSWERS_PER_PHASE;

    const analysisResult = getIkigaiAnalysisResult(whyProfile, loveCount, goodAtCount);
    const analysisMsg: ChatMessage = {
      id: generateId('msg'),
      sender: 'coach',
      content: analysisResult,
      timestamp: new Date().toISOString(),
      mode: 'ikigai_builder',
    };

    let startPhase: IkigaiPhase;
    let newCounts = { ...INITIAL_PHASE_COUNTS };
    let newAutoFilled = { ...INITIAL_AUTO_FILLED };
    let newStorage = createEmptyPhaseStorage();
    newStorage.whyProfileId = selectedWhyProfileId;

    if (hasEnoughLove && hasEnoughGoodAt) {
      startPhase = 'phase3_world';
      newCounts = { love: loveCount, goodAt: goodAtCount, worldNeeds: 0, paidFor: 0 };
      newAutoFilled = { phase1_love: true, phase2_good_at: true };
      newStorage.phase1 = {
        fullConversation: [],
        love: {
          bullets: whyProfile.whatYouLove,
          quotes: [],
          summary: `Auto-filled from Why Profile: ${whyProfile.name}`,
        },
        keyInsights: [],
        contextSummary: '',
        completedAt: new Date().toISOString(),
        exchangeCount: 0,
        autoFilled: true,
      };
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
    } else if (hasEnoughLove) {
      startPhase = 'phase2_good_at';
      newCounts = { love: loveCount, goodAt: goodAtCount, worldNeeds: 0, paidFor: 0 };
      newAutoFilled = { phase1_love: true, phase2_good_at: false };
      newStorage.phase1 = {
        fullConversation: [],
        love: {
          bullets: whyProfile.whatYouLove,
          quotes: [],
          summary: `Auto-filled from Why Profile: ${whyProfile.name}`,
        },
        keyInsights: [],
        contextSummary: '',
        completedAt: new Date().toISOString(),
        exchangeCount: 0,
        autoFilled: true,
      };
    } else {
      startPhase = 'phase1_love';
      newCounts = { love: loveCount, goodAt: goodAtCount, worldNeeds: 0, paidFor: 0 };
    }

    onSessionModeChange('ikigai_builder');
    onCurrentIkigaiPhaseChange(startPhase);
    onShowBuildIkigaiPromptChange(false);
    onShowSaveWhyPromptChange(false);
    onMessagesChange([analysisMsg]);
    onPhaseStorageChange(newStorage);
    onPhaseAnswerCountsChange(newCounts);
    onAutoFilledPhasesChange(newAutoFilled);

    setTimeout(() => {
      sendIkigaiBuilderMessage(`START_PHASE_${startPhase.toUpperCase()}`);
    }, 500);
  }, [
    whyProfiles,
    selectedWhyProfileId,
    messages,
    onSessionModeChange,
    onCurrentIkigaiPhaseChange,
    onMessagesChange,
    onPhaseStorageChange,
    onPhaseAnswerCountsChange,
    onAutoFilledPhasesChange,
    onShowBuildIkigaiPromptChange,
    onShowSaveWhyPromptChange,
    onError,
    sendIkigaiBuilderMessage,
  ]);

  /**
   * Start Decision Helper mode
   */
  const handleStartDecisionHelper = useCallback(() => {
    if (ikigaiProfiles.length === 0) {
      const errorMsg: ChatMessage = {
        id: generateId('msg'),
        sender: 'coach',
        content: NO_IKIGAI_PROFILE_MESSAGE,
        timestamp: new Date().toISOString(),
        mode: 'why_finder',
      };
      onError('No saved Ikigai Profile found. Complete Ikigai Builder first!');
      onMessagesChange([...messages, errorMsg]);
      return;
    }

    if (!selectedIkigaiProfileId) {
      onError('Please select an Ikigai profile from the dropdown first.');
      return;
    }

    const profile = ikigaiProfiles.find((p) => p.id === selectedIkigaiProfileId);
    if (!profile) {
      onError('Selected Ikigai profile not found. Please select another one.');
      return;
    }

    onSessionModeChange('decision_helper');
    onMessagesChange([]);
    onError('');
    setTimeout(() => sendDecisionHelperMessage('START_DECISION_HELPER'), 100);
  }, [
    ikigaiProfiles,
    selectedIkigaiProfileId,
    messages,
    onSessionModeChange,
    onMessagesChange,
    onError,
    sendDecisionHelperMessage,
  ]);

  /**
   * Go back to Why Finder mode
   */
  const handleBackToWhyFinder = useCallback(async () => {
    await clearTempState();
    onSessionModeChange('why_finder');
    onMessagesChange([]);
    onCurrentPhaseChange('intro');
    onSessionDataChange({ ...INITIAL_SESSION_DATA });
    onShowBuildIkigaiPromptChange(false);
    onShowSaveWhyPromptChange(false);
    onWhyFinderExchangeCountChange(0);
    onPhaseStorageChange(createEmptyPhaseStorage());
    onPhaseAnswerCountsChange({ ...INITIAL_PHASE_COUNTS });
    onAutoFilledPhasesChange({ ...INITIAL_AUTO_FILLED });
    onIkigaiCompleteChange(false);
    setTimeout(() => sendCoachMessage('START_SESSION'), 100);
  }, [
    clearTempState,
    onSessionModeChange,
    onCurrentPhaseChange,
    onMessagesChange,
    onSessionDataChange,
    onPhaseStorageChange,
    onPhaseAnswerCountsChange,
    onAutoFilledPhasesChange,
    onShowBuildIkigaiPromptChange,
    onShowSaveWhyPromptChange,
    onWhyFinderExchangeCountChange,
    onIkigaiCompleteChange,
    sendCoachMessage,
  ]);

  return {
    handleStartIkigaiBuilder,
    handleStartDecisionHelper,
    handleBackToWhyFinder,
  };
}

export default useSessionModes;
