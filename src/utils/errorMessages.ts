/**
 * User-friendly error message mapping
 */

export interface UserError {
  title: string;
  message: string;
  action: string;
  isRetryable: boolean;
}

export function getUserErrorMessage(error: unknown): UserError {
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();

    if (error.name === 'AbortError') {
      return {
        title: 'Stopped',
        message: 'Response was stopped.',
        action: 'You can send another message.',
        isRetryable: false,
      };
    }

    if (msg.includes('network') || msg.includes('fetch') || msg.includes('failed to fetch')) {
      return {
        title: 'Connection Error',
        message: 'Could not reach the AI service.',
        action: 'Check your internet connection and try again.',
        isRetryable: true,
      };
    }

    if (msg.includes('timeout') || msg.includes('timed out')) {
      return {
        title: 'Request Timed Out',
        message: 'The AI took too long to respond.',
        action: 'Try again or use a smaller/faster model.',
        isRetryable: true,
      };
    }

    if (msg.includes('401') || msg.includes('unauthorized')) {
      return {
        title: 'Authentication Error',
        message: 'Your session may have expired.',
        action: 'Please refresh the page and try again.',
        isRetryable: false,
      };
    }

    if (msg.includes('429') || msg.includes('rate limit')) {
      return {
        title: 'Rate Limited',
        message: 'Too many requests sent.',
        action: 'Wait a moment and try again.',
        isRetryable: true,
      };
    }

    if (msg.includes('quota') || msg.includes('storage')) {
      return {
        title: 'Storage Full',
        message: 'Local storage is full.',
        action: 'Delete old profiles to free up space.',
        isRetryable: false,
      };
    }

    if (msg.includes('model') || msg.includes('not found')) {
      return {
        title: 'Model Error',
        message: 'The selected AI model is not available.',
        action: 'Select a different model and try again.',
        isRetryable: false,
      };
    }
  }

  return {
    title: 'Something Went Wrong',
    message: 'An unexpected error occurred.',
    action: 'Please try again.',
    isRetryable: true,
  };
}
