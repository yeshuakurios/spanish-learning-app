// Text-to-speech using the device's own voices (no network, no API key).
// Prefers a voice for the learner's course (Mexican, or Puerto Rican) and falls back to any Spanish voice.
// Devices rarely ship an es-PR voice, so Puerto Rican falls back to es-US (Caribbean-leaning) before es-MX.
const ACCENTS = { mexican: ['es-MX', 'es-US'], 'puerto-rican': ['es-PR', 'es-US', 'es-MX'] };
let accent = ACCENTS.mexican;
let cachedVoice = null;

/** Choose the accent for a course id and forget the cached voice. */
export function setAccent(courseId) {
  accent = ACCENTS[courseId] ?? ACCENTS.mexican;
  cachedVoice = null;
}

function pickVoice() {
  if (cachedVoice) return cachedVoice;
  const voices = window.speechSynthesis?.getVoices?.() ?? [];
  const preferred = accent.map(lang => voices.find(v => v.lang.replace('_', '-') === lang)).find(Boolean);
  cachedVoice = preferred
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
  u.lang = accent[0];
  u.rate = 0.9;
  const voice = pickVoice();
  if (voice) u.voice = voice;
  synth.speak(u);
  return true;
}

// Voices load asynchronously on some browsers; refresh the cache when they arrive.
window.speechSynthesis?.addEventListener?.('voiceschanged', () => { cachedVoice = null; });
