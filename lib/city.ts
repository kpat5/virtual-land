// Draws the pixel city: a painted sky, skyline and sea on one canvas, and the
// 3D island on a second, transparent canvas above it. Both are drawn at a low
// resolution and scaled up by CSS, which is what makes the pixels.
import * as T from "three";
import { Builder, createMaterials, design, Materials, pixelTexture, seededRandom } from "./buildings";
import { CELL, cellOf } from "./catalog";

export type Mood = "Sunset" | "Day" | "Night";
export const MOODS: Mood[] = ["Sunset", "Day", "Night"];

/** What the city shows of a plot: a price tag, or its owner's billboard. */
export type CityPlot = {
  kind: number;
  price?: string;
  board?: { name: string; message: string; mine: boolean };
};

export type City = {
  setMood: (mood: Mood) => void;
  setSelected: (index: number) => void;
  setPlots: (plots: CityPlot[]) => void;
  dispose: () => void;
};

type Options = {
  sky: HTMLCanvasElement;
  scene: HTMLCanvasElement;
  /** Called with a plot's index, or -1 for a click on anything else. */
  onPick: (index: number) => void;
};

type Palette = {
  sky: string[];
  sun: string;
  skyline: string[];
  sea: string[];
  glint: string;
  cloud: string;
  sunlight: string;
  sunPower: number;
  ambient: string;
  ambientPower: number;
  windows: number;
};

const PALETTES: Record<Mood, Palette> = {
  Sunset: {
    sky: ["#2f5d8a", "#5b86a8", "#e79a86", "#f9b27c", "#ffd9a0"],
    sun: "#fff0b8",
    skyline: ["#d98a80", "#a8657a", "#6b4668"],
    sea: ["#e59a7f", "#a86f80", "#5d5c82"],
    glint: "#ffe0a8",
    cloud: "#ffe3c9",
    sunlight: "#ffc890",
    sunPower: 1.15,
    ambient: "#a99ac8",
    ambientPower: 0.75,
    windows: 0.75,
  },
  Day: {
    sky: ["#3f9fe0", "#5fb4ea", "#86caf0", "#b0dff5", "#dcf3f7"],
    sun: "#fffbe0",
    skyline: ["#a9d3e4", "#83b6cf", "#5c93b4"],
    sea: ["#56b5cf", "#3d9dc0", "#2f84ab"],
    glint: "#d8f6fa",
    cloud: "#ffffff",
    sunlight: "#fff4d8",
    sunPower: 1.1,
    ambient: "#bcd8ee",
    ambientPower: 0.85,
    windows: 0,
  },
  Night: {
    sky: ["#0d1638", "#14204a", "#1d2d5e", "#2b3f74", "#40568a"],
    sun: "#f4f1dc",
    skyline: ["#263a68", "#1b2b54", "#121d40"],
    sea: ["#1d2f5c", "#16254d", "#101b3d"],
    glint: "#9db6e6",
    cloud: "#33487c",
    sunlight: "#a8bcf5",
    sunPower: 0.55,
    ambient: "#5a6cae",
    ambientPower: 0.7,
    windows: 1.25,
  },
};

const INK = "#2b2140";
const FONT = '400 11px "Pixelify Sans", monospace';

/* ---------- Sky, skyline and sea ---------- */

