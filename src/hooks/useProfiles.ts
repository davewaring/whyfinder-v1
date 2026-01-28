/**
 * useProfiles Hook
 * Handles Why and Ikigai profile saving logic
 */

import { useCallback, useRef } from 'react';
import {
  ChatMessage,
  SessionData,
  ModelInfo,
  WhyProfile,
  IkigaiProfile,
  IkigaiProfileCreate,
  PhaseStorageData,
  AutoFilledPhases,
  generateId,
  createEmptyPhaseStorage,
} from '../types';
import { AIService } from '../services';
import { WHY_SAVED_PROCEED_PROMPT } from '../prompts';

export interface UseProfilesProps {
  aiService: AIService | null;
  selectedModel: ModelInfo | null;
  messages: ChatMessage[];
  sessionData: SessionData;
  whyFinderExchangeCount: number;
  whyProfileName: string;
  profileName: string;
  phaseStorage: PhaseStorageData;
  selectedWhyProfileId: string | null;
  whyProfiles: WhyProfile[];
  autoFilledPhases: AutoFilledPhases;
  isLoading: boolean;
  onMessagesChange: (messages: ChatMessage[]) => void;
  onWhyProfilesChange: (profiles: WhyProfile[]) => void;
  onIkigaiProfilesChange: (profiles: IkigaiProfile[]) => void;
  onSelectedWhyProfileIdChange: (id: string | null) => void;
  onSelectedIkigaiProfileIdChange: (id: string | null) => void;
  onShowSaveWhyPromptChange: (show: boolean) => void;
  onShowBuildIkigaiPromptChange: (show: boolean) => void;
  onIkigaiCompleteChange: (complete: boolean) => void;
  onPhaseStorageChange: (storage: PhaseStorageData) => void;
  onProfileNameChange: (name: string) => void;
  onLoadingChange: (loading: boolean) => void;
  onError: (error: string) => void;
}

export interface UseProfilesReturn {
  handleSaveWhyProfile: () => Promise<void>;
  handleSkipSaveWhy: () => void;
  handleSaveIkigaiProfile: () => Promise<void>;
  loadProfiles: () => Promise<void>;
  clearTempState: () => Promise<void>;
}

/**
 * Extract bullet items from a section of text
 */
function extractBulletItems(content: string, sectionName: string): string[] {
  // Handle variations of "WHAT YOU'RE GOOD AT" / "WHAT YOU ARE GOOD AT"
  if (sectionName.toLowerCase().includes('good at')) {
    const variations = [
      "WHAT YOU'RE GOOD AT",
      'WHAT YOU ARE GOOD AT',
      "WHAT YOU\\'RE GOOD AT",
      'YOUR STRENGTHS',
    ];
    for (const variant of variations) {
      const regex = new RegExp(
        `\\*{0,2}${variant}[^:]*:?\\*{0,2}([\\s\\S]*?)(?=\\*{1,2}[A-Z]|$)`,
        'i'
      );
      const match = content.match(regex);
      if (match) {
        return parseBulletSection(match[1]);
      }
    }
    return [];
  }

  // Standard extraction for other sections
  const regex = new RegExp(
    `\\*{1,2}${sectionName}[^:]*:\\*{0,2}([\\s\\S]*?)(?=\\*{1,2}[A-Z]|$)`,
    'i'
  );
  const match = content.match(regex);
  if (!match) return [];

  return parseBulletSection(match[1]);
}

/**
 * Parse bullet points from text section
 */
function parseBulletSection(text: string): string[] {
  const items: string[] = [];
  const lines = text.split('\n');
  for (const line of lines) {
    let cleaned = line.replace(/^[\s•\-\*]+/, '').trim();
    cleaned = cleaned.replace(/\*+/g, '').trim();

    const isHeader =
      cleaned.endsWith(':') ||
      /^[A-Z\s]{5,}$/.test(cleaned) ||
      /WHAT YOU|PATTERNS|SUMMARY|WHY THIS/i.test(cleaned);

    if (cleaned && cleaned.length > 5 && !isHeader) {
      items.push(cleaned);
    }
  }
  return items;
}

/**
 * Extract key patterns from phase storage
 */
function extractKeyPatterns(storage: PhaseStorageData): string[] {
  const patterns: string[] = [];

  if (storage.phase1?.keyInsights) patterns.push(...storage.phase1.keyInsights);
  if (storage.phase2?.keyInsights) patterns.push(...storage.phase2.keyInsights);
  if (storage.phase3?.keyInsights) patterns.push(...storage.phase3.keyInsights);
  if (storage.phase4?.keyInsights) patterns.push(...storage.phase4.keyInsights);

  return [...new Set(patterns)].slice(0, 5);
}

/**
 * Hook for managing profile saving logic
 */
