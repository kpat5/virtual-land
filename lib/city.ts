// Draws the pixel city: a painted sky, skyline and sea on one canvas, and the
// 3D island on a second, transparent canvas above it. Both are drawn at a low
// resolution and scaled up by CSS, which is what makes the pixels.
import * as T from "three";

export type Mood = "Sunset" | "Day" | "Night";
export const MOODS: Mood[] = ["Sunset", "Day", "Night"];

export type Sign = { word: string; color: string; ink: string };

export type City = {
  setMood: (mood: Mood) => void;
  setSelected: (index: number) => void;
  setSigns: (signs: Sign[]) => void;
  dispose: () => void;
};

type Options = {
  sky: HTMLCanvasElement;
  scene: HTMLCanvasElement;
  /** Each plot's position on the ground, from data.json. */
  positions: number[][];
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
const ROADS = [-8, 0, 8];
const SIGN_W = 46;
const SIGN_H = 20;

const rgb = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** The same "random" city on every visit. */
function seededRandom(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function pixelTexture(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D) => void
) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d", { willReadFrequently: true })!);
  const texture = new T.CanvasTexture(canvas);
  texture.magFilter = texture.minFilter = T.NearestFilter;
  texture.generateMipmaps = false;
  return texture;
}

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

/* ---------- The island ---------- */

