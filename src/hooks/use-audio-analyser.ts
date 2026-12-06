"use client";

import { RefObject, useCallback, useEffect, useRef, useState } from "react";

interface AudioGraph {
  ctx: AudioContext;
  source: MediaElementAudioSourceNode;
  analyser: AnalyserNode;
}

// WeakMap ensures createMediaElementSource is never called twice for the same <audio> element
// (important under React 19 Strict Mode double-effects).
const audioGraphMap = new WeakMap<HTMLAudioElement, AudioGraph>();

function getOrCreateAudioGraph(el: HTMLAudioElement): AudioGraph | null {
  const existing = audioGraphMap.get(el);
  if (existing) return existing;

  const AudioCtx =
    typeof window !== "undefined"
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
      : undefined;

  if (!AudioCtx) return null;

  try {
    const ctx = new AudioCtx();
    const source = ctx.createMediaElementSource(el);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.8;

    source.connect(analyser);
    analyser.connect(ctx.destination);

    const graph: AudioGraph = { ctx, source, analyser };
    audioGraphMap.set(el, graph);
    return graph;
  } catch {
    return null;
  }
}

export function useAudioAnalyser(
  audioRef: RefObject<HTMLAudioElement | null>,
  isPlaying: boolean
) {
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const dataArrayRef = useRef<Uint8Array<ArrayBuffer> | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !isPlaying) return;

    const graph = getOrCreateAudioGraph(el);
    if (!graph) return;

    analyserRef.current = graph.analyser;
    if (
      !dataArrayRef.current ||
      dataArrayRef.current.length !== graph.analyser.frequencyBinCount
    ) {
      dataArrayRef.current = new Uint8Array(
        new ArrayBuffer(graph.analyser.frequencyBinCount)
      );
    }
    setAnalyser(graph.analyser);

    if (graph.ctx.state === "suspended") {
      graph.ctx.resume().catch(() => {});
    }
  }, [audioRef, isPlaying]);

  const getOutputVolume = useCallback((): number => {
    const node = analyserRef.current;
    const data = dataArrayRef.current;
    if (!node || !data) return 0;

    node.getByteFrequencyData(data);
    // Focus on speech frequency range (roughly bins 1..48 out of 128)
    const start = 1;
    const end = Math.min(48, data.length);
    let sum = 0;
    for (let i = start; i < end; i++) {
      sum += data[i];
    }
    const avg = sum / Math.max(1, end - start) / 255;
    return Math.min(1, Math.max(0, avg * 1.6));
  }, []);

  return { analyser, getOutputVolume };
}
