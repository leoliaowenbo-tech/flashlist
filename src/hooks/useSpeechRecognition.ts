import { useState, useEffect, useRef, useCallback } from 'react';

declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
    electronAPI?: {
      isElectron: boolean;
      platform: string;
      triggerWinVoiceTyping?: () => Promise<{ success: boolean; message?: string }>;
      openMicSettings?: () => Promise<boolean>;
    };
    webkit?: {
      messageHandlers?: {
        nativeSpeech?: {
          postMessage: (msg: any) => void;
        };
      };
    };
    onNativeSpeechResult?: (text: string, isFinal: boolean) => void;
    onNativeSpeechError?: (error: string) => void;
  }
}

export interface UseSpeechRecognitionReturn {
  isListening: boolean;
  transcript: string;
  isSupported: boolean;
  isWinVoiceTyping: boolean;
  error: string | null;
  startListening: () => void;
  stopListening: () => void;
  resetTranscript: () => void;
  openMicSettings: () => void;
}

export function useSpeechRecognition(onFinalTranscript?: (text: string) => void): UseSpeechRecognitionReturn {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const webRecognitionRef = useRef<any>(null);

  const isNativeMacApp =
    typeof window !== 'undefined' &&
    Boolean(window.webkit?.messageHandlers?.nativeSpeech);

  const isWinElectron =
    typeof window !== 'undefined' &&
    Boolean(window.electronAPI?.isElectron && window.electronAPI?.platform === 'win32');

  const isBrowserSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const isSupported = isNativeMacApp || isWinElectron || isBrowserSupported;

  useEffect(() => {
    window.onNativeSpeechResult = (text: string, isFinal: boolean) => {
      setTranscript(text);
      setError(null);
      if (isFinal) {
        setIsListening(false);
        if (onFinalTranscript) {
          onFinalTranscript(text);
        }
      }
    };

    window.onNativeSpeechError = (errMsg: string) => {
      setError(errMsg);
      setIsListening(false);
    };

    return () => {
      delete window.onNativeSpeechResult;
      delete window.onNativeSpeechError;
    };
  }, [onFinalTranscript]);

  useEffect(() => {
    // macOS 原生 App 与 Windows Electron 均走系统原生语音，不启用依赖 Google 的 Web Speech API
    if (isNativeMacApp || isWinElectron || !isBrowserSupported) return;

    const SpeechRecognitionConstructor = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognitionConstructor();

    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'zh-CN';

    recognition.onstart = () => {
      setIsListening(true);
      setError(null);
    };

    recognition.onresult = (event: any) => {
      let currentInterim = '';
      let finalSpeech = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const item = event.results[i];
        if (item.isFinal) {
          finalSpeech += item[0].transcript;
        } else {
          currentInterim += item[0].transcript;
        }
      }

      const fullTranscript = finalSpeech || currentInterim;
      setTranscript(fullTranscript);

      if (finalSpeech && onFinalTranscript) {
        onFinalTranscript(finalSpeech);
      }
    };

    recognition.onerror = (event: any) => {
      if (event.error === 'not-allowed') {
        setError('麦克风权限未开启，请在系统或浏览器设置中允许使用麦克风');
      } else if (event.error === 'audio-capture') {
        setError('未检测到可用麦克风设备，请检查麦克风连接与系统设置');
      } else if (event.error === 'network') {
        setError('浏览器语音服务连接失败（国内建议使用 Edge 浏览器，或按 Win + H 使用系统语音听写）');
      } else if (event.error === 'service-not-allowed') {
        setError('当前环境限制了浏览器语音服务，请按 Win + H 使用系统原生语音听写');
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        setError(`语音提示: ${event.error}`);
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    webRecognitionRef.current = recognition;

    return () => {
      if (webRecognitionRef.current) {
        webRecognitionRef.current.abort();
      }
    };
  }, [isNativeMacApp, isWinElectron, isBrowserSupported, onFinalTranscript]);

  const startListening = useCallback(() => {
    setError(null);
    setTranscript('');
    setIsListening(true);

    if (isNativeMacApp) {
      try {
        window.webkit?.messageHandlers?.nativeSpeech?.postMessage('start');
      } catch (e: any) {
        setError(`无法连接原生语音模块: ${e.message}`);
        setIsListening(false);
      }
      return;
    }

    if (isWinElectron) {
      const trigger = window.electronAPI?.triggerWinVoiceTyping;
      if (!trigger) {
        setError('请按键盘 Win + H 键开启 Windows 系统语音听写');
        setIsListening(false);
        return;
      }
      trigger()
        .then((res) => {
          if (!res?.success) {
            setError(res?.message || '请直接按键盘 Win + H 开启 Windows 语音听写');
            setIsListening(false);
          }
        })
        .catch(() => {
          setError('请直接按键盘 Win + H 开启 Windows 语音听写');
          setIsListening(false);
        });
      return;
    }

    if (isBrowserSupported) {
      try {
        webRecognitionRef.current?.start();
      } catch (e) {
        console.warn('Web speech error', e);
      }
    } else {
      setError('当前环境不支持语音识别，可按 Win + H 使用系统语音听写');
      setIsListening(false);
    }
  }, [isNativeMacApp, isWinElectron, isBrowserSupported]);

  const stopListening = useCallback(() => {
    setIsListening(false);

    if (isNativeMacApp) {
      try {
        window.webkit?.messageHandlers?.nativeSpeech?.postMessage('stop');
      } catch (e) {
        console.warn('Native speech stop error', e);
      }
      return;
    }

    if (isWinElectron) {
      // Windows 语音听写条支持点击关闭或按 Esc 退出，这里直接重置前端状态
      return;
    }

    if (webRecognitionRef.current) {
      try {
        webRecognitionRef.current.stop();
      } catch (e) {
        console.warn('Web speech stop error', e);
      }
    }
  }, [isNativeMacApp, isWinElectron]);

  const resetTranscript = useCallback(() => {
    setTranscript('');
  }, []);

  const openMicSettings = useCallback(() => {
    window.electronAPI?.openMicSettings?.();
  }, []);

  return {
    isListening,
    transcript,
    isSupported,
    isWinVoiceTyping: isWinElectron,
    error,
    startListening,
    stopListening,
    resetTranscript,
    openMicSettings,
  };
}