export function useProfiles({
  aiService,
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
  onMessagesChange,
  onWhyProfilesChange,
  onIkigaiProfilesChange,
  onSelectedWhyProfileIdChange,
  onSelectedIkigaiProfileIdChange,
  onShowSaveWhyPromptChange,
  onShowBuildIkigaiPromptChange,
  onIkigaiCompleteChange,
  onPhaseStorageChange,
  onProfileNameChange,
  onLoadingChange,
  onError,
}: UseProfilesProps): UseProfilesReturn {
  /**
   * Load profiles from storage
   */
  const loadProfiles = useCallback(async () => {
    if (!aiService) return;
    try {
      const whyProfiles = await aiService.loadWhyProfiles();
      const ikigaiProfiles = await aiService.loadIkigaiProfiles();
      onWhyProfilesChange(whyProfiles);
      onIkigaiProfilesChange(ikigaiProfiles);
    } catch (error) {
      console.error('Error loading profiles:', error);
    }
  }, [aiService, onWhyProfilesChange, onIkigaiProfilesChange]);

  /**
   * Clear temp state
   */
  const clearTempState = useCallback(async () => {
    if (!aiService) return;
    try {
      await aiService.clearTempState();
      console.log('Temp state cleared');
    } catch (error) {
      console.error('Error clearing temp state:', error);
    }
  }, [aiService]);

  /**
   * Save Why profile
   */
  const isSavingRef = useRef(false);

  const handleSaveWhyProfile = useCallback(async () => {
    // Prevent double-clicks
    if (isLoading || isSavingRef.current) return;
    isSavingRef.current = true;

    if (!aiService) {
      onError('Service not initialized. Please refresh the page.');
      return;
    }

    if (!whyProfileName.trim()) {
      onError('Please enter a name for your Why profile');
      return;
    }

    onLoadingChange(true);
    onError('');

    try {
      // Get the final coach message which contains the verdict
      const finalCoachMessage = messages
        .filter((m) => m.mode === 'why_finder' && m.sender === 'coach')
        .pop();

      // Extract clean data from the final verdict
      let whatYouLove = extractBulletItems(finalCoachMessage?.content || '', 'WHAT YOU LOVE');
      let whatYouAreGoodAt = extractBulletItems(
        finalCoachMessage?.content || '',
        "WHAT YOU'RE GOOD AT"
      );

      // Fallback to session data
      if (whatYouLove.length === 0) whatYouLove = sessionData.whatYouLove || [];
      if (whatYouAreGoodAt.length === 0) whatYouAreGoodAt = sessionData.whatYouAreGoodAt || [];

      // Limit to 5 items each
      whatYouLove = whatYouLove.slice(0, 5);
      whatYouAreGoodAt = whatYouAreGoodAt.slice(0, 5);

      const profile: WhyProfile = {
        id: generateId('why'),
        name: whyProfileName.trim(),
        createdAt: new Date().toISOString(),
        summary: sessionData.summary || '',
        patterns: sessionData.patterns || '',
        whyStatement: sessionData.whyStatement || '',
        whyExplanation: sessionData.whyExplanation || '',
        whatYouLove: whatYouLove,
        whatYouAreGoodAt: whatYouAreGoodAt,
        modelUsed: selectedModel?.name || 'unknown',
        exchangeCount: whyFinderExchangeCount,
      };

      console.log('[WHY FINDER] Saving profile:', {
        summary: profile.summary?.substring(0, 50) + '...',
        patterns: profile.patterns?.substring(0, 50) + '...',
        whyStatement: profile.whyStatement,
        whatYouLove: profile.whatYouLove,
        whatYouAreGoodAt: profile.whatYouAreGoodAt,
      });

      await aiService.saveWhyProfile(profile);
      console.log('Why profile saved successfully');

      const updatedProfiles = await aiService.loadWhyProfiles();

      const confirmMsg: ChatMessage = {
        id: generateId('msg'),
        sender: 'coach',
        content: WHY_SAVED_PROCEED_PROMPT,
        timestamp: new Date().toISOString(),
        phase: 'completed',
        mode: 'why_finder',
      };

      onWhyProfilesChange(updatedProfiles);
      onSelectedWhyProfileIdChange(profile.id);
      onShowSaveWhyPromptChange(false);
      onShowBuildIkigaiPromptChange(true);
      onMessagesChange([...messages, confirmMsg]);
      onLoadingChange(false);
      onError('');
    } catch (error) {
      console.error('Error saving Why profile:', error);
      onError(`Failed to save Why profile: ${error instanceof Error ? error.message : 'Unknown error'}`);
      onLoadingChange(false);
    } finally {
      isSavingRef.current = false;
    }
  }, [
    aiService,
    selectedModel,
    messages,
    sessionData,
    whyFinderExchangeCount,
    whyProfileName,
    isLoading,
    onMessagesChange,
    onWhyProfilesChange,
    onSelectedWhyProfileIdChange,
    onShowSaveWhyPromptChange,
    onShowBuildIkigaiPromptChange,
    onLoadingChange,
    onError,
  ]);

  /**
   * Skip saving Why profile
   */
  const handleSkipSaveWhy = useCallback(() => {
    onShowSaveWhyPromptChange(false);
    onShowBuildIkigaiPromptChange(true);
  }, [onShowSaveWhyPromptChange, onShowBuildIkigaiPromptChange]);

  /**
   * Save Ikigai profile
   */
  const handleSaveIkigaiProfile = useCallback(async () => {
    // Prevent double-clicks
    if (isLoading || isSavingRef.current) return;
    isSavingRef.current = true;

    if (!aiService) {
      onError('Service not initialized. Please refresh the page.');
      return;
    }

    if (!profileName.trim()) {
      onError('Please enter a name for your Ikigai profile');
      return;
    }

    onLoadingChange(true);
    onError('');

    const whyProfile = selectedWhyProfileId
      ? whyProfiles.find((p) => p.id === selectedWhyProfileId)
      : null;

    try {
      console.log('Saving lean Ikigai profile:', profileName.trim());

      const keyPatterns = extractKeyPatterns(phaseStorage);

      const profile: IkigaiProfileCreate = {
        name: profileName.trim(),
        sourceWhyProfileId: selectedWhyProfileId || undefined,
        whyStatement: whyProfile?.whyStatement || '',
        love: {
          bullets: (
            phaseStorage.phase1?.love.bullets ||
            whyProfile?.whatYouLove ||
            []
          ).slice(0, 5),
          summary: (phaseStorage.phase1?.love.summary || '').substring(0, 200),
        },
        goodAt: {
          bullets: (
            phaseStorage.phase2?.goodAt.bullets ||
            whyProfile?.whatYouAreGoodAt ||
            []
          ).slice(0, 5),
          summary: (phaseStorage.phase2?.goodAt.summary || '').substring(0, 200),
        },
        worldNeeds: {
          bullets: (phaseStorage.phase3?.worldNeeds.bullets || []).slice(0, 5),
          summary: (phaseStorage.phase3?.worldNeeds.summary || '').substring(0, 200),
        },
        paidFor: {
          bullets: (phaseStorage.phase4?.paidFor.bullets || []).slice(0, 5),
          summary: (phaseStorage.phase4?.paidFor.summary || '').substring(0, 200),
        },
        overlaps: {
          passion: {
            bullets: (phaseStorage.overlaps?.passion.bullets || []).slice(0, 3),
            summary: (phaseStorage.overlaps?.passion.summary || '').substring(0, 200),
          },
          mission: {
            bullets: (phaseStorage.overlaps?.mission.bullets || []).slice(0, 3),
            summary: (phaseStorage.overlaps?.mission.summary || '').substring(0, 200),
          },
          profession: {
            bullets: (phaseStorage.overlaps?.profession.bullets || []).slice(0, 3),
            summary: (phaseStorage.overlaps?.profession.summary || '').substring(0, 200),
          },
          vocation: {
            bullets: (phaseStorage.overlaps?.vocation.bullets || []).slice(0, 3),
            summary: (phaseStorage.overlaps?.vocation.summary || '').substring(0, 200),
          },
        },
        keyPatterns: keyPatterns.slice(0, 5),
        autoFilledPhases: autoFilledPhases,
      };

      const savedProfile = await aiService.createIkigaiProfile(profile);

      if (savedProfile) {
        console.log('Ikigai profile saved successfully:', savedProfile.id);
        const ikigaiProfiles = await aiService.loadIkigaiProfiles();

        const confirmMsg: ChatMessage = {
          id: generateId('msg'),
          sender: 'coach',
          content: `✅ **Profile "${savedProfile.name}" saved!**\n\nYou can now use the **Decision Helper** to think through decisions!\n\nSelect your profile from the dropdown and click "Decision Helper" to get started.`,
          timestamp: new Date().toISOString(),
          phase: 'complete',
          mode: 'ikigai_builder',
        };

        await clearTempState();

        onIkigaiProfilesChange(ikigaiProfiles);
        onSelectedIkigaiProfileIdChange(savedProfile.id);
        onPhaseStorageChange(createEmptyPhaseStorage());
        onIkigaiCompleteChange(false);
        onProfileNameChange('');
        onMessagesChange([...messages, confirmMsg]);
        onLoadingChange(false);
        onError('');
      } else {
        throw new Error('Profile was not returned after save');
      }
    } catch (error) {
      console.error('Error saving Ikigai profile:', error);
      onError(
        `Failed to save Ikigai profile: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
      onLoadingChange(false);
    } finally {
      isSavingRef.current = false;
    }
  }, [
    aiService,
    messages,
    profileName,
    phaseStorage,
    selectedWhyProfileId,
    whyProfiles,
    autoFilledPhases,
    isLoading,
    onMessagesChange,
    onIkigaiProfilesChange,
    onSelectedIkigaiProfileIdChange,
    onIkigaiCompleteChange,
    onPhaseStorageChange,
    onProfileNameChange,
    onLoadingChange,
    onError,
    clearTempState,
  ]);

  return {
    handleSaveWhyProfile,
    handleSkipSaveWhy,
    handleSaveIkigaiProfile,
    loadProfiles,
    clearTempState,
  };
}

export default useProfiles;