function createIsland(positions: number[][]) {
  const random = seededRandom(11);
  const city = new T.Group();
  const flat: Record<string, T.MeshLambertMaterial> = {};
  /** Materials that light up, with how strongly they do. */
  const lights: { material: T.MeshLambertMaterial; always: number; strength: number }[] = [];

  const paint = (color: string) =>
    (flat[color] = flat[color] || new T.MeshLambertMaterial({ color }));

  const glow = (color: string) => {
    const material = new T.MeshLambertMaterial({ color, emissive: color });
    lights.push({ material, always: 0.15, strength: 0.7 });
    return material;
  };

  function box(
    parent: T.Object3D,
    [w, h, d]: number[],
    [x, y, z]: number[],
    material: string | T.Material | T.Material[],
    castShadow = true
  ) {
    const mesh = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      typeof material === "string" ? paint(material) : material
    );
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  /** A wall with rows of windows. Some of them are lit after dark. */
  function facade(w: number, h: number, wall: string, trim: string) {
    const pw = Math.round(w * 9);
    const ph = Math.round(h * 9);
    const columns = Math.max(1, Math.floor((pw - 2) / 5));
    const left = Math.floor((pw - columns * 5 + 2) / 2);
    const windows: { x: number; y: number; lit: boolean }[] = [];
    for (let y = 5; y < ph - 5; y += 7) {
      for (let i = 0; i < columns; i++) {
        windows.push({ x: left + i * 5, y, lit: random() < 0.6 });
      }
    }
    const map = pixelTexture(pw, ph, (g) => {
      g.fillStyle = wall;
      g.fillRect(0, 0, pw, ph);
      g.fillStyle = trim;
      g.fillRect(0, 0, pw, 2);
      g.fillRect(0, ph - 2, pw, 2);
      g.globalAlpha = 0.18;
      for (let i = 0; i < (pw * ph) / 40; i++) {
        g.fillRect(Math.floor(random() * pw), Math.floor(random() * ph), 2, 1);
      }
      g.globalAlpha = 1;
      for (const { x, y } of windows) {
        g.fillStyle = "#4d6f8c";
        g.fillRect(x, y, 3, 4);
        g.fillStyle = "#b9dbe2";
        g.fillRect(x, y, 1, 2);
        g.fillStyle = trim;
        g.fillRect(x - 1, y + 4, 5, 1);
      }
    });
    const emissiveMap = pixelTexture(pw, ph, (g) => {
      g.fillStyle = "#000";
      g.fillRect(0, 0, pw, ph);
      windows.forEach(({ x, y, lit }, i) => {
        if (!lit) return;
        g.fillStyle = i % 4 ? "#ffc861" : "#ffe9a8";
        g.fillRect(x, y, 3, 4);
      });
    });
    const material = new T.MeshLambertMaterial({ map, emissiveMap, emissive: "#ffffff" });
    lights.push({ material, always: 0, strength: 1 });
    return material;
  }

  function building(
    parent: T.Object3D,
    [w, h, d]: number[],
    [x, y, z]: number[],
    [wall, trim, roof]: string[]
  ) {
    const front = facade(w, h, wall, trim);
    const side = facade(d, h, wall, trim);
    const top = paint(roof);
    box(parent, [w, h, d], [x, y, z], [side, side, top, top, front, front]);
    box(parent, [w + 0.16, 0.16, d + 0.16], [x, y + h, z], trim);
    box(parent, [w - 0.2, 0.05, d - 0.2], [x, y + h + 0.14, z], roof);
  }

  function clockTower(g: T.Group) {
    building(g, [2, 4.6, 2], [0, 0, 0], ["#c96f52", "#f2dcb8", "#7d3f3c"]);
    building(g, [1.7, 1.5, 1.7], [0, 4.75, 0], ["#e0906a", "#f2dcb8", "#7d3f3c"]);
    for (let side = 0; side < 4; side++) {
      const face = new T.Group();
      face.rotation.y = (side * Math.PI) / 2;
      box(face, [1, 1, 0.06], [0, 5, 0.87], glow("#fff3c8"));
      box(face, [0.1, 0.4, 0.1], [0, 5.5, 0.9], INK);
      box(face, [0.35, 0.1, 0.1], [0.12, 5.45, 0.9], INK);
      g.add(face);
    }
    for (let k = 0; k < 5; k++) {
      const w = 1.9 - k * 0.38;
      box(g, [w, 0.34, w], [0, 6.4 + k * 0.34, 0], "#2f7f7c");
    }
    box(g, [0.08, 0.9, 0.08], [0, 8.1, 0], "#f2dcb8");
    return 9.6;
  }

  function cornerMarket(g: T.Group) {
    building(g, [4, 2, 2.4], [0, 0, 0], ["#f0c070", "#fff0cf", "#b9684a"]);
    for (let k = 0; k < 10; k++) {
      box(g, [0.4, 0.12, 0.8], [-1.8 + k * 0.4, 1.05, 1.55], k % 2 ? "#fff3dc" : "#e8503a");
    }
    ["#e8503a", "#f5a33b", "#74b055", "#ffd166", "#c94f6d"].forEach((fruit, k) => {
      box(g, [0.6, 0.35, 0.45], [-1.6 + k * 0.8, 0, 1.6], "#8a5a40");
      box(g, [0.5, 0.14, 0.35], [-1.6 + k * 0.8, 0.35, 1.6], fruit);
    });
    box(g, [2.4, 0.7, 0.15], [0, 2.3, 0.9], glow("#ff8a5c"));
    box(g, [0.9, 0.6, 0.9], [-1.2, 2.15, -0.4], "#9aa3ad");
    box(g, [1, 0.9, 1], [1.2, 2.15, -0.4], "#8a5a40");
    return 4.2;
  }

  function canalRow(g: T.Group) {
    const houses: [string, number][] = [
      ["#d9695f", 3.6],
      ["#f2b35e", 4.2],
      ["#5fa8a0", 3.4],
      ["#e8dcc0", 4.5],
      ["#c4788f", 3.8],
    ];
    houses.forEach(([wall, h], k) => {
      const z = -2.2 + k * 1.1;
      building(g, [2, h, 1.08], [0, 0, z], [wall, "#fff0d6", "#6d4552"]);
      for (let j = 0; j < 3; j++) {
        box(g, [2 - j * 0.05, 0.22, 0.9 - j * 0.3], [0, h + 0.15 + j * 0.22, z], "#8a4a4c");
      }
      box(g, [0.06, 0.7, 0.35], [1.02, 0, z + 0.2], "#4a3148");
    });
    return 6;
  }

  function starlightCinema(g: T.Group) {
    building(g, [4, 3.4, 2.4], [0, 0, 0], ["#35707f", "#f3d9a4", "#24475a"]);
    box(g, [1, 5, 0.5], [-1.2, 0, 1.3], "#c23f4a");
    for (let k = 0; k < 5; k++) {
      box(g, [0.55, 0.55, 0.08], [-1.2, 0.95 + k * 0.78, 1.58], glow(k % 2 ? "#ffd166" : "#fff3c8"));
    }
    box(g, [2.6, 0.35, 1], [0.55, 1.25, 1.6], "#c23f4a");
    box(g, [2.4, 0.2, 0.06], [0.55, 1.32, 2.12], glow("#ffe9a8"));
    for (let k = 0; k < 3; k++) {
      box(g, [0.6, 0.9, 0.06], [-0.2 + k * 0.8, 0.15, 1.23], glow("#ffb45e"));
    }
    box(g, [1.2, 0.5, 1], [1, 3.55, -0.3], "#9aa3ad");
    return 6.2;
  }

  function tree([x, z]: number[], size: number, leaves = "#4f8f4a") {
    box(city, [0.16, 0.5 * size, 0.16], [x, 0.1, z], "#6d4a3a");
    box(city, [0.8 * size, 0.6 * size, 0.8 * size], [x, 0.1 + 0.45 * size, z], leaves);
    box(city, [0.5 * size, 0.4 * size, 0.5 * size], [x, 0.1 + 1.05 * size, z], "#74b055");
  }

  function lamp(x: number, z: number) {
    box(city, [0.08, 1.1, 0.08], [x, 0.1, z], "#3a3350");
    box(city, [0.24, 0.2, 0.24], [x, 1.2, z], glow("#ffd98a"));
  }

  // Ground, roads and pavements
  box(city, [20.6, 0.9, 20.6], [0, -1.1, 0], "#8b6a5c");
  box(city, [21, 0.25, 21], [0, -0.25, 0], "#d9c3a0");
  box(city, [19.6, 0.06, 19.6], [0, 0, 0], "#7fae62", false);
  for (const road of ROADS) {
    box(city, [19.6, 0.05, 1.8], [0, 0.05, road], "#59576b", false);
    box(city, [1.8, 0.052, 19.6], [road, 0.05, 0], "#59576b", false);
    for (let i = -9; i < 10; i += 1.4) {
      if (ROADS.some((crossing) => Math.abs(crossing - i) < 1.1)) continue;
      box(city, [0.6, 0.02, 0.1], [i, 0.1, road], "#f3dfa8", false);
      box(city, [0.1, 0.02, 0.6], [road, 0.1, i], "#f3dfa8", false);
    }
  }
  for (const x of [-4, 4]) {
    for (const z of [-4, 4]) box(city, [6.1, 0.14, 6.1], [x, 0.02, z], "#cdb99a");
  }
  for (const side of [-1.25, 1.25]) {
    for (let i = -0.6; i <= 0.7; i += 0.3) {
      box(city, [0.14, 0.02, 0.4], [i, 0.11, side], "#f5ead2", false);
      box(city, [0.4, 0.02, 0.14], [side, 0.11, i], "#f5ead2", false);
    }
  }

  // The plots. Any added to data.json after the first four get a plain tower.
  const designs = [clockTower, cornerMarket, canalRow, starlightCinema];
  const plots = positions.map(([x, z], i) => {
    const group = new T.Group();
    group.position.set(x * 2, 0.16, z * 2);
    let signHeight = 5;
    if (designs[i]) signHeight = designs[i](group);
    else building(group, [2, 3, 2], [0, 0, 0], ["#8c9fc0", "#eef0ea", "#4c5a80"]);
    group.traverse((o) => (o.userData.plot = i));
    city.add(group);
    const sign = new T.Sprite(new T.SpriteMaterial({ depthTest: false, transparent: true }));
    sign.userData.plot = i;
    sign.visible = false;
    group.add(sign);
    return { group, sign, signHeight };
  });

  // Neighbours: scenery that is not for sale
  const paints = [
    ["#e7b08a", "#fff0d6", "#8a4a4c"],
    ["#7fb0b5", "#f3ead2", "#3f6470"],
    ["#d98a7a", "#ffe9c8", "#6d4552"],
    ["#efd9a7", "#fffaf0", "#a8654a"],
    ["#8c9fc0", "#eef0ea", "#4c5a80"],
    ["#c9788a", "#ffe6d8", "#6b3f58"],
  ];
  [
    [-5.9, -5.9, 1.6, 1.6, 2.4],
    [-2.2, -6, 1.5, 1.4, 1.8],
    [-6.1, -2.2, 1.4, 1.5, 3],
    [6.1, -6, 1.5, 1.5, 3.6],
    [2.2, -6.1, 1.6, 1.3, 2.6],
    [4.2, -6.1, 1.4, 1.3, 1.8],
    [-6.2, 6.1, 1.4, 1.4, 2.2],
    [-6.2, 3.6, 1.3, 2, 2.8],
  ].forEach(([x, z, w, d, h], i) => {
    building(city, [w, h, d], [x, 0.16, z], paints[i % paints.length]);
    if (i % 2) box(city, [0.4, 0.4, 0.4], [x + 0.2, h + 0.31, z], "#9aa3ad");
  });

  [
    [-1.6, -2], [-1.7, 1.6], [1.7, 1.6], [1.6, -1.7], [6.4, -1.8], [6.4, 1.8],
    [3.4, 6.3], [4.7, 6.4], [2, 6.3], [-2, 6.3], [-3.8, 6.4], [-2, -4.2],
  ].forEach((at, i) => tree(at, 0.8 + random() * 0.35, i % 4 === 2 ? "#e58a5a" : undefined));
  for (const edge of [-9.4, 9.4]) {
    for (let i = -6; i < 7; i += 2.2) {
      tree([edge, i], 0.7 + random() * 0.3);
      tree([i, edge], 0.7 + random() * 0.3);
    }
  }
  for (const side of [-1.15, 1.15]) {
    for (const along of [-6, -3.4, 3.4, 6]) lamp(side, along);
    for (const along of [-5, 5]) lamp(along, side);
  }

  const cars = ["#e8503a", "#ffd166", "#5fa8a0", "#fff3dc", "#c4788f", "#4c7fb0"].map((color) => {
    const car = new T.Group();
    box(car, [0.95, 0.3, 0.5], [0, 0.12, 0], color);
    box(car, [0.5, 0.25, 0.44], [-0.05, 0.42, 0], "#b9dbe2");
    for (const x of [-0.3, 0.3]) box(car, [0.2, 0.2, 0.56], [x, 0.04, 0], INK);
    box(car, [0.05, 0.12, 0.4], [0.48, 0.2, 0], glow("#ffe9a8"));
    city.add(car);
    return car;
  });

  const boat = new T.Group();
  box(boat, [1.6, 0.4, 0.8], [0, 0, 0], "#fff3dc");
  box(boat, [0.7, 0.5, 0.6], [-0.2, 0.4, 0], "#e8503a");
  box(boat, [0.08, 1.2, 0.08], [0.4, 0.4, 0], "#6d4a3a");
  boat.rotation.y = Math.PI / 2;
  city.add(boat);

  // The glowing edge around the plot under the pointer, or the chosen one
  const outline = new T.Group();
  const edge = glow("#ffd166");
  for (const s of [-3.05, 3.05]) {
    box(outline, [6.3, 0.1, 0.18], [0, 0.16, s], edge, false);
    box(outline, [0.18, 0.1, 6.3], [s, 0.16, 0], edge, false);
  }
  city.add(outline);

  function animate(time: number, active: number) {
    cars.forEach((car, i) => {
      const road = ROADS[i % 3];
      const way = i % 2 ? 1 : -1;
      const along = (((time * (1.1 + i * 0.13) + i * 5) % 19) - 9.5) * way;
      if (i < 3) {
        car.position.set(along, 0.1, road + way * 0.42);
        car.rotation.y = way > 0 ? 0 : Math.PI;
      } else {
        car.position.set(road - way * 0.42, 0.1, along);
        car.rotation.y = (-way * Math.PI) / 2;
      }
    });
    boat.position.set(13.5, -1 + Math.sin(time * 1.5) * 0.08, Math.sin(time * 0.12) * 9);
    plots.forEach(({ sign, signHeight }, i) => {
      sign.position.set(0, signHeight + Math.round(Math.sin(time * 2 + i) * 2) * 0.08, 0);
    });
    outline.visible = active >= 0;
    if (active >= 0) {
      const { x, z } = plots[active].group.position;
      outline.position.set(x, 0, z);
    }
  }

  return { city, plots, lights, animate };
}

