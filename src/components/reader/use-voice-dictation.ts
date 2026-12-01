"use client";

import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";

export function useVoiceDictation(onTranscript: (text: string) => void) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const transcribeBlob = useCallback(
    async (blob: Blob, filename = "dictation.webm") => {
      if (blob.size < 100) return;
      setIsTranscribing(true);
      try {
        const form = new FormData();
        form.append("file", blob, filename);
        const res = await fetch("/api/ai/transcribe", {
          method: "POST",
          body: form,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          toast.error(data.error || "Dictation failed");
          return;
        }
        if (data.text) {
          onTranscript(data.text);
          toast.success("Dictation inserted");
        } else {
          toast.info("No speech detected");
        }
      } catch {
        toast.error("Could not reach transcription service");
      } finally {
        setIsTranscribing(false);
      }
    },
    [onTranscript]
  );

  // Fallback for mobile browsers on HTTP LAN origins (e.g. Samsung Internet on http://10.0.x.x)
  // where navigator.mediaDevices is blocked by browser secure-context rules.
  const startNativeCaptureFallback = useCallback(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "audio/*";
    input.setAttribute("capture", "microphone");
    input.style.display = "none";

    input.onchange = () => {
      const file = input.files?.[0];
      input.remove();
      if (file) {
        void transcribeBlob(file, file.name || "dictation.m4a");
      }
    };

    document.body.appendChild(input);
    input.click();
  }, [transcribeBlob]);

  const stop = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop();
    }
    setIsRecording(false);
  }, []);

  const start = useCallback(async () => {
    const hasMediaRecorder =
      typeof window !== "undefined" &&
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== "undefined";

    if (!hasMediaRecorder) {
      startNativeCaptureFallback();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : MediaRecorder.isTypeSupported("audio/mp4")
            ? "audio/mp4"
            : "";

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        const type = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        const ext = type.includes("mp4") ? "m4a" : "webm";
        await transcribeBlob(blob, `dictation.${ext}`);
      };

      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      toast.error("Microphone permission denied");
    }
  }, [startNativeCaptureFallback, transcribeBlob]);

  const toggle = useCallback(() => {
    if (isRecording) stop();
    else void start();
  }, [isRecording, start, stop]);

  return { isRecording, isTranscribing, toggle, stop };
}
