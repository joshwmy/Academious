/**
 * The tiles: one plain shape per paper, and everything built out of them.
 *
 * They are how a mix is recognised at a glance, on its cover, beside each title
 * and in the reader. They say nothing about a paper that the words beside them
 * do not, so on their own they are hidden from screen readers.
 */

import type { CSSProperties, ReactNode } from "react";
import { tileFor } from "../lib/tiles";
import "./Tiles.css";

const DOTS = [
  [28, 28],
  [72, 28],
  [28, 72],
  [72, 72],
] as const;

const SHAPES: readonly ReactNode[] = [
  <><circle cx="50" cy="50" r="50" fill="#5a50c2" /><circle cx="50" cy="50" r="22" fill="#d9d5fb" /></>,
  <><rect width="100" height="100" fill="#f28fb5" /><path d="M0 100A100 100 0 0 1 100 0V100Z" fill="#b5386e" /></>,
  <><rect width="100" height="100" fill="#ffe3c7" /><path d="M0 0H100L0 100Z" fill="#f7a35c" /></>,
  <><rect width="100" height="100" fill="#8fc7f5" />{DOTS.map(([x, y]) => <circle key={`${String(x)}${String(y)}`} cx={x} cy={y} r="15" fill="#1f5f96" />)}</>,
  <><rect width="100" height="100" fill="#2b2459" /><path d="M0 50a50 50 0 0 1 100 0zM0 100a50 50 0 0 1 100 0z" fill="#8d84e8" /></>,
  <><rect width="100" height="100" fill="#ffd36b" /><path d="M50 8L92 50 50 92 8 50Z" fill="#2b2459" /></>,
];

/** The same shapes in one colour, for the wall and for loading. */
const OUTLINES: readonly ((fill: string) => ReactNode)[] = [
  (fill) => <circle cx="50" cy="50" r="36" fill="none" stroke={fill} strokeWidth="28" />,
  (fill) => <path d="M0 100A100 100 0 0 1 100 0V100Z" fill={fill} />,
  (fill) => <path d="M0 0H100L0 100Z" fill={fill} />,
  (fill) => DOTS.map(([x, y]) => <circle key={`${String(x)}${String(y)}`} cx={x} cy={y} r="15" fill={fill} />),
  (fill) => <path d="M0 50a50 50 0 0 1 100 0zM0 100a50 50 0 0 1 100 0z" fill={fill} />,
  (fill) => <path d="M50 8L92 50 50 92 8 50Z" fill={fill} />,
];

type Vars = CSSProperties & Record<`--${string}`, string>;

const shape = (index: number) => SHAPES[index % SHAPES.length];

export function Tile({ index, className = "", style }: { index: number; className?: string; style?: CSSProperties }) {
  return (
    <svg className={`tile ${className}`} style={style} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      {shape(index)}
    </svg>
  );
}

/** A tile for one paper on its own. Within a mix, use the mix's tiles. */
export function PaperTile({ paperId, className }: { paperId: string; className?: string }) {
  return <Tile index={tileFor(paperId)} {...(className ? { className } : {})} />;
}

type Place = readonly [x: number, y: number, size: number];
interface Layout {
  width: number;
  height: number;
  places: readonly Place[];
}

function grid(count: number, columns: number): Layout {
  return {
    width: columns * 100,
    height: Math.ceil(count / columns) * 100,
    places: Array.from({ length: count }, (_, n) => [(n % columns) * 100, Math.floor(n / columns) * 100, 100]),
  };
}

const FIVE: Layout = {
  width: 600,
  height: 500,
  places: [[0, 0, 300], [300, 0, 300], [0, 300, 200], [200, 300, 200], [400, 300, 200]],
};

function tall(count: number): Layout {
  if (count === 3) return { width: 200, height: 300, places: [[0, 0, 200], [0, 200, 100], [100, 200, 100]] };
  if (count === 5) return FIVE;
  return grid(count, Math.min(count, 2));
}

function wide(count: number): Layout {
  if (count === 5) return FIVE;
  return grid(count, count === 6 ? 3 : Math.min(count, 4));
}

function CoverArt({ tiles, layout, className }: { tiles: readonly number[]; layout: Layout; className: string }) {
  return (
    <svg className={className} viewBox={`0 0 ${String(layout.width)} ${String(layout.height)}`} aria-hidden="true" focusable="false">
      <rect width={layout.width} height={layout.height} fill="#eceafb" />
      {layout.places.map(([x, y, size], n) => (
        <g className="cover__cell" key={n} transform={`translate(${String(x)} ${String(y)}) scale(${String(size / 100)})`}>
          <g className="tile__turn turn-in" style={{ "--delay": `${String(Math.round((x + y) * 0.9))}ms` } as Vars}>
            {shape(tiles[n] ?? 0)}
          </g>
        </g>
      ))}
    </svg>
  );
}

/** The cover of a mix: every paper's tile, arranged. */
export function Cover({ tiles }: { tiles: readonly number[] }) {
  const shown = tiles.slice(0, 6);
  if (shown.length === 0) return null;
  return (
    <div className="cover" role="img" aria-label="Cover of this mix, one tile for each paper">
      <CoverArt tiles={shown} layout={tall(shown.length)} className="cover__tall" />
      <CoverArt tiles={shown} layout={wide(shown.length)} className="cover__wide" />
    </div>
  );
}

