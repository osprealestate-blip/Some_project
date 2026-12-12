/** Screen-space label spacing for the map's "nearby" pins. Pure geometry, so it can be tested without a map. */
export type Box = { x: number; y: number; w: number; h: number };

const hit = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** For each label (in order), how many pixels to move it down so it covers no obstacle (the pins) and no earlier label.
 *  Labels keep their order, so the result is stable. Gives up after a few steps rather than pushing a label far away. */
export function declutter(obstacles: Box[], labels: Box[], gap = 4, maxShift = 140): number[] {
  const placed: Box[] = [];
  return labels.map((l) => {
    let dy = 0;
    for (let i = 0; i < 40 && dy <= maxShift; i++) {
      const cur = { ...l, y: l.y + dy };
      const blocker = [...obstacles, ...placed].find((o) => hit(cur, o));
      if (!blocker) break;
      dy = blocker.y + blocker.h + gap - l.y;
    }
    if (dy > maxShift) dy = 0;
    placed.push({ ...l, y: l.y + dy });
    return dy;
  });
}