function createBackdrop(canvas: HTMLCanvasElement) {
  const g = canvas.getContext("2d")!;
  const random = seededRandom(7);
  const skyline = [0, 1, 2].map((layer) => {
    const towers: { x: number; w: number; h: number; mast: boolean }[] = [];
    for (let x = 0; x < 1400; ) {
      const w = Math.floor(8 + random() * 18);
      const h = Math.floor(10 + random() * 30 + layer * 3);
      towers.push({ x, w, h, mast: random() > 0.7 });
      x += w + Math.floor(random() * 4);
    }
    return towers;
  });
  const clouds = Array.from({ length: 8 }, () => ({
    x: random() * 700,
    y: 0.06 + random() * 0.5,
    w: Math.floor(14 + random() * 26),
    speed: 2 + random() * 4,
  }));
  const stars = Array.from({ length: 160 }, () => ({
    x: Math.floor(random() * 1400),
    y: random(),
  }));

  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h));
  };

  return (mood: Mood, time: number) => {
    const p = PALETTES[mood];
    const W = canvas.width;
    const H = canvas.height;
    const horizon = Math.floor(H * 0.46);

    const band = horizon / p.sky.length;
    p.sky.forEach((color, i) => {
      const y = Math.floor(band * i);
      rect(0, y, W, band + 1, color);
      if (!i) return;
      // Three thinning rows of dots blend each band into the one above.
      for (let row = 0; row < 3; row++) {
        for (let x = (row % 2) * 2; x < W; x += 4) {
          rect(x, y - 1 - row * 2, row === 2 ? 1 : 2, 1, color);
        }
      }
    });

    if (mood === "Night") {
      for (const star of stars) {
        if (star.x >= W) continue;
        const dim = Math.floor(star.x + time * 2) % 9 === 0;
        rect(star.x, star.y * horizon * 0.8, 1, 1, dim ? "#7f93c8" : "#dfe7ff");
      }
    }

    const sunX = Math.floor(W * 0.3);
    const sunY = Math.floor(horizon * (mood === "Sunset" ? 0.72 : 0.36));
    const radius = mood === "Night" ? 9 : 15;
    for (let y = -radius; y <= radius; y++) {
      const half = Math.floor(Math.sqrt(radius * radius - y * y));
      rect(sunX - half, sunY + y, half * 2, 1, p.sun);
    }
    if (mood === "Night") {
      rect(sunX - 4, sunY - 3, 3, 3, "#d3d0b8");
      rect(sunX + 2, sunY + 2, 4, 3, "#d3d0b8");
    }

    for (const cloud of clouds) {
      const x = ((cloud.x + time * cloud.speed) % (W + 90)) - 60;
      const y = cloud.y * horizon;
      rect(x, y, cloud.w * 1.6, 3, p.cloud);
      rect(x + cloud.w * 0.25, y - 3, cloud.w, 3, p.cloud);
      rect(x + cloud.w * 0.5, y - 6, cloud.w * 0.45, 3, p.cloud);
    }

    skyline.forEach((towers, layer) => {
      for (const tower of towers) {
        if (tower.x > W) break;
        const h = tower.h * (1.5 - layer * 0.35);
        const top = horizon - h;
        rect(tower.x, top, tower.w, h + 1, p.skyline[layer]);
        if (tower.mast) rect(tower.x + tower.w / 2, top - 6, 1, 6, p.skyline[layer]);
        if (!p.windows || !layer) continue;
        for (let i = 2; i < tower.w - 2; i += 4) {
          for (let j = 3; j < h - 3; j += 5) {
            if ((i * 7 + j * 3 + tower.x) % 5 < 2) {
              rect(tower.x + i, top + j, 1, 2, "#ffd98a");
            }
          }
        }
      }
    });

    const depth = H - horizon;
    rect(0, horizon, W, depth, p.sea[0]);
    rect(0, horizon + depth * 0.22, W, H, p.sea[1]);
    rect(0, horizon + depth * 0.6, W, H, p.sea[2]);
    for (let i = 0; i < 110; i++) {
      const x = (i * 83 + Math.sin(time * 0.7 + i) * 4) % W;
      const y = horizon + 3 + (((i * 37) % 97) / 97) * depth;
      rect(x, y, 3 + (i % 6), 1, i % 3 ? p.sea[i % 2] : p.glint);
    }
    for (let i = 0; i < 16; i++) {
      rect(sunX - 10 + (i % 5) * 2 + Math.sin(time + i) * 3, horizon + 2 + i * 4, 18 - i * 0.7, 1, p.glint);
    }
  };
}

/* ---------- Signs ---------- */

// Digits are drawn by hand, because the font's 2 and 5 look alike this small.
const DIGITS: Record<string, string[]> = {
  "0": ["####", "#..#", "#..#", "#..#", "#..#", "#..#", "####"],
  "1": [".##.", "..#.", "..#.", "..#.", "..#.", "..#.", ".###"],
  "2": ["####", "...#", "...#", "####", "#...", "#...", "####"],
  "3": ["####", "...#", "...#", ".###", "...#", "...#", "####"],
  "4": ["#..#", "#..#", "#..#", "####", "...#", "...#", "...#"],
  "5": ["####", "#...", "#...", "####", "...#", "...#", "####"],
  "6": ["####", "#...", "#...", "####", "#..#", "#..#", "####"],
  "7": ["####", "...#", "...#", "..#.", "..#.", "..#.", "..#."],
  "8": ["####", "#..#", "#..#", "####", "#..#", "#..#", "####"],
  "9": ["####", "#..#", "#..#", "####", "...#", "...#", "####"],
  ".": [".", ".", ".", ".", ".", ".", "#"],
};

