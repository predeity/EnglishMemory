// 브라우저 음성 합성(TTS)과 음성 인식(Web Speech API)

// 듣기: 미리 녹음한 고품질 음성 파일(public/audio)을 재생하고, 파일이 없거나 안 열리면 브라우저 음성으로 대신한다.

export type VoiceKey = 'f' | 'm';
const VOICE_KEY = 'weekly100.voice';

export function getVoice(): VoiceKey {
  return localStorage.getItem(VOICE_KEY) === 'm' ? 'm' : 'f';
}

export function setVoice(v: VoiceKey) {
  localStorage.setItem(VOICE_KEY, v);
}

export const canSpeak = typeof window !== 'undefined' && typeof Audio !== 'undefined';
const hasSynth = typeof window !== 'undefined' && 'speechSynthesis' in window;

function pickSynthVoice(): SpeechSynthesisVoice | undefined {
  const voices = speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
  return (
    voices.find(v => v.lang === 'en-US' && /Samantha|Google US|Natural|Aria|Jenny/i.test(v.name)) ??
    voices.find(v => v.lang === 'en-US') ??
    voices[0]
  );
}

function synth(text: string, rate: number): Promise<void> {
  return new Promise(resolve => {
    if (!hasSynth) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    const v = pickSynthVoice();
    if (v) u.voice = v;
    u.rate = rate;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}

let session = 0;
let audio: HTMLAudioElement | null = null;

function playFile(src: string, rate: number): Promise<boolean> {
  return new Promise(resolve => {
    const a = new Audio(src);
    audio = a;
    a.playbackRate = rate;
    a.onended = () => resolve(true);
    a.onerror = () => resolve(false);
    a.play().catch(() => resolve(false));
  });
}

export interface SpeakItem {
  passageId: number;
  index: number; // 문장 번호(0부터)
  text: string;
}

/** 문장들을 차례로 읽는다. onSentence(k)는 k번째 항목을 읽기 시작할 때 호출 */
export async function speak(items: SpeakItem[], rate = 1, onEnd?: () => void, onSentence?: (k: number) => void) {
  stopSpeaking();
  const my = ++session;
  const voice = getVoice();
  for (let k = 0; k < items.length; k++) {
    if (my !== session) return;
    onSentence?.(k);
    const it = items[k];
    const ok = await playFile(`/audio/${voice}/${it.passageId}-${it.index}.mp3`, rate);
    if (my !== session) return;
    if (!ok) await synth(it.text, rate);
  }
  if (my === session) onEnd?.();
}

export function stopSpeaking() {
  session++;
  if (audio) {
    audio.pause();
    audio = null;
  }
  if (hasSynth) speechSynthesis.cancel();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Recognition: any =
  typeof window !== 'undefined' ? (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition : undefined;

export const canListen = !!Recognition;

export interface Listener {
  stop: () => void;
}

/** 말하는 동안 인식 결과를 계속 넘겨 준다. 멈추면 onEnd 호출 */
export function listen(onText: (text: string) => void, onEnd: (error?: string) => void): Listener {
  const r = new Recognition();
  r.lang = 'en-US';
  r.continuous = true;
  r.interimResults = true;
  let finalText = '';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  r.onresult = (e: any) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      if (res.isFinal) finalText += res[0].transcript + ' ';
      else interim += res[0].transcript;
    }
    onText((finalText + interim).trim());
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  r.onerror = (e: any) => onEnd(e.error === 'not-allowed' ? '마이크 권한이 필요합니다' : e.error);
  r.onend = () => onEnd();
  r.start();
  return { stop: () => r.stop() };
}
