// The user's own time, which nobody recorded: short pauses of an agent are
// time they read its answer and wrote the next prompt.

import type { Session, Stretch } from "./work";

/** The user's time before each stretch: what they read and wrote. In parallel sessions it counts once. */
export function ownTimes(sessions: Session[], pause: number): Map<Stretch, [from: number, to: number]> {
  const gaps: { stretch: Stretch; from: number }[] = [];
  for (const { stretches } of sessions) {
    for (const [at, stretch] of stretches.entries()) {
      const from = stretches[at - 1]?.ended;
      if (from !== undefined && stretch.began > from && stretch.began - from <= pause) gaps.push({ stretch, from });
    }
  }
  gaps.sort((a, b) => a.stretch.began - b.stretch.began);
  const times = new Map<Stretch, [number, number]>();
  let counted = 0;
  for (const { stretch, from } of gaps) {
    const start = Math.max(from, counted);
    if (stretch.began <= start) continue;
    times.set(stretch, [start, stretch.began]);
    counted = stretch.began;
  }
  return times;
}
