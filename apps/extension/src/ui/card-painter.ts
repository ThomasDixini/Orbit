import { PageFile } from '../domain/page-file';
import { PostCard } from '../domain/post';

const [WIDTH, HEIGHT, MARGIN] = [1080, 1350, 96];
const [BACKGROUND, ACCENT, TITLE_COLOR, POINT_COLOR] = ['#0f172a', '#38bdf8', '#f8fafc', '#cbd5e1'];
const [TITLE_SIZE, POINT_SIZE, INDENT] = [88, 48, 72];
const LINE_HEIGHT = 1.25;
const SCALES = [1, 0.9, 0.8, 0.7, 0.6];

/** A text already cut into lines, with its letters' size. */
interface Block {
  readonly lines: readonly string[];
  readonly size: number;
  readonly left: number;
  readonly color: string;
  /** Free space under it. */
  readonly gap: number;
}

/** Draws the image of a post in the size LinkedIn shows tallest in the feed. */
export function paintCard(canvas: HTMLCanvasElement, card: PostCard): void {
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const pen = canvas.getContext('2d');
  if (pen === null)
    throw new Error('Expected a canvas that can be drawn on, received one that cannot');
  pen.fillStyle = BACKGROUND;
  pen.fillRect(0, 0, WIDTH, HEIGHT);
  pen.textBaseline = 'top';
  const blocks = fitted(pen, card);
  let top = (HEIGHT - heightOf(blocks)) / 2;
  for (const [index, block] of blocks.entries()) {
    top = paintBlock(pen, block, top, index);
  }
}

/** The drawn image as a file to attach. */
export function cardFile(canvas: HTMLCanvasElement): PageFile {
  const base64 = canvas.toDataURL('image/png').split(',')[1];
  return { fileName: 'post.png', type: 'image/png', base64 };
}

/** The largest letters with which everything fits. */
function fitted(pen: CanvasRenderingContext2D, card: PostCard): readonly Block[] {
  const tries = SCALES.map((scale) => blocksOf(pen, card, scale));
  const fitting = tries.find((blocks) => heightOf(blocks) <= HEIGHT - 2 * MARGIN);
  return fitting ?? (tries.at(-1) as readonly Block[]);
}

function blocksOf(pen: CanvasRenderingContext2D, card: PostCard, scale: number): readonly Block[] {
  const [title, point] = [TITLE_SIZE * scale, POINT_SIZE * scale];
  const block = (text: string, size: number, left: number, color: string, gap: number): Block => {
    pen.font = fontOf(size);
    return { lines: linesOf(pen, text, WIDTH - MARGIN - left), size, left, color, gap };
  };
  return [
    block(card.title, title, MARGIN, TITLE_COLOR, title),
    ...card.points.map((text) => block(text, point, MARGIN + INDENT, POINT_COLOR, point * 0.7)),
  ];
}

function paintBlock(
  pen: CanvasRenderingContext2D,
  { lines, size, left, color, gap }: Block,
  top: number,
  index: number,
): number {
  pen.font = fontOf(size);
  pen.fillStyle = ACCENT;
  // The title stands on a short bar; each point has its number.
  if (index === 0) pen.fillRect(MARGIN, top - size * 0.5, INDENT * 1.5, 8);
  else pen.fillText(String(index), MARGIN, top);
  pen.fillStyle = color;
  lines.forEach((line, row) => pen.fillText(line, left, top + row * size * LINE_HEIGHT));
  return top + lines.length * size * LINE_HEIGHT + gap;
}

function heightOf(blocks: readonly Block[]): number {
  return blocks.reduce(
    (height, { lines, size, gap }) => height + lines.length * size * LINE_HEIGHT + gap,
    0,
  );
}

function linesOf(pen: CanvasRenderingContext2D, text: string, width: number): readonly string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const longer = [lines.at(-1), word].filter(Boolean).join(' ');
    if (lines.length > 0 && pen.measureText(longer).width <= width)
      lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

function fontOf(size: number): string {
  return `700 ${size}px "Segoe UI", system-ui, sans-serif`;
}
