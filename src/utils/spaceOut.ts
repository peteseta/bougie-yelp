interface Box {
  /** Where it would like its top to be. */
  y: number;
  height: number;
}

/**
 * Places boxes in a column without overlaps, each as close as possible to where
 * it wants to be. Boxes that would collide share the shift, up as well as down.
 */
export default function spaceOut(boxes: Box[], gap: number): number[] {
  const groups: { sum: number; offsets: number[]; height: number }[] = [];
  const topOf = (group: (typeof groups)[number]) =>
    Math.max(0, group.sum / group.offsets.length);

  for (const { y, height } of boxes) {
    groups.push({ sum: y, offsets: [0], height });
    while (groups.length > 1) {
      const last = groups[groups.length - 1];
      const above = groups[groups.length - 2];
      const shift = above.height + gap;
      if (topOf(above) + shift <= topOf(last)) break;
      groups.pop();
      above.sum += last.sum - shift * last.offsets.length;
      above.offsets.push(...last.offsets.map((offset) => offset + shift));
      above.height = shift + last.height;
    }
  }
  return groups.flatMap((group) =>
    group.offsets.map((offset) => topOf(group) + offset),
  );
}
