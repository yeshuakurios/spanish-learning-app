// Text-to-speech using the device's own voices (no network, no API key).
// Prefers a Mexican Spanish voice and falls back to any Spanish voice.
let cachedVoice = null;

function pickVoice() {
  if (cachedVoice) return cachedVoice;
  const voices = window.speechSynthesis?.getVoices?.() ?? [];
  cachedVoice = voices.find(v => v.lang === 'es-MX')
    ?? voices.find(v => v.lang.startsWith('es-'))
    ?? voices.find(v => v.lang.startsWith('es'))
    ?? null;
  return cachedVoice;
}

/** True when the device can read Spanish aloud (used to decide whether to ask listening questions). */
export function canSpeak() {
  return typeof window !== 'undefined' && Boolean(window.speechSynthesis) && typeof SpeechSynthesisUtterance !== 'undefined' && Boolean(pickVoice());
}

export function speak(text) {
  const synth = window.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return false;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'es-MX';
  u.rate = 0.9;
  const voice = pickVoice();
  if (voice) u.voice = voice;
  synth.speak(u);
  return true;
}

// Voices load asynchronously on some browsers; refresh the cache when they arrive.
window.speechSynthesis?.addEventListener?.('voiceschanged', () => { cachedVoice = null; });
