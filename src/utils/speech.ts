/**
 * Audio feedback utility using native Web Speech Synthesis API
 * Announces incoming transfers and POS webhook confirmations
 */

let isAudioEnabled = true;

export function setAudioEnabled(enabled: boolean) {
  isAudioEnabled = enabled;
}

export function getAudioEnabled(): boolean {
  return isAudioEnabled;
}

export function speakAlert(message: string): void {
  if (!isAudioEnabled) return;

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    console.log('[SpeechSynthesis unavailable]:', message);
    return;
  }

  try {
    // Cancel any previous utterance to avoid overlapping or delayed queues
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(message);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    // Pick English voice if available
    const voices = window.speechSynthesis.getVoices();
    const preferredVoice = voices.find(
      (v) => v.lang.startsWith('en') && (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Samantha'))
    ) || voices.find((v) => v.lang.startsWith('en')) || null;

    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    utterance.onerror = (e) => {
      console.warn('SpeechSynthesis error:', e);
    };

    window.speechSynthesis.speak(utterance);
  } catch (err) {
    console.warn('Failed to speak message:', err);
  }
}
