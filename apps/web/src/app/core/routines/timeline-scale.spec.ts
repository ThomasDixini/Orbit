import { timelineScale } from './timeline-scale';

/** 48px per hour, as on the Today timeline. */
const PIXELS_PER_MINUTE = 0.8;
const MIN_HEIGHT = 32;

describe('timelineScale', () => {
  it('keeps the usual scale when every block is tall enough', () => {
    const at = timelineScale([{ start: 0, end: 60 }], PIXELS_PER_MINUTE, MIN_HEIGHT);

    expect([at(0), at(30), at(60), at(120)]).toEqual([0, 24, 48, 96]);
  });

  it('grows a short block to the minimum and moves what follows down', () => {
    const spans = [
      { start: 0, end: 15 },
      { start: 15, end: 75 },
    ];
    const at = timelineScale(spans, PIXELS_PER_MINUTE, MIN_HEIGHT);

    expect([at(0), at(15), at(75)]).toEqual([0, 32, 80]);
  });

  it('gives each of several short blocks in a row its own room', () => {
    const spans = [
      { start: 0, end: 15 },
      { start: 15, end: 30 },
      { start: 30, end: 45 },
    ];
    const at = timelineScale(spans, PIXELS_PER_MINUTE, MIN_HEIGHT);

    expect([at(15), at(30), at(45)]).toEqual([32, 64, 96]);
  });

  it('stretches a long block running alongside a short one, without shrinking it', () => {
    const spans = [
      { start: 0, end: 120 },
      { start: 60, end: 75 },
    ];
    const at = timelineScale(spans, PIXELS_PER_MINUTE, MIN_HEIGHT);

    expect([at(60), at(75), at(120)]).toEqual([48, 80, 116]);
  });

  it('spreads the minutes inside a stretched block evenly', () => {
    const at = timelineScale([{ start: 60, end: 70 }], PIXELS_PER_MINUTE, MIN_HEIGHT);

    expect([at(60), at(65), at(70)]).toEqual([48, 64, 80]);
  });

  // Regression: all the room went to the last minutes, so a block starting there rose far above "now".
  it('spreads the room evenly along a short block another one starts during', () => {
    const spans = [
      { start: 0, end: 20 },
      { start: 15, end: 120 },
    ];
    const at = timelineScale(spans, PIXELS_PER_MINUTE, 40);

    expect([at(15), at(20)]).toEqual([30, 40]);
  });

  it('gives no room to a block with no length', () => {
    const at = timelineScale([{ start: 30, end: 30 }], PIXELS_PER_MINUTE, MIN_HEIGHT);

    expect(at(30)).toBe(24);
  });

  // Regression: a block reaching above the start of the day was drawn above the timeline.
  it('begins at the earliest block when it starts before the day', () => {
    const at = timelineScale([{ start: -30, end: 10 }], PIXELS_PER_MINUTE, MIN_HEIGHT);

    expect([at(-30), at(0), at(10)]).toEqual([0, 24, 32]);
  });
});
