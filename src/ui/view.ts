import type { FearGreedReading } from '../analytics/buildView';
import type { cycleStats } from '../analytics/cycle';
import type { Briefing, Lens, Scenario, Snapshot, Stance } from '../analytics/decision';
import type { Composite, Signal } from '../analytics/evidence';
import type { findZones } from '../analytics/levels';
import type { Reversal } from '../analytics/reversal';

export interface View {
  fearGreed: FearGreedReading | null;
  cycle: ReturnType<typeof cycleStats>;
  rev: Reversal | null;
  zones: ReturnType<typeof findZones>;
  signals: Signal[];
  comp: Composite;
  lenses: Lens[];
  stance: Stance;
  brief: Briefing[];
  snap: Snapshot;
  scenarios: Scenario[];
}