/** The same tiles in a row, for a list of mixes. */
export function Ribbon({ tiles }: { tiles: readonly number[] }) {
  return (
    <svg className="ribbon" style={{ "--tiles": String(tiles.length) } as Vars} viewBox={`0 0 ${String(tiles.length * 100)} 100`} aria-hidden="true" focusable="false">
      <rect width={tiles.length * 100} height="100" fill="#eceafb" />
      {tiles.map((tile, n) => (
        <g key={n} transform={`translate(${String(n * 100)} 0)`}>
          <g className="tile__turn turns" style={{ "--delay": `${String(n * 50)}ms` } as Vars}>{shape(tile)}</g>
        </g>
      ))}
    </svg>
  );
}

function EmptySlot({ at }: { at: number }) {
  return <rect className="dashes" x={at * 100 + 5} y="5" width="90" height="90" rx="9" fill="var(--slot, #f7f6fc)" stroke="var(--slot-line, #b9b4d6)" strokeWidth="1.5" strokeDasharray="5 5" />;
}

/** How far along the next mix is: a sprout for each paper found so far. */
export function NextMixSlots({ found, needed }: { found: number; needed: number }) {
  return (
    <svg className="slots" role="img" aria-label={`Next mix: ${String(found)} of at least ${String(needed)} papers found`} viewBox={`0 0 ${String(needed * 100)} 100`}>
      {Array.from({ length: needed }, (_, n) =>
        n < found ? (
          <g key={n} transform={`translate(${String(n * 100 + 4)} 4) scale(.92)`}>
            <rect width="100" height="100" rx="8" fill="#cfebdd" />
            <path d="M0 100A50 50 0 0 1 100 100Z" fill="#1f7a57" />
            <path className="leaf" d="M50 52A50 50 0 0 1 50 0A50 50 0 0 1 50 52Z" fill="#1f7a57" />
          </g>
        ) : (
          <EmptySlot key={n} at={n} />
        ),
      )}
    </svg>
  );
}

/** Setup progress: each answer turns another tile into place. */
export function SetupSlots({ done }: { done: readonly boolean[] }) {
  const tiles = [0, 3, 5];
  return (
    <svg className="slots" role="img" aria-label="Your first mix taking shape" viewBox={`0 0 ${String(done.length * 100)} 100`}>
      {done.map((filled, n) => (
        <g key={n}>
          <EmptySlot at={n} />
          <g transform={`translate(${String(n * 100 + 4)} 4) scale(.92)`}>
            <g className={filled ? "tile__turn slots__tile slots__tile--in" : "tile__turn slots__tile"}>
              <rect width="100" height="100" rx="8" fill="#eceafb" />
              {shape(tiles[n] ?? n)}
            </g>
          </g>
        </g>
      ))}
    </svg>
  );
}

export interface WallPick {
  at: readonly [column: number, row: number];
  tile: number;
}

/** Everything that came out, with the few that matter to this reader lit up. */
export function Wall({
  columns,
  rows,
  picks,
  turn = 0,
  keystroke,
}: {
  columns: number;
  rows: number;
  picks: readonly WallPick[];
  /** Changing it plays the arrival again. */
  turn?: number;
  /** Changing it ripples a few tiles, once the reader starts typing. */
  keystroke?: number | undefined;
}) {
  const classes = [
    "wall",
    keystroke === undefined ? (turn % 2 ? "wall--b" : "wall--a") : keystroke % 2 ? "wall--key-b" : "wall--key-a",
  ].join(" ");
  return (
    <svg className={classes} viewBox={`0 0 ${String(columns * 100)} ${String(rows * 100)}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {Array.from({ length: rows * columns }, (_, n) => {
        const x = n % columns;
        const y = Math.floor(n / columns);
        const loose = (x * 7 + y * 3) % 5 === 0;
        return (
          <g key={n} transform={`translate(${String(x * 100)} ${String(y * 100)})`}>
            <g
              className={`tile__turn wall__tile${loose ? " wall__tile--loose" : ""}`}
              style={{ "--delay": `${String((x + y) * 70)}ms`, "--key-delay": `${String((x + y) * 18)}ms` } as Vars}
            >
              {OUTLINES[(x * 5 + y * 3 + x * y) % 6]?.((x + y) % 2 ? "#372e70" : "#3d347b")}
            </g>
          </g>
        );
      })}
      {picks.map(({ at: [x, y], tile }, n) => (
        <g key={`${String(x)}-${String(y)}`} transform={`translate(${String(x * 100)} ${String(y * 100)})`}>
          <g className="tile__turn wall__pick" style={{ "--delay": `${String(450 + n * 160)}ms` } as Vars}>
            <rect width="100" height="100" fill={tile === 4 ? "#4a3fa0" : "#eceafb"} />
            {tile === 4 ? OUTLINES[4]?.("#c9c3ff") : shape(tile)}
          </g>
        </g>
      ))}
    </svg>
  );
}

/** One tile turning a quarter at a time while something loads. */
export function WaitingTile() {
  return (
    <svg className="tile tile--waiting" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <g className="tile__turn waiting">{OUTLINES[1]?.("#cfcbe6")}</g>
    </svg>
  );
}

export function TileStrip({ count }: { count: number }) {
  const order = [0, 1, 2, 3, 4, 5, 2, 0, 5, 1, 3, 4];
  return (
    <svg className="strip" viewBox={`0 0 ${String(count * 100)} 100`} aria-hidden="true" focusable="false">
      {order.slice(0, count).map((tile, n) => (
        <g key={n} transform={`translate(${String(n * 100)} 0)`}>
          <g className="tile__turn turn-on-scroll">
            <rect width="100" height="100" fill="#eceafb" />
            {shape(tile)}
          </g>
        </g>
      ))}
    </svg>
  );
}
