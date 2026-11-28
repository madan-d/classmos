import React, { useState, useEffect } from 'react';
import { KeyRound, Eye, EyeOff, ExternalLink, Trash2, CheckCircle, X } from 'lucide-react';
import { getGeminiApiKey, setGeminiApiKey, clearGeminiApiKey } from '../services/config';

interface GeminiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onKeyChanged: () => void;
}

const GeminiKeyModal: React.FC<GeminiKeyModalProps> = ({ isOpen, onClose, onKeyChanged }) => {
  const [inputKey, setInputKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [savedKeyExists, setSavedKeyExists] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      const existing = getGeminiApiKey();
      setInputKey(existing);
      setSavedKeyExists(Boolean(existing));
      setError('');
      setShowKey(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputKey.trim();
    if (!trimmed) {
      setError('Please paste a valid Gemini API key, or click "Skip for now".');
      return;
    }
    setGeminiApiKey(trimmed);
    setSavedKeyExists(true);
    onKeyChanged();
    onClose();
  };

  const handleClear = () => {
    clearGeminiApiKey();
    setInputKey('');
    setSavedKeyExists(false);
    onKeyChanged();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in">
      <div className="bg-duo-card border-2 border-duo-border rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden animate-in zoom-in-95">
        {/* Header */}
        <div className="p-6 border-b-2 border-duo-border flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-duo-blue/20 border-2 border-duo-blue/40 flex items-center justify-center">
              <KeyRound className="text-duo-blue" size={22} />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-white">Your Gemini API Key</h2>
              <p className="text-xs font-bold uppercase tracking-widest text-duo-muted">
                {savedKeyExists ? 'Key Saved in Browser' : 'Required for AI Features'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-duo-border rounded-xl transition-colors text-duo-muted hover:text-white"
            aria-label="Close modal"
          >
            <X size={22} />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSave} className="p-6 space-y-5">
          <div className="bg-duo-bg border-2 border-duo-border rounded-2xl p-4 space-y-2 text-sm">
            <p className="text-duo-text font-semibold leading-relaxed">
              This portfolio demo does not bundle a shared API key. Enter your own Google Gemini key to power{' '}
              <span className="text-duo-green font-bold">AI quizzes</span>,{' '}
              <span className="text-duo-blue font-bold">course generation</span>, and the{' '}
              <span className="text-duo-yellow font-bold">AI Tutor</span>.
            </p>
            <p className="text-duo-muted text-xs font-bold">
              Stored only in your browser&apos;s localStorage - never saved to our database.
            </p>
          </div>

          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 text-sm font-extrabold text-duo-blue hover:text-duo-blueHover transition-colors"
          >
            Get a free Gemini API key from Google AI Studio
            <ExternalLink size={15} />
          </a>

          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-widest text-duo-muted">
              Gemini API Key
            </label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={inputKey}
                onChange={(e) => {
                  setInputKey(e.target.value);
                  setError('');
                }}
                placeholder="AIza..."
                className="w-full bg-duo-bg border-2 border-duo-border rounded-xl px-4 py-3 pr-12 text-white placeholder-duo-muted font-mono text-sm focus:outline-none focus:border-duo-blue"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-duo-muted hover:text-white p-1"
                aria-label={showKey ? 'Hide key' : 'Show key'}
              >
                {showKey ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {savedKeyExists && (
              <p className="text-xs font-bold text-duo-green flex items-center gap-1.5">
                <CheckCircle size={14} /> A key is currently configured in this browser.
              </p>
            )}
            {error && (
              <p className="text-xs font-bold text-duo-red bg-duo-red/10 p-2 rounded-lg">{error}</p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="submit"
              className="flex-1 py-3 bg-duo-green hover:bg-duo-greenHover text-white font-extrabold rounded-xl border-b-4 border-green-700 active:border-b-0 active:translate-y-1 transition-all uppercase tracking-widest text-sm"
            >
              Save Key
            </button>
            {savedKeyExists && (
              <button
                type="button"
                onClick={handleClear}
                className="px-4 py-3 bg-duo-bg hover:bg-duo-red/15 text-duo-red border-2 border-duo-border hover:border-duo-red/40 font-extrabold rounded-xl transition-all uppercase tracking-widest text-xs flex items-center justify-center gap-2"
              >
                <Trash2 size={16} />
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-3 bg-duo-bg hover:bg-duo-border/60 text-duo-muted hover:text-white border-2 border-duo-border font-extrabold rounded-xl transition-all uppercase tracking-widest text-xs"
            >
              Skip for now
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default GeminiKeyModal;
