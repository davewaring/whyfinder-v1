/**
 * PhaseTracker Component
 * Displays progress dots for Why Finder or Ikigai Builder sessions
 */

import { memo } from 'react';
import {
  IkigaiPhase,
  PhaseAnswerCounts,
  AutoFilledPhases,
  WHY_FINDER_TOTAL_EXCHANGES,
  MIN_ANSWERS_PER_PHASE,
  IKIGAI_PHASE_ORDER,
  IKIGAI_PHASE_LABELS,
} from '../types';

export interface PhaseTrackerProps {
  sessionMode: 'why_finder' | 'ikigai_builder' | 'decision_helper';
  whyFinderExchangeCount: number;
  currentIkigaiPhase: IkigaiPhase;
  autoFilledPhases: AutoFilledPhases;
  phaseAnswerCounts: PhaseAnswerCounts;
}

/**
 * Renders progress tracker for Why Finder (12 exchange dots)
 */
function WhyFinderTracker({ exchangeCount }: { exchangeCount: number }) {
  const dots = [];
  for (let i = 0; i < WHY_FINDER_TOTAL_EXCHANGES; i++) {
    const isComplete = i < exchangeCount;
    const isCurrent = i === exchangeCount;
    dots.push(
      <div
        key={i}
        className={`phase-dot ${isComplete ? 'complete' : ''} ${isCurrent ? 'current' : ''}`}
        title={`Exchange ${i + 1}/${WHY_FINDER_TOTAL_EXCHANGES}`}
      />
    );
  }

  return (
    <div className="phase-tracker why-finder-tracker">
      <span className="tracker-label">Progress:</span>
      <div className="phase-dots">{dots}</div>
      <span className="tracker-count">
        {exchangeCount}/{WHY_FINDER_TOTAL_EXCHANGES}
      </span>
    </div>
  );
}

/**
 * Renders progress tracker for Ikigai Builder (4 phase dots)
 */
function IkigaiTracker({
  currentPhase,
  autoFilledPhases,
  phaseAnswerCounts,
}: {
  currentPhase: IkigaiPhase;
  autoFilledPhases: AutoFilledPhases;
  phaseAnswerCounts: PhaseAnswerCounts;
}) {
  const phaseIndex = IKIGAI_PHASE_ORDER.indexOf(currentPhase);

  const dots = IKIGAI_PHASE_ORDER.slice(0, 4).map((phase, i) => {
    const isComplete = i < phaseIndex || currentPhase === 'complete';
    const isCurrent = phase === currentPhase;
    const wasAutoFilled =
      (phase === 'phase1_love' && autoFilledPhases.phase1_love) ||
      (phase === 'phase2_good_at' && autoFilledPhases.phase2_good_at);

    let count = 0;
    if (phase === 'phase1_love') count = phaseAnswerCounts.love;
    else if (phase === 'phase2_good_at') count = phaseAnswerCounts.goodAt;
    else if (phase === 'phase3_world') count = phaseAnswerCounts.worldNeeds;
    else if (phase === 'phase4_paid') count = phaseAnswerCounts.paidFor;

    return (
      <div
        key={phase}
        className={`phase-dot ikigai ${isComplete ? 'complete' : ''} ${isCurrent ? 'current' : ''} ${wasAutoFilled ? 'auto-filled' : ''}`}
        title={`${IKIGAI_PHASE_LABELS[phase]}${wasAutoFilled ? ' (Auto-filled)' : ''} (${count}/${MIN_ANSWERS_PER_PHASE})`}
      />
    );
  });

  // Current counts for display
  let currentCount = 0;
  if (currentPhase === 'phase1_love') currentCount = phaseAnswerCounts.love;
  else if (currentPhase === 'phase2_good_at') currentCount = phaseAnswerCounts.goodAt;
  else if (currentPhase === 'phase3_world') currentCount = phaseAnswerCounts.worldNeeds;
  else if (currentPhase === 'phase4_paid') currentCount = phaseAnswerCounts.paidFor;

  return (
    <div className="phase-tracker ikigai-tracker">
      <span className="tracker-label">Phase:</span>
      <div className="phase-dots">{dots}</div>
      <span className="tracker-phase-name">
        {currentPhase === 'complete'
          ? '✓ Complete'
          : `${IKIGAI_PHASE_LABELS[currentPhase]} (${currentCount}/${MIN_ANSWERS_PER_PHASE})`}
      </span>
    </div>
  );
}

/**
 * PhaseTracker - Displays session progress
 * Memoized to prevent re-renders when other state changes
 */
export const PhaseTracker = memo(function PhaseTracker({
  sessionMode,
  whyFinderExchangeCount,
  currentIkigaiPhase,
  autoFilledPhases,
  phaseAnswerCounts,
}: PhaseTrackerProps) {
  if (sessionMode === 'why_finder') {
    return <WhyFinderTracker exchangeCount={whyFinderExchangeCount} />;
  }

  if (sessionMode === 'ikigai_builder') {
    return (
      <IkigaiTracker
        currentPhase={currentIkigaiPhase}
        autoFilledPhases={autoFilledPhases}
        phaseAnswerCounts={phaseAnswerCounts}
      />
    );
  }

  // Decision helper has no phase tracker
  return null;
});

export default PhaseTracker;
