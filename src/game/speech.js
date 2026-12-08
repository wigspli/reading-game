// Read-aloud, using the speech voice built into the browser.
// It reads the passage only, never the answer choices.

let session = 0;

export function speechAvailable() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

function pickVoice() {
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find(v => v.lang === 'en-US' && /google|natural/i.test(v.name)) ||
    voices.find(v => v.lang === 'en-US') ||
    voices.find(v => v.lang && v.lang.startsWith('en')) ||
    null
  );
}

// Read sentences one at a time. onSentence(i) runs as each one starts.
export function readAloud(sentences, { onSentence = () => {}, onDone = () => {} } = {}) {
  if (!speechAvailable()) return;
  stopReading();
  const mine = ++session;
  const voice = pickVoice();
  let i = 0;
  const speakNext = () => {
    if (mine !== session) return;
    if (i >= sentences.length) {
      onDone();
      return;
    }
    const u = new SpeechSynthesisUtterance(sentences[i]);
    if (voice) u.voice = voice;
    u.lang = voice ? voice.lang : 'en-US';
    u.rate = 0.9;
    const index = i;
    u.onstart = () => mine === session && onSentence(index);
    u.onend = () => {
      i += 1;
      speakNext();
    };
    u.onerror = () => mine === session && onDone();
    window.speechSynthesis.speak(u);
  };
  speakNext();
}

export function stopReading() {
  session += 1;
  if (speechAvailable()) window.speechSynthesis.cancel();
}