const advance = (() => {
  let g: CanvasRenderingContext2D | undefined;
  return (letter: string) => {
    if (DIGITS[letter]) return DIGITS[letter][0].length + 1;
    g = g || document.createElement("canvas").getContext("2d")!;
    g.font = FONT;
    return Math.max(1, Math.ceil(g.measureText(letter).width));
  };
})();
const measure = (text: string) =>
  Array.from(text).reduce((sum, letter) => sum + advance(letter), 0);

/** Writes text in whole pixels: letters start on one, and have no soft edges. */
function write(g: CanvasRenderingContext2D, text: string, x: number, middle: number, color: string) {
  const letters = document.createElement("canvas");
  letters.width = measure(text) + 2;
  letters.height = 16;
  const l = letters.getContext("2d", { willReadFrequently: true })!;
  l.font = FONT;
  l.fillStyle = color;
  let at = 0;
  for (const letter of Array.from(text)) {
    if (DIGITS[letter]) {
      DIGITS[letter].forEach((row, j) =>
        Array.from(row).forEach((cell, i) => cell === "#" && l.fillRect(at + i, 5 + j, 1, 1))
      );
    } else {
      l.fillText(letter, at, 12);
    }
    at += advance(letter);
  }
  const image = l.getImageData(0, 0, letters.width, 16);
  for (let i = 3; i < image.data.length; i += 4) image.data[i] = image.data[i] > 120 ? 255 : 0;
  l.putImageData(image, 0, 0);
  g.drawImage(letters, x, middle - 8);
}

function fit(text: string, width: number) {
  if (measure(text) <= width) return text;
  const letters = Array.from(text);
  while (letters.length && measure(letters.join("") + "..") > width) letters.pop();
  return letters.join("") + "..";
}

/** Breaks a message into lines, splitting words that are wider than a line. */
function wrap(text: string, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const longer = line ? `${line} ${word}` : word;
    if (measure(longer) <= width) {
      line = longer;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const letter of Array.from(word)) {
      if (measure(line + letter) > width) {
        lines.push(line);
        line = "";
      }
      line += letter;
    }
  }
  return line ? [...lines, line] : lines;
}

const even = (n: number) => Math.ceil(n / 2) * 2;
const POST = 6;

/** A framed panel on a post. */
function panel(w: number, h: number, frame: string, fill: string, draw: (g: CanvasRenderingContext2D) => void) {
  return pixelTexture(w, h + POST, (g) => {
    g.fillStyle = INK;
    g.fillRect(w / 2 - 2, h, 4, POST);
    g.fillRect(0, 0, w, h);
    g.fillStyle = frame;
    g.fillRect(1, 1, w - 2, h - 2);
    g.fillStyle = fill;
    g.fillRect(3, 3, w - 6, h - 6);
    draw(g);
  });
}

/** A small red price tag on a thin post. */
function tag(w: number, draw: (g: CanvasRenderingContext2D) => void) {
  return pixelTexture(w, 18, (g) => {
    g.fillStyle = INK;
    g.fillRect(w / 2 - 1, 13, 2, 5);
    g.fillRect(0, 0, w, 13);
    g.fillStyle = "#c93a26";
    g.fillRect(1, 1, w - 2, 11);
    draw(g);
  });
}

const SCREEN = "#241b3d";
const TICKER_W = 56;
const TICKER_H = 12;
const FULL_W = 136;

function newSprite() {
  const sprite = new T.Sprite(new T.SpriteMaterial({ depthTest: false, transparent: true }));
  sprite.visible = false;
  return sprite;
}

function setTexture(sprite: T.Sprite, map: T.Texture | null) {
  sprite.material.map?.dispose();
  sprite.material.map = map;
  sprite.material.needsUpdate = true;
}

const sizeOf = (sprite: T.Sprite) => {
  const image = sprite.material.map?.image as HTMLCanvasElement | undefined;
  return { w: image?.width ?? 0, h: image?.height ?? 0 };
};

type Box = { x: number; y: number; w: number; h: number };

/**
 * Whether two signs share more than a fifth of the smaller one, after moving
 * them closer by `gap` pixels.
 */
function covers(a: Box, b: Box, gap: number) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + gap;
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + gap;
  return w > 0 && h > 0 && w * h > 0.2 * Math.min(a.w * a.h, b.w * b.h);
}

/**
 * One plot's sign. For sale it is a price tag. Once owned it is a billboard
 * with the owner's name and their message running underneath, which opens up to
 * show the whole message while the plot is chosen or pointed at.
 */
class Sign {
  readonly small = newSprite();
  readonly full = newSprite();
  readonly ticker = newSprite();
  private shown = "";
  private isBoard = false;
  private tickerLength = 1;

  constructor(index: number) {
    for (const sprite of this.sprites) sprite.userData.plot = index;
  }

