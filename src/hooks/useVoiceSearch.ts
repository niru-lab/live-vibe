import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';

type WebRecognition = {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
  start: () => void; stop: () => void;
};
type RecognitionCtor = new () => WebRecognition;
const webCtor = (): RecognitionCtor | null => {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export type VoiceSearchError = 'denied' | 'unavailable' | 'failed';
const MAX_LISTEN_MS = 10000;

/**
 * Voice search (German): native iOS/Android via @capacitor-community/speech-recognition,
 * browsers with the Web Speech API otherwise. `onText` receives the live transcript.
 */
export function useVoiceSearch(onText: (text: string) => void, onError: (e: VoiceSearchError) => void) {
  const native = Capacitor.isNativePlatform();
  const supported = native || !!webCtor();
  const [listening, setListening] = useState(false);
  const webRec = useRef<WebRecognition | null>(null);
  const timer = useRef<number | null>(null);
  const cleanups = useRef<Array<() => void>>([]);
  const textRef = useRef(onText); textRef.current = onText;
  const errRef = useRef(onError); errRef.current = onError;

  const finish = useCallback(() => {
    if (timer.current) { window.clearTimeout(timer.current); timer.current = null; }
    cleanups.current.forEach((c) => c()); cleanups.current = [];
    setListening(false);
  }, []);

  const stop = useCallback(async () => {
    if (native) {
      const { SpeechRecognition } = await import('@capacitor-community/speech-recognition');
      await SpeechRecognition.stop().catch(() => undefined);
    } else {
      webRec.current?.stop();
    }
    finish();
  }, [native, finish]);

  const start = useCallback(async () => {
    if (listening) return stop();
    try {
      if (native) {
        const { SpeechRecognition } = await import('@capacitor-community/speech-recognition');
        const { available } = await SpeechRecognition.available();
        if (!available) return errRef.current('unavailable');
        const perm = await SpeechRecognition.requestPermissions();
        if (perm.speechRecognition !== 'granted') return errRef.current('denied');
        const partial = await SpeechRecognition.addListener('partialResults', ({ matches }) => {
          if (matches?.[0]) textRef.current(matches[0]);
        });
        const state = await SpeechRecognition.addListener('listeningState', ({ status }) => {
          if (status === 'stopped') finish();
        });
        cleanups.current.push(() => void partial.remove(), () => void state.remove());
        setListening(true);
        await SpeechRecognition.start({ language: 'de-DE', partialResults: true, popup: false, maxResults: 1 });
      } else {
        const Ctor = webCtor();
        if (!Ctor) return errRef.current('unavailable');
        const rec = new Ctor();
        rec.lang = 'de-DE'; rec.interimResults = true; rec.continuous = false;
        rec.onresult = (e) => {
          const text = Array.from(e.results).map((r) => r[0]?.transcript ?? '').join(' ').trim();
          if (text) textRef.current(text);
        };
        rec.onerror = (e) => { errRef.current(e.error === 'not-allowed' ? 'denied' : 'failed'); finish(); };
        rec.onend = () => finish();
        webRec.current = rec;
        setListening(true);
        rec.start();
      }
      timer.current = window.setTimeout(() => void stop(), MAX_LISTEN_MS);
    } catch {
      finish();
      errRef.current('failed');
    }
  }, [listening, native, stop, finish]);

  useEffect(() => () => { void stop(); }, [stop]);

  return { supported, listening, toggle: start };
}
