/**
 * ProfileSaveCard Component
 * Card UI for saving Why or Ikigai profiles
 */

import { memo, useState, ChangeEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import { LIMITS, validateProfileName } from '../utils';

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
  const [validationError, setValidationError] = useState('');

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    onNameChange(value);
    if (value.trim()) {
      const result = validateProfileName(value);
      setValidationError(result.valid ? '' : (result.error || ''));
    } else {
      setValidationError('');
    }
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
            maxLength={LIMITS.PROFILE_NAME_MAX}
          />
          {validationError && (
            <span style={{ color: '#e53935', fontSize: '0.75rem', marginTop: '2px' }}>
              {validationError}
            </span>
          )}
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