  get sprites() {
    return [this.small, this.full, this.ticker];
  }

  update(plot: CityPlot, force = false) {
    const key = JSON.stringify([plot.price, plot.board]);
    if (key === this.shown && !force) return;
    this.shown = key;
    this.isBoard = !!plot.board;
    if (!plot.board) {
      const text = plot.price ?? "";
      const w = even(measure(text) + 8);
      setTexture(this.small, tag(w, (g) => write(g, text, 4, 6, "#ffffff")));
      return;
    }
    const { name, message, mine } = plot.board;
    const frame = mine ? "#ffd166" : "#5fa8a0";
    const w = TICKER_W + 6;
    setTexture(
      this.small,
      panel(w, 30, frame, SCREEN, (g) => {
        const label = fit(name, TICKER_W - 4);
        write(g, label, Math.round((w - measure(label)) / 2), 9, "#ffd166");
      })
    );
    this.tickerLength = measure(message) + 28;
    const ticker = pixelTexture(this.tickerLength, TICKER_H, (g) => {
      g.fillStyle = "#3a2d5c";
      g.fillRect(0, 0, this.tickerLength, TICKER_H);
      write(g, message, 4, 6, "#fff3dc");
    });
    ticker.wrapS = T.RepeatWrapping;
    ticker.repeat.x = TICKER_W / this.tickerLength;
    setTexture(this.ticker, ticker);

    const lines = wrap(message, FULL_W - 14);
    const h = even(24 + lines.length * 12);
    setTexture(
      this.full,
      panel(FULL_W, h, frame, SCREEN, (g) => {
        write(g, fit(name, FULL_W - 14), 7, 11, "#ffd166");
        lines.forEach((line, i) => write(g, line, 7, 25 + i * 12, "#fff3dc"));
      })
    );
  }

  /**
   * Puts the sign on top of `foot`, lined up with the screen's pixels. It stays
   * hidden where it would cover one of the signs already `placed`.
   */
  place(foot: T.Vector3, view: View, time: number, active: boolean, order: number, placed: Box[]) {
    const open = active && this.isBoard;

    const at = foot.clone().project(view.camera);
    let x = Math.round(((at.x + 1) / 2) * view.w);
    let y = Math.round(((at.y + 1) / 2) * view.h);
    const main = open ? this.full : this.small;
    const { w, h } = sizeOf(main);
    // The tallest towers would push their signs off the top.
    y = Math.min(view.h - h, y);
    if (open) {
      // An opened billboard stays on screen, below the page's header.
      x = Math.min(view.w - w / 2 - 4, Math.max(w / 2 + 4, x));
      y = Math.min(view.h - h - view.header, Math.max(4, y));
    }
    const box = { x: x - w / 2, y, w, h };
    if (!active && placed.some((other) => covers(box, other, view.gap))) return this.hide();
    placed.push(box);
    this.small.visible = !open;
    this.ticker.visible = this.isBoard && !open;
    this.full.visible = open;
    if (!this.isBoard) y += Math.round(Math.sin(time * 2 + foot.x + foot.z) + 1);

    const put = (sprite: T.Sprite, px: number, py: number, sw: number, sh: number, rank: number) => {
      sprite.position.set((px / view.w) * 2 - 1, (py / view.h) * 2 - 1, at.z).unproject(view.camera);
      sprite.scale.set(sw * view.unit, sh * view.unit, 1);
      sprite.renderOrder = rank;
    };
    const rank = active ? 100000 : order * 2;
    put(main, x, y + h / 2, w, h, rank);
    if (this.ticker.visible) {
      put(this.ticker, x, y + POST + 4 + TICKER_H / 2, TICKER_W, TICKER_H, rank + 1);
      this.ticker.material.map!.offset.x = (Math.floor(time * 16) % this.tickerLength) / this.tickerLength;
    }
  }

  hide() {
    for (const sprite of this.sprites) sprite.visible = false;
  }

  dispose() {
    for (const sprite of this.sprites) {
      sprite.removeFromParent();
      setTexture(sprite, null);
      sprite.material.dispose();
    }
  }
}

/** The drawing's size in pixels, and how many city units one pixel covers. */
type View = {
  camera: T.Camera;
  w: number;
  h: number;
  unit: number;
  /** The height of the page's header. */
  header: number;
  /** Extra room between signs, so that they don't bury a city seen from afar. */
  gap: number;
};

/* ---------- The island ---------- */

const GROUND = 0.16;
const RISE_SECONDS = 1.1;

