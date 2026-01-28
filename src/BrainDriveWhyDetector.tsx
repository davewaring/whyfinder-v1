/**
 * BrainDriveWhyDetector (Functional Component)
 * Find Your Why - Multi-agent coaching flow
 * With Why Profiles, Ikigai Builder (4 phases), and Decision Helper
 */

import { useState, useEffect, useRef, useCallback, ChangeEvent } from 'react';

import './BrainDriveWhyDetector.css';
import {
  BrainDriveWhyDetectorProps,
  ChatMessage,
  IkigaiPhase,
  SessionPhase,
  SessionMode,
  ModelInfo,
  WhyProfile,
  IkigaiProfile,
  SessionData,
  PhaseStorageData,
  PhaseAnswerCounts,
  AutoFilledPhases,
  generateId,
  createEmptyPhaseStorage,
  INITIAL_SESSION_DATA,
  INITIAL_PHASE_COUNTS,
  INITIAL_AUTO_FILLED,
  MIN_ANSWERS_PER_PHASE,
} from './types';

import {
  ChatMessage as ChatMessageComponent,
  PhaseTracker,
  ChatInput,
  ProfileSaveCard,
  SessionHeader,
  ErrorBoundary,
} from './components';

import { AIService } from './services';
import { useWhyFinder, useIkigai, useDecisionHelper, useProfiles } from './hooks';
import { getUserErrorMessage, validateModelSelection } from './utils';
import {
  WHY_COMPLETE_SAVE_PROMPT,
  getIkigaiAnalysisResult,
  IKIGAI_REQUIRES_WHY_PROFILE,
  IKIGAI_SELECT_WHY_PROFILE,
  NO_IKIGAI_PROFILE_MESSAGE,
} from './prompts';

/**
 * BrainDriveWhyDetector - Functional Component using hooks
 */
