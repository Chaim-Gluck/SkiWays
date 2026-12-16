import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ResortGraph, TextRef, TimingMode } from '../types/domain';
import type { useStatusPreview } from './useStatusPreview';
import {
  trialDecision, usableTrialAssessment, type TrialAssessment, type TrialPresentation,
} from './statusTrial';

export interface ReviewedTrialSpec<T, A extends TrialAssessment> extends TrialPresentation<A> {
  assess: (snapshot: T | null, graph: ResortGraph | null, at: number) => A;
}

const DISABLED_PRESENTATION: TrialPresentation<TrialAssessment> = {
  sourceId: 'local-status-trial',
  reasonKey: () => 'statusTrial.reason.no-report',
  appliedKey: () => 'statusTrial.noReviewed',
  navKey: () => 'statusTrial.navUnverified',
  noReviewedKey: 'statusTrial.noReviewed', unverifiedKey: 'statusTrial.navUnverified',
};

/** Source-specific assessment, shared activation/expiry behavior. Never persists source closures. */
export function useReviewedStatusTrial<T, A extends TrialAssessment>(
  resortId: string, graph: ResortGraph | null,
  preview: ReturnType<typeof useStatusPreview<T>>,
  spec: ReviewedTrialSpec<T, A> | null, empty: A, optedIn?: boolean,
) {
  const { available, snapshot, error, snapshotBlocked, busy, now, setNow, refresh } = preview;
  const [enabledFor, setEnabledFor] = useState<string | null>(null);
  const enabled = !!spec && available && (optedIn ?? (import.meta.env.DEV && enabledFor === resortId));
  const presentation: TrialPresentation<A> = spec ?? DISABLED_PRESENTATION;
  useEffect(() => { setEnabledFor(null); }, [resortId]);
  const activeSnapshot = optedIn !== undefined && snapshotBlocked ? null : snapshot;
  const assessment = useMemo(() => (
    available && spec ? spec.assess(activeSnapshot, graph, now) : empty
  ), [available, spec, activeSnapshot, graph, now, empty]);
  const usableReport = usableTrialAssessment(assessment, now);
  const decision = useMemo(
    () => trialDecision(assessment, enabled, 'now', now, presentation),
    [assessment, enabled, now, presentation],
  );
  // A fresh assessment at every action is required after tab sleep or a local-day rollover.
  const current = useCallback((mode: TimingMode = 'now', at = Date.now()) => {
    if (!available || !enabled || !spec) {
      return trialDecision(empty, false, mode, at, presentation);
    }
    setNow(at);
    return trialDecision(spec.assess(activeSnapshot, graph, at), true, mode, at, presentation);
  }, [available, enabled, spec, empty, presentation, activeSnapshot, graph, setNow]);
  const setEnabled = useCallback((value: boolean) => {
    if (!import.meta.env.DEV || !available) return;
    setEnabledFor(value ? resortId : null);
    setNow(Date.now());
  }, [available, resortId, setNow]);
  const eligibilityNotice: TextRef = {
    key: assessment.reason === 'ready' && !usableReport
      ? presentation.noReviewedKey : presentation.reasonKey(assessment.reason),
  };
  const navNotice: TextRef = {
    key: usableReport ? presentation.navKey(assessment.refreshRecommended) : presentation.unverifiedKey,
  };
  return {
    available, snapshot, error, busy, now, refresh, enabled, setEnabled, assessment, usableReport,
    current, keys: decision.keys, signature: decision.signature, sourceId: presentation.sourceId,
    eligibilityNotice, navNotice,
  };
}