/** A plot's share of the island: ground, a road on each side, and pavement. */
function landUnder(materials: Materials) {
  const b = new Builder(materials);
  const road = CELL / 2;
  b.box([10.5, 0.9, 10.5], [0, -1.15, 0], "#8b6a5c");
  b.box([10.9, 0.3, 10.9], [0, -0.25, 0], "#d9c3a0");
  // Neighbours share these roads, so they are drawn twice in the same place.
  for (const side of [-road, road]) {
    b.box([9.8, 0.05, 1.8], [0, 0.05, side], "#59576b");
    b.box([1.8, 0.05, 9.8], [side, 0.05, 0], "#59576b");
    for (let i = -2.1; i < 2.8; i += 1.4) {
      b.box([0.6, 0.02, 0.1], [i, 0.1, side], "#f3dfa8");
      b.box([0.1, 0.02, 0.6], [side, 0.1, i], "#f3dfa8");
    }
  }
  b.box([6.1, 0.14, 6.1], [0, 0.02, 0], "#cdb99a");
  for (const s of [-2.95, 2.95]) {
    b.box([0.08, 1.1, 0.08], [s, 0.1, -s], "#3a3350");
    b.glow([0.24, 0.2, 0.24], [s, 1.2, -s], "#ffd98a");
  }
  return b.finish();
}

type Plot = {
  kind: number;
  x: number;
  z: number;
  group: T.Group;
  building: T.Group;
  builder: Builder;
  sign: Sign;
  signHeight: number;
  /** When the building started to rise, or -1 if it was always there. */
  born: number;
  /** Its height now, from 0 to 1. It ducks when it hides the chosen plot. */
  height: number;
};