/** A small signboard with crisp letters, one texture pixel per screen pixel. */
function signTexture({ word, color, ink }: Sign) {
  return pixelTexture(SIGN_W, SIGN_H, (g) => {
    g.font = '700 12px "Pixelify Sans", monospace';
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(word, SIGN_W / 2, 8.5);
    const image = g.getImageData(0, 0, SIGN_W, SIGN_H);
    const [frame, fill, text] = [INK, color, ink].map(rgb);
    for (let y = 0; y < SIGN_H; y++) {
      for (let x = 0; x < SIGN_W; x++) {
        const at = (y * SIGN_W + x) * 4;
        const isText = image.data[at + 3] > 110;
        const isPost = y > 15;
        const isFrame = x < 2 || x >= SIGN_W - 2 || y < 2 || y > 13;
        const empty = isPost && (x < 20 || x > 25);
        const c = isPost || isFrame ? frame : isText ? text : fill;
        image.data.set([c[0], c[1], c[2], empty ? 0 : 255], at);
      }
    }
    g.putImageData(image, 0, 0);
  });
}

/* ---------- Camera, input and drawing ---------- */

export function createCity({ sky, scene: canvas, positions, onPick }: Options): City {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const paintBackdrop = createBackdrop(sky);
  const { city, plots, lights, animate } = createIsland(positions);

  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: false });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.BasicShadowMap;

  const scene = new T.Scene();
  const ambient = new T.AmbientLight();
  const sun = new T.DirectionalLight();
  sun.position.set(-9, 15, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.002;
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15 });
  scene.add(ambient, sun, city);

  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);
  let mood: Mood = "Sunset";
  let selected = -1;
  let hovered = -1;
  let angle = Math.PI / 4;
  let zoom = 1;
  /** The size of one drawn pixel, in the city's units. */
  const pixel = new T.Vector2();

  function updateCamera() {
    const aspect = canvas.clientWidth / canvas.clientHeight;
    const half = Math.max(10.9, 14.8 / aspect) / zoom;
    Object.assign(camera, {
      left: -half * aspect,
      right: half * aspect,
      top: half,
      bottom: -half,
    });
    camera.position.set(Math.sin(angle) * 40, 27, Math.cos(angle) * 40);
    camera.lookAt(0, aspect < 0.8 ? 1 : 2.1, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // Signs keep the same size on screen at every zoom level.
    pixel.set((2 * half * aspect) / canvas.width, (2 * half) / canvas.height);
    plots.forEach(({ sign }) => sign.scale.set(SIGN_W * pixel.x, SIGN_H * pixel.y, 1));
  }

  /** Lines each sign up with the pixel grid, so its letters stay whole. */
  function snapSigns() {
    const right = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    plots.forEach(({ group, sign }) => {
      const at = sign.position.clone().add(group.position).project(camera);
      const x = ((at.x + 1) / 2) * canvas.width;
      const y = ((at.y + 1) / 2) * canvas.height;
      sign.position
        .addScaledVector(right, (Math.round(x) - x) * pixel.x)
        .addScaledVector(up, (Math.round(y) - y) * pixel.y);
    });
  }

  function resize() {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    const scale = canvas.clientWidth > 1100 ? 3 : 2;
    const w = Math.ceil(canvas.clientWidth / scale);
    const h = Math.ceil(canvas.clientHeight / scale);
    sky.width = w;
    sky.height = h;
    renderer.setSize(w, h, false);
    updateCamera();
  }

  function setMood(next: Mood) {
    mood = next;
    const p = PALETTES[mood];
    ambient.color.set(p.ambient);
    ambient.intensity = p.ambientPower;
    sun.color.set(p.sunlight);
    sun.intensity = p.sunPower;
    lights.forEach(({ material, always, strength }) => {
      material.emissiveIntensity = always + p.windows * strength;
    });
  }

  let signs: Sign[] = [];
  function drawSigns() {
    plots.forEach(({ sign: sprite }, i) => {
      const sign = signs[i];
      sprite.visible = !!sign;
      if (!sign) return;
      sprite.material.map?.dispose();
      sprite.material.map = signTexture(sign);
      sprite.material.needsUpdate = true;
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
    // Signs are drawn over everything, so they also win the click.
    const signHit = raycaster.intersectObjects(plots.map((p) => p.sign).filter((s) => s.visible))[0];
    const hit = signHit || raycaster.intersectObject(city, true).find((h) => !(h.object instanceof T.Sprite));
    return (hit?.object.userData.plot as number | undefined) ?? -1;
  }

  const pointers = new Map<number, PointerEvent>();
  let travelled = 0;
  let pinch = 0;
  const setZoom = (value: number) => {
    zoom = Math.min(2.6, Math.max(0.7, value));
    updateCamera();
  };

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
      const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (pinch) setZoom((zoom * distance) / pinch);
      pinch = distance;
      travelled = Infinity;
      return;
    }
    const dx = e.clientX - before.clientX;
    travelled += Math.abs(dx) + Math.abs(e.clientY - before.clientY);
    angle -= dx * 0.006;
    updateCamera();
  }
  function onUp(e: PointerEvent) {
    if (pointers.has(e.pointerId) && e.type === "pointerup" && travelled < 6) onPick(plotAt(e));
    pointers.delete(e.pointerId);
    pinch = 0;
  }
  function onLeave() {
    hovered = -1;
  }
  function onWheel(e: WheelEvent) {
    e.preventDefault();
    setZoom(zoom * (e.deltaY < 0 ? 1.1 : 0.9));
  }

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("wheel", onWheel, { passive: false });

  let frame = 0;
  let disposed = false;
  function draw(ms: number) {
    const time = still ? 3 : ms / 1000;
    paintBackdrop(mood, time);
    animate(time, selected >= 0 ? selected : hovered);
    snapSigns();
    renderer.render(scene, camera);
    frame = requestAnimationFrame(draw);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  setMood(mood);
  resize();
  frame = requestAnimationFrame(draw);
  // Canvas text needs the web font, which may arrive after the first drawing.
  document.fonts.load('700 12px "Pixelify Sans"').then(
    () => !disposed && drawSigns(),
    () => undefined
  );

  return {
    setMood,
    setSelected: (index) => (selected = index),
    setSigns: (next) => {
      signs = next;
      drawSigns();
    },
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
      scene.traverse((o) => {
        if (!(o instanceof T.Mesh || o instanceof T.Sprite)) return;
        o.geometry.dispose();
        const materials = Array.isArray(o.material) ? o.material : [o.material];
        materials.forEach((m) => {
          m.map?.dispose();
          m.emissiveMap?.dispose();
          m.dispose();
        });
      });
      renderer.dispose();
    },
  };
}
