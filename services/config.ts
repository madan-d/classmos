const GEMINI_KEY_STORAGE_KEY = 'classmos_gemini_api_key';
const KEY_PROMPT_DISMISSED_KEY = 'classmos_gemini_key_prompt_dismissed';

export const DEMO_ACCOUNTS = {
  student: {
    email: 'demo.student@classmos.app',
    password: 'ClassmosDemo@123',
    defaultName: 'Demo Student',
  },
  teacher: {
    email: 'demo.teacher@classmos.app',
    password: 'ClassmosDemo@123',
    defaultName: 'Demo Teacher',
  },
} as const;

export const API_BASE_URL: string = (
  import.meta.env.VITE_API_URL || 'http://localhost:8000'
).replace(/\/+$/, '');

export const getGeminiApiKey = (): string => {
  try {
    return (localStorage.getItem(GEMINI_KEY_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
};

export const setGeminiApiKey = (apiKey: string): void => {
  try {
    const trimmed = apiKey.trim();
    if (trimmed) {
      localStorage.setItem(GEMINI_KEY_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(GEMINI_KEY_STORAGE_KEY);
    }
  } catch (e) {
    console.error('Failed to save Gemini API key', e);
  }
};

export const clearGeminiApiKey = (): void => {
  try {
    localStorage.removeItem(GEMINI_KEY_STORAGE_KEY);
  } catch (e) {
    console.error('Failed to clear Gemini API key', e);
  }
};

export const hasGeminiApiKey = (): boolean => Boolean(getGeminiApiKey());

export const hasDismissedKeyPrompt = (): boolean => {
  try {
    return sessionStorage.getItem(KEY_PROMPT_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
};

export const setDismissedKeyPrompt = (): void => {
  try {
    sessionStorage.setItem(KEY_PROMPT_DISMISSED_KEY, 'true');
  } catch {
    // ignore storage errors
  }
};
