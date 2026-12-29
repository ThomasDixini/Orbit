import { DayPiece } from './day-clock';

type Span = Pick<DayPiece, 'start' | 'end'>;

/** Drawn pixel position of a minute of the timeline. */
export type TimelineScale = (minute: number) => number;

/** A moment where some block starts or ends, with the pixel it is drawn at. */
interface Anchor {
  readonly minute: number;
  readonly pixel: number;
}

/**
 * A time scale on which every block is at least `minHeight` pixels tall, so a 15 minute block can
 * still be read. Only the stretches holding a block that would be too short grow, evenly along that
 * block; positions never go backwards, so blocks that did not overlap still do not.
 * @example timelineScale([{ start: 0, end: 15 }], 0.8, 32)(60) // 68: the first 15 minutes took 32px, not 12
 */
export function timelineScale(
  spans: readonly Span[],
  pixelsPerMinute: number,
  minHeight: number,
): TimelineScale {
  const anchors = anchorsFor(spans, pixelsPerMinute, minHeight);
  return (minute) => pixelAt(anchors, minute, pixelsPerMinute);
}

/** Walks the starts and ends in time order, adding up the height of each stretch between two. */
function anchorsFor(spans: readonly Span[], pixelsPerMinute: number, minHeight: number): Anchor[] {
  const minutes = [...new Set([0, ...spans.flatMap(({ start, end }) => [start, end])])].sort(
    (first, second) => first - second,
  );
  // A block ended minutes into the day reaches above its start: the drawing begins there, not at 0.
  let pixel = 0;
  return minutes.map((minute, index) => {
    const from = minutes[index - 1] ?? minute;
    pixel += (minute - from) * densityOf(spans, from, minute, pixelsPerMinute, minHeight);
    return { minute, pixel };
  });
}

/** Pixels per minute of a stretch: what the shortest block running through it needs. */
function densityOf(
  spans: readonly Span[],
  from: number,
  to: number,
  pixelsPerMinute: number,
  minHeight: number,
): number {
  const needed = spans
    .filter(({ start, end }) => start <= from && end >= to && start < end)
    .map(({ start, end }) => minHeight / (end - start));
  return Math.max(pixelsPerMinute, ...needed);
}

/** Between two anchors time spreads evenly; before the first and after the last it runs as usual. */
function pixelAt(anchors: readonly Anchor[], minute: number, pixelsPerMinute: number): number {
  const next = anchors.findIndex((anchor) => anchor.minute >= minute);
  const from = next === -1 ? anchors[anchors.length - 1] : anchors[Math.max(0, next - 1)];
  const to = next > 0 ? anchors[next] : undefined;
  if (to === undefined) return from.pixel + (minute - from.minute) * pixelsPerMinute;
  const share = (minute - from.minute) / (to.minute - from.minute);
  return from.pixel + share * (to.pixel - from.pixel);
}