function BrainDriveWhyDetector({ services }: BrainDriveWhyDetectorProps) {
  // Refs
  const aiServiceRef = useRef<AIService | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const themeListenerRef = useRef<((theme: string) => void) | null>(null);

  // UI State
  const [currentTheme, setCurrentTheme] = useState('light');
  const [isInitializing, setIsInitializing] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState('');

  // Model State
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [selectedModel, setSelectedModel] = useState<ModelInfo | null>(null);
  const [isLoadingModels, setIsLoadingModels] = useState(true);

  // Chat State
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');

  // Session State
  const [sessionStarted, setSessionStarted] = useState(false);
  const [currentPhase, setCurrentPhase] = useState<SessionPhase>('intro');
  const [sessionData, setSessionData] = useState<SessionData>({ ...INITIAL_SESSION_DATA });
  const [whyFinderExchangeCount, setWhyFinderExchangeCount] = useState(0);
  const [whyFinderSessionId, setWhyFinderSessionId] = useState<string | null>(null);

  // Mode State
  const [sessionMode, setSessionMode] = useState<SessionMode>('why_finder');

  // Profile State
  const [whyProfiles, setWhyProfiles] = useState<WhyProfile[]>([]);
  const [selectedWhyProfileId, setSelectedWhyProfileId] = useState<string | null>(null);
  const [ikigaiProfiles, setIkigaiProfiles] = useState<IkigaiProfile[]>([]);
  const [selectedIkigaiProfileId, setSelectedIkigaiProfileId] = useState<string | null>(null);

  // Ikigai State
  const [currentIkigaiPhase, setCurrentIkigaiPhase] = useState<IkigaiPhase>('phase1_love');
  const [phaseAnswerCounts, setPhaseAnswerCounts] = useState<PhaseAnswerCounts>({ ...INITIAL_PHASE_COUNTS });
  const [phaseStorage, setPhaseStorage] = useState<PhaseStorageData>(createEmptyPhaseStorage());
  const [autoFilledPhases, setAutoFilledPhases] = useState<AutoFilledPhases>({ ...INITIAL_AUTO_FILLED });
  const [isIkigaiComplete, setIsIkigaiComplete] = useState(false);

  // UI Flags
  const [showBuildIkigaiPrompt, setShowBuildIkigaiPrompt] = useState(false);
  const [showSaveWhyPrompt, setShowSaveWhyPrompt] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [whyProfileName, setWhyProfileName] = useState('');

  // Initialize Ikigai hook
  const { sendIkigaiBuilderMessage } = useIkigai({
    aiService: aiServiceRef.current,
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
    onMessagesChange: setMessages,
    onPhaseStorageChange: setPhaseStorage,
    onPhaseChange: setCurrentIkigaiPhase,
    onAnswerCountsChange: setPhaseAnswerCounts,
    onAutoFilledChange: setAutoFilledPhases,
    onLoadingChange: setIsLoading,
    onStreamingChange: setIsStreaming,
    onIkigaiCompleteChange: setIsIkigaiComplete,
    onError: setError,
  });

  // Initialize Decision Helper hook
  const { sendDecisionHelperMessage } = useDecisionHelper({
    aiService: aiServiceRef.current,
    selectedModel,
    selectedIkigaiProfileId,
    ikigaiProfiles,
    messages,
    onMessagesChange: setMessages,
    onLoadingChange: setIsLoading,
    onStreamingChange: setIsStreaming,
    onError: setError,
  });

  // Initialize Why Finder hook
  const { sendCoachMessage, stopGeneration } = useWhyFinder({
    aiService: aiServiceRef.current,
    selectedModel,
    currentPhase,
    sessionData,
    messages,
    sessionMode,
    whyFinderExchangeCount,
    whyFinderSessionId,
    onMessagesChange: setMessages,
    onSessionDataChange: setSessionData,
    onPhaseChange: setCurrentPhase,
    onExchangeCountChange: setWhyFinderExchangeCount,
    onLoadingChange: setIsLoading,
    onStreamingChange: setIsStreaming,
    onShowSaveWhyPrompt: setShowSaveWhyPrompt,
    onError: setError,
    onSendIkigaiMessage: sendIkigaiBuilderMessage,
    onSendDecisionMessage: sendDecisionHelperMessage,
  });

  // Initialize Profiles hook
  const { handleSaveWhyProfile, handleSkipSaveWhy, handleSaveIkigaiProfile, loadProfiles, clearTempState } = useProfiles({
    aiService: aiServiceRef.current,
    selectedModel,
    messages,
    sessionData,
    whyFinderExchangeCount,
    whyProfileName,
    profileName,
    phaseStorage,
    selectedWhyProfileId,
    whyProfiles,
    autoFilledPhases,
    isLoading,
    onMessagesChange: setMessages,
    onWhyProfilesChange: setWhyProfiles,
    onIkigaiProfilesChange: setIkigaiProfiles,
    onSelectedWhyProfileIdChange: setSelectedWhyProfileId,
    onSelectedIkigaiProfileIdChange: setSelectedIkigaiProfileId,
    onShowSaveWhyPromptChange: setShowSaveWhyPrompt,
    onShowBuildIkigaiPromptChange: setShowBuildIkigaiPrompt,
    onIkigaiCompleteChange: setIsIkigaiComplete,
    onPhaseStorageChange: setPhaseStorage,
    onProfileNameChange: setProfileName,
    onLoadingChange: setIsLoading,
    onError: setError,
  });

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Initialize theme
  useEffect(() => {
    if (services?.theme) {
      const theme = services.theme.getCurrentTheme();
      setCurrentTheme(theme);
      themeListenerRef.current = (newTheme: string) => setCurrentTheme(newTheme);
      services.theme.addThemeChangeListener(themeListenerRef.current);
    }
    return () => {
      if (themeListenerRef.current && services?.theme) {
        services.theme.removeThemeChangeListener(themeListenerRef.current);
      }
    };
  }, [services]);

  // Load models
  const loadModels = useCallback(async () => {
    if (!aiServiceRef.current) {
      setIsLoadingModels(false);
      setError('Service not initialized');
      return;
    }
    try {
      const loadedModels = await aiServiceRef.current.fetchModels();
      setModels(loadedModels);
      setSelectedModel(loadedModels.length > 0 ? loadedModels[0] : null);
      setIsLoadingModels(false);
      if (loadedModels.length === 0) {
        setError('No AI models available. Please configure a model provider.');
      }
    } catch (err) {
      setIsLoadingModels(false);
      setError('Failed to load AI models');
    }
  }, []);

  // Auto-start session
  const autoStartSession = useCallback(async () => {
    if (models.length > 0) {
      const newSessionId = generateId('why_session');
      setSessionStarted(true);
      setSelectedModel(models[0]);
      setCurrentPhase('intro');
      setSessionMode('why_finder');
      setMessages([]);
      setSessionData({ ...INITIAL_SESSION_DATA });
      setWhyFinderExchangeCount(0);
      setWhyFinderSessionId(newSessionId);
      // Delay to ensure state is updated
      setTimeout(() => sendCoachMessage('START_SESSION'), 100);
    }
  }, [models, sendCoachMessage]);

  // Initialize on mount
  useEffect(() => {
    aiServiceRef.current = new AIService(services);

    const initialize = async () => {
      await loadModels();
      await loadProfiles();
      await clearTempState();
      setIsInitializing(false);
    };

    initialize();
  }, [services, loadModels, loadProfiles, clearTempState]);

  // Start session after initialization
  useEffect(() => {
    if (!isInitializing && !isLoadingModels && models.length > 0 && !sessionStarted) {
      autoStartSession();
    }
  }, [isInitializing, isLoadingModels, models, sessionStarted, autoStartSession]);

  // Event handlers
  const handleSendMessage = useCallback(() => {
    if (!inputText.trim() || isLoading) return;

    // Validate model before sending
    if (selectedModel) {
      const modelCheck = validateModelSelection(selectedModel.name, models);
      if (!modelCheck.valid) {
        setError(modelCheck.error || 'Invalid model selection');
        return;
      }
    }

    sendCoachMessage(inputText.trim());
    setInputText('');
  }, [inputText, isLoading, sendCoachMessage, selectedModel, models]);

  const handleKeyPress = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  }, [handleSendMessage]);

  const handleModelSelect = useCallback((e: ChangeEvent<HTMLSelectElement>) => {
    const model = models.find(m => m.name === e.target.value);
    if (model) setSelectedModel(model);
  }, [models]);

  const handleWhyProfileSelect = useCallback((e: ChangeEvent<HTMLSelectElement>) => {
    setSelectedWhyProfileId(e.target.value || null);
  }, []);

  const handleIkigaiProfileSelect = useCallback((e: ChangeEvent<HTMLSelectElement>) => {
    setSelectedIkigaiProfileId(e.target.value || null);
  }, []);

  const dismissError = useCallback(() => setError(''), []);

  // Mode switching handlers
  const handleStartIkigaiBuilder = useCallback(() => {
    if (whyProfiles.length === 0) {
      const errorMsg: ChatMessage = {
        id: generateId('msg'),
        sender: 'coach',
        content: IKIGAI_REQUIRES_WHY_PROFILE,
        timestamp: new Date().toISOString(),
        mode: 'why_finder',
      };
      setError('No saved Why Profile found. Complete a Why Discovery first!');
      setMessages(prev => [...prev, errorMsg]);
      setShowBuildIkigaiPrompt(false);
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
      setError('Please select a Why Profile from the dropdown first.');
      setMessages(prev => [...prev, selectMsg]);
      setShowBuildIkigaiPrompt(false);
      return;
    }

    const whyProfile = whyProfiles.find(p => p.id === selectedWhyProfileId);
    if (!whyProfile) {
      setError('Selected Why Profile not found. Please select another one.');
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
        love: { bullets: whyProfile.whatYouLove, quotes: [], summary: `Auto-filled from Why Profile: ${whyProfile.name}` },
        keyInsights: [],
        contextSummary: '',
        completedAt: new Date().toISOString(),
        exchangeCount: 0,
        autoFilled: true,
      };
      newStorage.phase2 = {
        fullConversation: [],
        goodAt: { bullets: whyProfile.whatYouAreGoodAt, quotes: [], summary: `Auto-filled from Why Profile: ${whyProfile.name}` },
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
        love: { bullets: whyProfile.whatYouLove, quotes: [], summary: `Auto-filled from Why Profile: ${whyProfile.name}` },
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

    setSessionMode('ikigai_builder');
    setCurrentIkigaiPhase(startPhase);
    setShowBuildIkigaiPrompt(false);
    setShowSaveWhyPrompt(false);
    setMessages([analysisMsg]);
    setPhaseStorage(newStorage);
    setPhaseAnswerCounts(newCounts);
    setAutoFilledPhases(newAutoFilled);

    setTimeout(() => {
      sendIkigaiBuilderMessage(`START_PHASE_${startPhase.toUpperCase()}`);
    }, 500);
  }, [whyProfiles, selectedWhyProfileId, sendIkigaiBuilderMessage]);

  const handleStartDecisionHelper = useCallback(() => {
    if (ikigaiProfiles.length === 0) {
      const errorMsg: ChatMessage = {
        id: generateId('msg'),
        sender: 'coach',
        content: NO_IKIGAI_PROFILE_MESSAGE,
        timestamp: new Date().toISOString(),
        mode: 'why_finder',
      };
      setError('No saved Ikigai Profile found. Complete Ikigai Builder first!');
      setMessages(prev => [...prev, errorMsg]);
      return;
    }

    if (!selectedIkigaiProfileId) {
      setError('Please select an Ikigai profile from the dropdown first.');
      return;
    }

    const profile = ikigaiProfiles.find(p => p.id === selectedIkigaiProfileId);
    if (!profile) {
      setError('Selected Ikigai profile not found. Please select another one.');
      return;
    }

    setSessionMode('decision_helper');
    setMessages([]);
    setError('');
    setTimeout(() => sendDecisionHelperMessage('START_DECISION_HELPER'), 100);
  }, [ikigaiProfiles, selectedIkigaiProfileId, sendDecisionHelperMessage]);

  const handleBackToWhyFinder = useCallback(async () => {
    await clearTempState();
    setSessionMode('why_finder');
    setMessages([]);
    setCurrentPhase('intro');
    setSessionData({ ...INITIAL_SESSION_DATA });
    setShowBuildIkigaiPrompt(false);
    setShowSaveWhyPrompt(false);
    setWhyFinderExchangeCount(0);
    setPhaseStorage(createEmptyPhaseStorage());
    setPhaseAnswerCounts({ ...INITIAL_PHASE_COUNTS });
    setAutoFilledPhases({ ...INITIAL_AUTO_FILLED });
    setIsIkigaiComplete(false);
    setTimeout(() => sendCoachMessage('START_SESSION'), 100);
  }, [clearTempState, sendCoachMessage]);

  // Render
  const isLoadingState = isInitializing || isLoadingModels;
  const noModels = !isLoadingState && models.length === 0;

  // Convert raw error strings to user-friendly messages when they look like technical errors
  const displayError = error ? (() => {
    if (error.includes('Failed to fetch') || error.includes('NetworkError') || error.includes('timeout')) {
      const friendly = getUserErrorMessage(new Error(error));
      return `${friendly.title}: ${friendly.message} ${friendly.action}`;
    }
    return error;
  })() : '';

  return (
    <div className={`why-detector ${currentTheme === 'dark' ? 'dark-theme' : ''}`}>
      {displayError && (
        <div className="error-banner">
          <span>⚠️ {displayError}</span>
          <button className="error-dismiss" onClick={dismissError}>×</button>
        </div>
      )}

      {isLoadingState ? (
        <div className="loading-container">
          <div className="loading-spinner" />
          <p>Loading models...</p>
        </div>
      ) : noModels ? (
        <div className="loading-container">
          <p>⚠️ No AI models available. Please configure a model provider in Settings.</p>
        </div>
      ) : (
        <div className="why-session">
          <SessionHeader
            sessionMode={sessionMode}
            models={models}
            selectedModel={selectedModel}
            isLoadingModels={isLoadingModels}
            whyProfiles={whyProfiles}
            selectedWhyProfileId={selectedWhyProfileId}
            ikigaiProfiles={ikigaiProfiles}
            selectedIkigaiProfileId={selectedIkigaiProfileId}
            onBackToWhyFinder={handleBackToWhyFinder}
            onWhyProfileSelect={handleWhyProfileSelect}
            onIkigaiProfileSelect={handleIkigaiProfileSelect}
            onStartIkigaiBuilder={handleStartIkigaiBuilder}
            onStartDecisionHelper={handleStartDecisionHelper}
            onModelSelect={handleModelSelect}
          />

          <PhaseTracker
            sessionMode={sessionMode}
            whyFinderExchangeCount={whyFinderExchangeCount}
            currentIkigaiPhase={currentIkigaiPhase}
            autoFilledPhases={autoFilledPhases}
            phaseAnswerCounts={phaseAnswerCounts}
          />

          <div className="why-chat">
            {messages.map(msg => (
              <ChatMessageComponent
                key={msg.id}
                id={msg.id}
                sender={msg.sender}
                content={msg.content}
                isStreaming={msg.isStreaming}
              />
            ))}

            {showSaveWhyPrompt && (
              <ProfileSaveCard
                type="why"
                profileName={whyProfileName}
                isLoading={isLoading}
                onNameChange={setWhyProfileName}
                onSave={handleSaveWhyProfile}
                onSkip={handleSkipSaveWhy}
                savePromptText={WHY_COMPLETE_SAVE_PROMPT}
              />
            )}

            {showBuildIkigaiPrompt && (
              <div className="ikigai-prompt-container">
                <div className="ikigai-prompt themed">
                  <p>Ready to build your Ikigai profile?</p>
                  <button
                    className="btn-build-ikigai themed"
                    onClick={handleStartIkigaiBuilder}
                    disabled={whyProfiles.length === 0}
                  >
                    🎯 Build Ikigai Profile
                  </button>
                </div>
              </div>
            )}

            {isIkigaiComplete && currentIkigaiPhase === 'complete' && (
              <ProfileSaveCard
                type="ikigai"
                profileName={profileName}
                isLoading={isLoading}
                onNameChange={setProfileName}
                onSave={handleSaveIkigaiProfile}
              />
            )}

            <div ref={chatEndRef} />
          </div>

          <ChatInput
            ref={inputRef}
            inputText={inputText}
            isLoading={isLoading}
            isStreaming={isStreaming}
            sessionMode={sessionMode}
            currentPhase={currentPhase}
            currentIkigaiPhase={currentIkigaiPhase}
            whyFinderExchangeCount={whyFinderExchangeCount}
            phaseAnswerCounts={phaseAnswerCounts}
            isIkigaiComplete={isIkigaiComplete}
            showSaveWhyPrompt={showSaveWhyPrompt}
            onInputChange={setInputText}
            onSend={handleSendMessage}
            onStop={stopGeneration}
            onKeyPress={handleKeyPress}
          />
        </div>
      )}
    </div>
  );
}

function BrainDriveWhyDetectorWithBoundary(props: BrainDriveWhyDetectorProps) {
  return (
    <ErrorBoundary>
      <BrainDriveWhyDetector {...props} />
    </ErrorBoundary>
  );
}

export default BrainDriveWhyDetectorWithBoundary;
