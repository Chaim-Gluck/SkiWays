import { useCallback, useEffect, useRef, useState } from 'react';
import type { LiveLocation } from './useLiveLocation';
import { SkiSpeedMatcher } from '../routing/skiSpeedMatching';
import { addSample, emptyMeasured, loadMeasured, saveMeasured } from '../state/measuredSpeeds';
import type { ResortGraph } from '../types/domain';

export function useMeasuredSkiing(graph: ResortGraph | null, live: LiveLocation, simulated: boolean) {
  const { tracking, position } = live;
  const [measured, setMeasured] = useState(loadMeasured);
  const persisted = useRef(measured);
  const matcher = useRef<{ graph: ResortGraph; value: SkiSpeedMatcher } | null>(null);
  const lastPosition = useRef(position);
  const visibleSince = useRef(0);

  useEffect(() => {
    const resetEvidence = () => {
      visibleSince.current = Date.now();
      matcher.current?.value.reset();
    };
    document.addEventListener('visibilitychange', resetEvidence);
    window.addEventListener('pagehide', resetEvidence);
    return () => {
      document.removeEventListener('visibilitychange', resetEvidence);
      window.removeEventListener('pagehide', resetEvidence);
    };
  }, []);

  useEffect(() => {
    if (matcher.current?.graph !== graph) matcher.current = null;
    const freshPosition = position !== lastPosition.current;
    lastPosition.current = position;
    if (!graph || !tracking || simulated || document.visibilityState !== 'visible') {
      matcher.current?.value.reset();
      return;
    }
    if (!position || !freshPosition || position.ts < visibleSince.current) return;
    matcher.current ??= { graph, value: new SkiSpeedMatcher(graph.edges) };
    const color = matcher.current.value.sample(position, Date.now());
    const speed = position.speed;
    if (color && speed != null) setMeasured(previous => addSample(previous, color, speed));
  }, [graph, tracking, position, simulated]);

  useEffect(() => {
    if (persisted.current === measured) return;
    saveMeasured(measured);
    persisted.current = measured;
  }, [measured]);

  const reset = useCallback(() => {
    matcher.current?.value.reset();
    setMeasured(emptyMeasured());
  }, []);

  return { measured, reset };
}
