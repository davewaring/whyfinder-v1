/**
 * SessionHeader Component
 * Header with mode selector, profile selectors, and model selector
 */

import { memo, ChangeEvent } from 'react';
import { ModelInfo, WhyProfile, IkigaiProfile } from '../types';

export interface SessionHeaderProps {
  sessionMode: 'why_finder' | 'ikigai_builder' | 'decision_helper';
  models: ModelInfo[];
  selectedModel: ModelInfo | null;
  isLoadingModels: boolean;
  whyProfiles: WhyProfile[];
  selectedWhyProfileId: string | null;
  ikigaiProfiles: IkigaiProfile[];
  selectedIkigaiProfileId: string | null;
  onBackToWhyFinder: () => void;
  onWhyProfileSelect: (e: ChangeEvent<HTMLSelectElement>) => void;
  onIkigaiProfileSelect: (e: ChangeEvent<HTMLSelectElement>) => void;
  onStartIkigaiBuilder: () => void;
  onStartDecisionHelper: () => void;
  onModelSelect: (e: ChangeEvent<HTMLSelectElement>) => void;
}

function getModeTitle(sessionMode: string): string {
  switch (sessionMode) {
    case 'why_finder':
      return '🧭 Why Discovery';
    case 'ikigai_builder':
      return '🎯 Ikigai Builder';
    case 'decision_helper':
      return '🤔 Decision Helper';
    default:
      return '🧭 Why Discovery';
  }
}

/**
 * SessionHeader - Navigation and controls for the session
 */
export const SessionHeader = memo(function SessionHeader({
  sessionMode,
  models,
  selectedModel,
  isLoadingModels,
  whyProfiles,
  selectedWhyProfileId,
  ikigaiProfiles,
  selectedIkigaiProfileId,
  onBackToWhyFinder,
  onWhyProfileSelect,
  onIkigaiProfileSelect,
  onStartIkigaiBuilder,
  onStartDecisionHelper,
  onModelSelect,
}: SessionHeaderProps) {
  return (
    <div className="why-header">
      <div className="header-left">
        <span className="header-title">{getModeTitle(sessionMode)}</span>
        {sessionMode !== 'why_finder' && (
          <button
            className="btn-back"
            onClick={onBackToWhyFinder}
            title="Start new Why Discovery"
          >
            ← New
          </button>
        )}
      </div>

      <div className="header-center">
        {/* Why Profile Selector */}
        <select
          className="profile-select"
          value={selectedWhyProfileId || ''}
          onChange={onWhyProfileSelect}
          title="Select Why Profile for Ikigai Builder"
        >
          <option value="">Select Why Profile...</option>
          {whyProfiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} (L:{p.whatYouLove.length}/G:{p.whatYouAreGoodAt.length})
            </option>
          ))}
        </select>

        {/* Ikigai Profile Selector */}
        <select
          className="profile-select"
          value={selectedIkigaiProfileId || ''}
          onChange={onIkigaiProfileSelect}
          title="Select Ikigai Profile for Decision Helper"
        >
          <option value="">Select Ikigai Profile...</option>
          {ikigaiProfiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} {p.isComplete ? '✓' : ''}
            </option>
          ))}
        </select>

        {/* Ikigai Builder Button */}
        <button
          className="btn-ikigai-builder themed"
          onClick={onStartIkigaiBuilder}
          disabled={whyProfiles.length === 0 || sessionMode === 'ikigai_builder'}
          title={
            whyProfiles.length === 0
              ? 'Complete a Why Discovery first'
              : 'Start Ikigai Builder'
          }
        >
          🎯 Ikigai
        </button>

        {/* Decision Helper Button */}
        <button
          className="btn-decision-helper"
          onClick={onStartDecisionHelper}
          disabled={ikigaiProfiles.length === 0 || !selectedIkigaiProfileId}
          title={
            ikigaiProfiles.length === 0
              ? 'Create an Ikigai profile first'
              : 'Start Decision Helper'
          }
        >
          Decision Helper
        </button>
      </div>

      <div className="header-right">
        <select
          className="model-select"
          value={selectedModel?.name || ''}
          onChange={onModelSelect}
          disabled={isLoadingModels}
        >
          {models.map((m) => (
            <option key={m.name} value={m.name}>
              {m.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
});

export default SessionHeader;