function createIsland(materials: Materials) {
  const city = new T.Group();
  const plots: Plot[] = [];

  function addPlot(index: number, kind: number, born: number) {
    const { x, z } = cellOf(index);
    const group = landUnder(materials);
    const builder = new Builder(materials);
    const signHeight = design(kind, builder);
    const building = builder.finish();
    building.position.y = GROUND;
    group.add(building);
    group.position.set(x, 0, z);
    group.traverse((o) => (o.userData.plot = index));
    const sign = new Sign(index);
    city.add(group, ...sign.sprites);
    plots.push({ kind, x, z, group, building, builder, sign, signHeight, born, height: 1 });
  }

  function clear() {
    for (const { group, sign } of plots) {
      sign.dispose();
      group.removeFromParent();
      group.traverse((o) => o instanceof T.Mesh && o.geometry.dispose());
    }
    plots.length = 0;
  }

  function vehicle(draw: (b: Builder) => void) {
    const b = new Builder(materials);
    draw(b);
    const object = b.finish();
    object.visible = false;
    city.add(object);
    return object;
  }

  // Each car drives around a block of plots that every city has.
  const inner = CELL / 2;
  const outer = inner + CELL;
  const routes = [
    [-inner, -inner, inner, inner],
    [-outer, -outer, outer, outer],
    [-outer, -inner, inner, outer],
    [-inner, -outer, outer, inner],
  ];
  const cars = ["#e8503a", "#ffd166", "#5fa8a0", "#fff3dc", "#c4788f", "#4c7fb0", "#f5a33b", "#74b055"].map(
    (color) =>
      vehicle((b) => {
        b.box([0.95, 0.3, 0.5], [0, 0.12, 0], color);
        b.box([0.5, 0.25, 0.44], [-0.05, 0.42, 0], "#b9dbe2");
        for (const x of [-0.3, 0.3]) b.box([0.2, 0.2, 0.56], [x, 0.04, 0], INK);
        b.glow([0.05, 0.12, 0.4], [0.48, 0.2, 0], "#ffe9a8");
      })
  );
  function drive(car: T.Object3D, i: number, time: number) {
    const way = i % 2 ? 1 : -1;
    const lane = way * 0.42;
    const [x0, z0, x1, z1] = routes[i % routes.length].map((v, side) => v + (side < 2 ? lane : -lane));
    const w = x1 - x0;
    const d = z1 - z0;
    const loop = 2 * (w + d);
    let t = (time * (1.3 + (i % 3) * 0.25) + i * 11) % loop;
    if (way < 0) t = loop - t;
    let turn = 0;
    if (t < w) car.position.set(x0 + t, 0.1, z0);
    else if (t < w + d) {
      car.position.set(x1, 0.1, z0 + t - w);
      turn = -Math.PI / 2;
    } else if (t < 2 * w + d) {
      car.position.set(x1 - (t - w - d), 0.1, z1);
      turn = Math.PI;
    } else {
      car.position.set(x0, 0.1, z1 - (t - 2 * w - d));
      turn = Math.PI / 2;
    }
    car.rotation.y = turn + (way < 0 ? Math.PI : 0);
  }

  const boat = vehicle((b) => {
    b.box([1.6, 0.4, 0.8], [0, 0, 0], "#fff3dc");
    b.box([0.7, 0.5, 0.6], [-0.2, 0.4, 0], "#e8503a");
    b.box([0.08, 1.2, 0.08], [0.4, 0.4, 0], "#6d4a3a");
  });

  // The glowing edge around the plot under the pointer, or the chosen one
  const outline = vehicle((b) => {
    for (const s of [-3.05, 3.05]) {
      b.glow([6.3, 0.1, 0.18], [0, GROUND, s], "#ffd166");
      b.glow([0.18, 0.1, 6.3], [s, GROUND, 0], "#ffd166");
    }
  });

  function bounds() {
    const xs = plots.map((p) => p.x);
    const zs = plots.map((p) => p.z);
    const box = { x0: Math.min(0, ...xs), x1: Math.max(0, ...xs), z0: Math.min(0, ...zs), z1: Math.max(0, ...zs) };
    return {
      x: (box.x0 + box.x1) / 2,
      z: (box.z0 + box.z1) / 2,
      w: box.x1 - box.x0 + CELL,
      d: box.z1 - box.z0 + CELL,
    };
  }

  /** Whether a plot stands between the camera and the chosen one. */
  function blocks(plot: Plot, chosen: Plot, angle: number) {
    const dx = plot.x - chosen.x;
    const dz = plot.z - chosen.z;
    const nearer = dx * Math.sin(angle) + dz * Math.cos(angle);
    const aside = Math.abs(dx * Math.cos(angle) - dz * Math.sin(angle));
    return nearer > 1 && nearer < CELL * 2.2 && aside < CELL * 0.8;
  }

  function animate(time: number, seconds: number, active: number, selected: number, angle: number) {
    cars.forEach((car, i) => {
      car.visible = plots.length >= 9;
      drive(car, i, time);
    });
    const { x, z, w, d } = bounds();
    // The boat sails back and forth on the near side. Behind the city is sky.
    const a = Math.PI / 2 - angle + Math.sin(time * 0.06) * 1.2;
    const way = Math.cos(time * 0.06) < 0 ? Math.PI : 0;
    boat.visible = plots.length > 0;
    boat.position.set(
      x + Math.cos(a) * (w * 0.72 + 3),
      -1 + Math.sin(time * 1.5) * 0.08,
      z + Math.sin(a) * (d * 0.72 + 3)
    );
    boat.rotation.y = -a - Math.PI / 2 + way;
    for (const plot of plots) {
      const t = plot.born < 0 ? 1 : Math.min(1, (time - plot.born) / RISE_SECONDS);
      const visited = plots[selected];
      const height = visited && blocks(plot, visited, angle) ? 0.2 : 1;
      plot.height += (height - plot.height) * (seconds ? 1 - Math.exp(-seconds * 7) : 1);
      plot.building.scale.y = Math.max(0.01, (1 - (1 - t) ** 3) * plot.height);
      plot.builder.movers.forEach(({ object, move }) => move(object, time));
    }
    const chosen = plots[active];
    outline.visible = !!chosen;
    if (chosen) outline.position.set(chosen.x, 0, chosen.z);
  }

  const isBuilt = (plot: Plot, time: number) => plot.born < 0 || time - plot.born > RISE_SECONDS;

  return { city, plots, addPlot, clear, bounds, animate, isBuilt };
}

/* ---------- Camera, input and drawing ---------- */

const LOOK_DOWN = Math.atan2(27, 40);

