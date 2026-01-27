/**
 * ProfileSaveCard Component
 * Card UI for saving Why or Ikigai profiles
 */

import { memo, ChangeEvent } from 'react';
import ReactMarkdown from 'react-markdown';

export interface ProfileSaveCardProps {
  type: 'why' | 'ikigai';
  profileName: string;
  isLoading: boolean;
  onNameChange: (value: string) => void;
  onSave: () => void;
  onSkip?: () => void;
  savePromptText?: string;
}

/**
 * ProfileSaveCard - Reusable card for saving profiles
 */
export const ProfileSaveCard = memo(function ProfileSaveCard({
  type,
  profileName,
  isLoading,
  onNameChange,
  onSave,
  onSkip,
  savePromptText,
}: ProfileSaveCardProps) {
  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    onNameChange(e.target.value);
  };

  const title = type === 'why' ? '💾 Save Your Why Profile' : '💾 Save Your Ikigai Profile';
  const placeholder = type === 'why' ? 'e.g., My Why 2025...' : 'e.g., Career 2025...';
  const buttonText = type === 'why' ? 'Save Why Profile' : 'Save Ikigai Profile';
  const description =
    type === 'ikigai' ? 'Save your profile to use Decision Helper.' : undefined;

  return (
    <div className="profile-save-container">
      <div className="profile-save-card themed">
        <h4>{title}</h4>
        {savePromptText && <ReactMarkdown>{savePromptText}</ReactMarkdown>}
        {description && <p>{description}</p>}
        <div className="profile-save-form">
          <input
            type="text"
            className="profile-name-input"
            placeholder={placeholder}
            value={profileName}
            onChange={handleChange}
            disabled={isLoading}
          />
          <button
            className="btn-save-profile themed"
            onClick={onSave}
            disabled={!profileName.trim() || isLoading}
          >
            {isLoading ? '⏳ Saving...' : buttonText}
          </button>
          {onSkip && (
            <button className="btn-skip" onClick={onSkip} disabled={isLoading}>
              Skip
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

export default ProfileSaveCard;
