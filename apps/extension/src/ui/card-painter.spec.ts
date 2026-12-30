import { describe, expect, it } from 'vitest';
import { FakePen } from '../testing/post-fakes';
import { cardFile, paintCard } from './card-painter';

const words = (count: number) => Array.from({ length: count }, () => 'palavra').join(' ');

describe('paintCard', () => {
  it('writes the title and the numbered points in order', () => {
    const pen = FakePen.install();

    paintCard(document.createElement('canvas'), { title: 'Deadlock', points: ['um', 'dois'] });

    expect(pen.written.map(({ text }) => text)).toEqual(['Deadlock', '1', 'um', '2', 'dois']);
  });

  it('cuts long texts into lines and shrinks them until everything fits', () => {
    const pen = FakePen.install();
    const canvas = document.createElement('canvas');

    paintCard(canvas, { title: words(14), points: Array.from({ length: 5 }, () => words(14)) });

    const bottoms = pen.written.map(({ top, size }) => top + size);
    expect(pen.written.length).toBeGreaterThan(12);
    expect(Math.min(...pen.written.map(({ top }) => top))).toBeGreaterThan(0);
    expect(Math.max(...bottoms)).toBeLessThan(canvas.height);
  });

  it('becomes a picture to attach', () => {
    FakePen.install();

    expect(cardFile(document.createElement('canvas'))).toEqual({
      fileName: 'post.png',
      type: 'image/png',
      base64: 'Y2FyZA==',
    });
  });
});