export function createCity({ sky, scene: canvas, onPick }: Options): City {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const paintBackdrop = createBackdrop(sky);
  const materials = createMaterials();
  const { city, plots, addPlot, clear, bounds, animate, isBuilt } = createIsland(materials);

  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: false });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.BasicShadowMap;

  const scene = new T.Scene();
  const ambient = new T.AmbientLight();
  const sun = new T.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.002;
  scene.add(ambient, sun, sun.target, city);

  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  const view: View = { camera, w: 1, h: 1, unit: 1, header: 0, gap: 0 };
  let mood: Mood = "Sunset";
  let selected = -1;
  let hovered = -1;
  let angle = Math.PI / 4;
  let zoom = 1;
  let now = 0;
  const pan = new T.Vector2();
  /** Where the camera looks, and half the height that it sees. */
  const look = { x: 0, y: 3, z: 0, half: 16 };
  let settled = false;

  /** The whole city, or a close look at the chosen plot. */
  function goal() {
    const aspect = canvas.clientWidth / canvas.clientHeight || 1;
    const plot = plots[selected];
    let to;
    if (plot) {
      const half = Math.max(9, plot.signHeight * 0.62 + 4.5, 7 / aspect);
      // On a phone the plot's card covers the lower half of the screen.
      to = { x: plot.x, y: plot.signHeight * 0.45 - (aspect < 0.8 ? half * 0.6 : 0), z: plot.z, half };
    } else {
      const { x, z, w, d } = bounds();
      const reach = (w + d) * 0.354 + 1.5;
      to = { x, y: 1, z, half: Math.min(aspect < 0.8 ? 40 : 24, Math.max((reach / aspect) * (aspect < 0.8 ? 0.75 : 1), reach * 0.56 + 4.8)) };
    }
    return { x: to.x + pan.x, y: to.y, z: to.z + pan.y, half: to.half / zoom };
  }

  function moveCamera(seconds: number) {
    const to = goal();
    const step = still ? 1 : 1 - Math.exp(-seconds * 7);
    let left = 0;
    for (const key of ["x", "y", "z", "half"] as const) {
      const gap = to[key] - look[key];
      look[key] += Math.abs(gap) < 0.01 ? gap : gap * step;
      left = Math.max(left, Math.abs(to[key] - look[key]));
    }
    settled = left === 0;
    updateCamera();
  }

  function updateCamera() {
    const aspect = canvas.clientWidth / canvas.clientHeight || 1;
    const { x, y, z, half } = look;
    Object.assign(camera, { left: -half * aspect, right: half * aspect, top: half, bottom: -half });
    const far = 120;
    camera.position.set(
      x + Math.sin(angle) * Math.cos(LOOK_DOWN) * far,
      y + Math.sin(LOOK_DOWN) * far,
      z + Math.cos(angle) * Math.cos(LOOK_DOWN) * far
    );
    camera.lookAt(x, y, z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    view.unit = (2 * half) / view.h;
    view.gap = Math.max(0, (view.unit - 0.15) * 260);

    // Shadows only need to cover what the camera sees.
    const reach = Math.min(70, half * Math.max(1.8, aspect * 1.3) + 8);
    sun.position.set(x - 45, 75, z + 35);
    sun.target.position.set(x, 0, z);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, far: 220 });
    sun.shadow.camera.updateProjectionMatrix();
  }

  function resize() {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    const scale = canvas.clientWidth > 1100 ? 3 : 2;
    view.w = even(canvas.clientWidth / scale);
    view.h = even(canvas.clientHeight / scale);
    // The page's title, and on a phone also the time of day, sit at the top.
    view.header = Math.ceil((canvas.clientWidth < 620 ? 126 : 76) / scale);
    sky.width = view.w;
    sky.height = view.h;
    renderer.setSize(view.w, view.h, false);
    settled = false;
  }

  function setMood(next: Mood) {
    mood = next;
    const p = PALETTES[mood];
    ambient.color.set(p.ambient);
    ambient.intensity = p.ambientPower;
    sun.color.set(p.sunlight);
    sun.intensity = p.sunPower;
    materials.setWindows(p.windows);
  }

  let shown: CityPlot[] = [];
  function setPlots(next: CityPlot[]) {
    const first = !plots.length;
    // A restarted blockchain begins a new, smaller city.
    if (next.length < plots.length) clear();
    next.forEach(({ kind }, i) => {
      if (i >= plots.length) addPlot(i, kind, first || still ? -1 : now);
    });
    shown = next;
    plots.forEach(({ sign }, i) => sign.update(next[i]));
    if (first) Object.assign(look, goal());
    settled = false;
  }

  /** Where signs compete for room, billboards go first, then the plots in front. */
  function placeSigns(active: number) {
    const depth = (plot: Plot) => plot.x * Math.sin(angle) + plot.z * Math.cos(angle);
    const rank = (index: number) =>
      (index === active ? 2e6 : shown[index]?.board ? 1e6 : 0) + depth(plots[index]);
    const placed: Box[] = [];
    plots
      .map((_, index) => index)
      .sort((a, b) => rank(b) - rank(a))
      .forEach((index, order) => {
        const plot = plots[index];
        if (!isBuilt(plot, now)) return plot.sign.hide();
        const foot = new T.Vector3(plot.x, GROUND + plot.signHeight * plot.height, plot.z);
        plot.sign.place(foot, view, now, index === active, plots.length - order, placed);
      });
  }

  const raycaster = new T.Raycaster();
  function plotAt(e: PointerEvent) {
    const box = canvas.getBoundingClientRect();
    const point = new T.Vector2(
      ((e.clientX - box.left) / box.width) * 2 - 1,
      1 - ((e.clientY - box.top) / box.height) * 2
    );
    raycaster.setFromCamera(point, camera);
    // Signs are drawn over everything, so the front one also wins the click.
    const signs = plots.flatMap(({ sign }) => [sign.small, sign.full]).filter((s) => s.visible);
    const hit =
      raycaster.intersectObjects(signs).sort((a, b) => b.object.renderOrder - a.object.renderOrder)[0] ||
      raycaster.intersectObjects(plots.map((p) => p.group))[0];
    return (hit?.object.userData.plot as number | undefined) ?? -1;
  }

  const pointers = new Map<number, PointerEvent>();
  let travelled = 0;
  let pinch: { distance: number; x: number; y: number } | undefined;
  const setZoom = (value: number) => {
    zoom = Math.min(4, Math.max(0.6, value));
    settled = false;
  };
  /** Slides the city by a distance on the page. */
  function slide(dx: number, dy: number) {
    const unit = (2 * look.half) / canvas.clientHeight;
    const side = -dx * unit;
    const ahead = (dy * unit) / Math.sin(LOOK_DOWN);
    pan.x += Math.cos(angle) * side - Math.sin(angle) * ahead;
    pan.y += -Math.sin(angle) * side - Math.cos(angle) * ahead;
    const { w, d } = bounds();
    pan.clampScalar(-Math.max(w, d) / 2, Math.max(w, d) / 2);
    settled = false;
  }

  function onDown(e: PointerEvent) {
    if (!pointers.size) travelled = 0;
    pointers.set(e.pointerId, e);
    canvas.setPointerCapture(e.pointerId);
  }
  function onMove(e: PointerEvent) {
    const before = pointers.get(e.pointerId);
    if (!before) {
      hovered = plotAt(e);
      canvas.style.cursor = hovered >= 0 ? "pointer" : "grab";
      return;
    }
    pointers.set(e.pointerId, e);
    if (pointers.size === 2) {
      const [a, b] = Array.from(pointers.values());
      const next = {
        distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        x: (a.clientX + b.clientX) / 2,
        y: (a.clientY + b.clientY) / 2,
      };
      if (pinch) {
        setZoom((zoom * next.distance) / pinch.distance);
        slide(next.x - pinch.x, next.y - pinch.y);
      }
      pinch = next;
      travelled = Infinity;
      return;
    }
    const dx = e.clientX - before.clientX;
    const dy = e.clientY - before.clientY;
    travelled += Math.abs(dx) + Math.abs(dy);
    if (e.buttons & 2 || e.shiftKey) return slide(dx, dy);
    angle -= dx * 0.006;
    settled = false;
  }
  function onUp(e: PointerEvent) {
    const wasClick = e.type === "pointerup" && e.button === 0 && travelled < 6;
    if (pointers.has(e.pointerId) && wasClick) onPick(plotAt(e));
    pointers.delete(e.pointerId);
    pinch = undefined;
  }
  function onLeave() {
    hovered = -1;
  }
  function onWheel(e: WheelEvent) {
    e.preventDefault();
    setZoom(zoom * (e.deltaY < 0 ? 1.1 : 0.9));
  }
  const onMenu = (e: Event) => e.preventDefault();

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("contextmenu", onMenu);

  let frame = 0;
  let disposed = false;
  let last = 0;
  function draw(ms: number) {
    const seconds = Math.min(0.1, (ms - last) / 1000);
    last = ms;
    now = still ? 3 : ms / 1000;
    const active = selected >= 0 ? selected : hovered;
    if (!settled) moveCamera(seconds);
    paintBackdrop(mood, now);
    animate(now, still ? 0 : seconds, active, selected, angle);
    placeSigns(active);
    renderer.render(scene, camera);
    frame = requestAnimationFrame(draw);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  setMood(mood);
  resize();
  frame = requestAnimationFrame(draw);
  // Canvas text needs the web font, which may arrive after the first drawing.
  document.fonts.load(FONT).then(
    () => !disposed && plots.forEach(({ sign }, i) => sign.update(shown[i], true)),
    () => undefined
  );

  return {
    setMood,
    setSelected: (index) => {
      if (index === selected) return;
      selected = index;
      zoom = 1;
      pan.set(0, 0);
      settled = false;
    },
    setPlots,
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("contextmenu", onMenu);
      clear();
      city.traverse((o) => o instanceof T.Mesh && o.geometry.dispose());
      materials.dispose();
      renderer.dispose();
    },
  };
}
