// The city's buildings, one function for each kind in lib/catalog.ts. A plot is
// 6 units wide, centred on 0. Heights start at the plot's surface.
import * as T from "three";

type Size = [number, number, number];
type Spot = [number, number, number];
type Paint = [wall: string, trim: string, roof: string];

/** The same "random" city on every visit. */
export function seededRandom(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function pixelTexture(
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

/** Materials that every plot shares. */
export function createMaterials() {
  const random = seededRandom(11);
  const flat = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const glow = new T.MeshBasicMaterial({ vertexColors: true });
  const facades = new Map<string, T.MeshLambertMaterial>();
  let brightness = 0;

  /** A wall with rows of windows. Some of them are lit after dark. */
  function facade(w: number, h: number, wall: string, trim: string) {
    const pw = Math.round(w * 9);
    const ph = Math.round(h * 9);
    const key = [pw, ph, wall, trim].join();
    const known = facades.get(key);
    if (known) return known;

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
    const material = new T.MeshLambertMaterial({
      map,
      emissiveMap,
      emissive: "#ffffff",
      emissiveIntensity: brightness,
    });
    facades.set(key, material);
    return material;
  }

  return {
    flat,
    glow,
    facade,
    setWindows(next: number) {
      brightness = next;
      facades.forEach((material) => (material.emissiveIntensity = next));
    },
    dispose() {
      flat.dispose();
      glow.dispose();
      facades.forEach((material) => {
        material.map?.dispose();
        material.emissiveMap?.dispose();
        material.dispose();
      });
    },
  };
}
export type Materials = ReturnType<typeof createMaterials>;

/**
 * Collects simple shapes and joins those that share a material into one mesh.
 * A plot has up to a few hundred shapes, so drawing them one by one is slow.
 */
export class Builder {
  private parts = new Map<T.Material, T.BufferGeometry[]>();
  private place = new T.Matrix4();
  readonly movers: { object: T.Object3D; move: (object: T.Object3D, time: number) => void }[] = [];

  constructor(private materials: Materials) {}

  private add(geometry: T.BufferGeometry, [x, y, z]: Spot, material: T.Material, color = "#ffffff") {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    if (part !== geometry) geometry.dispose();
    part.translate(x, y, z).applyMatrix4(this.place);
    const { r, g, b } = new T.Color(color);
    const count = part.getAttribute("position").count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
    part.setAttribute("color", new T.BufferAttribute(colors, 3));
    this.parts.set(material, [...(this.parts.get(material) || []), part]);
  }

  /** Draws everything inside `draw` turned and moved. */
  at(turn: Spot, move: Spot, draw: () => void) {
    const before = this.place.clone();
    const here = new T.Matrix4().makeRotationFromEuler(new T.Euler(...turn)).setPosition(...move);
    this.place.multiply(here);
    draw();
    this.place.copy(before);
  }

  box([w, h, d]: Size, [x, y, z]: Spot, color: string) {
    this.add(new T.BoxGeometry(w, h, d), [x, y + h / 2, z], this.materials.flat, color);
  }

  /** Like box, but as bright at night as it is by day. */
  glow([w, h, d]: Size, [x, y, z]: Spot, color: string) {
    this.add(new T.BoxGeometry(w, h, d), [x, y + h / 2, z], this.materials.glow, color);
  }

  /** A round tower, cone or disc. */
  round([bottom, top, h]: Size, [x, y, z]: Spot, color: string, sides = 8) {
    this.add(new T.CylinderGeometry(top, bottom, h, sides), [x, y + h / 2, z], this.materials.flat, color);
  }

  /** A dome made of stacked rings, optionally pointed like an onion. */
  dome(radius: number, [x, y, z]: Spot, color: string, pointed = false) {
    const rings = pointed ? [0.88, 1, 1, 0.9, 0.7, 0.42, 0.18] : [1, 0.94, 0.8, 0.56, 0.25];
    const h = (radius * (pointed ? 1.7 : 1)) / rings.length;
    rings.forEach((r, i) => this.round([radius * r, radius * r, h], [x, y + i * h, z], color));
  }

  /** A block with windows on all four sides. */
  building([w, h, d]: Size, [x, y, z]: Spot, [wall, trim, roof]: Paint, cornice = true) {
    const front = this.materials.facade(w, h, wall, trim);
    const side = this.materials.facade(d, h, wall, trim);
    const middle: Spot = [x, y + h / 2, z];
    this.add(new T.PlaneGeometry(w, h).translate(0, 0, d / 2), middle, front);
    this.add(new T.PlaneGeometry(w, h).translate(0, 0, d / 2).rotateY(Math.PI), middle, front);
    this.add(new T.PlaneGeometry(d, h).translate(0, 0, w / 2).rotateY(Math.PI / 2), middle, side);
    this.add(new T.PlaneGeometry(d, h).translate(0, 0, w / 2).rotateY(-Math.PI / 2), middle, side);
    if (cornice) {
      this.box([w + 0.16, 0.16, d + 0.16], [x, y + h, z], trim);
      this.box([w - 0.2, 0.05, d - 0.2], [x, y + h + 0.14, z], roof);
    } else {
      this.box([w, 0.04, d], [x, y + h - 0.02, z], roof);
    }
  }

  tree([x, z]: [number, number], size = 1, leaves = "#4f8f4a") {
    this.box([0.16, 0.5 * size, 0.16], [x, 0, z], "#6d4a3a");
    this.box([0.8 * size, 0.6 * size, 0.8 * size], [x, 0.45 * size, z], leaves);
    this.box([0.5 * size, 0.4 * size, 0.5 * size], [x, 1.05 * size, z], "#74b055");
  }

  /** A part that moves by itself. It keeps its own pivot. */
  mover(pivot: Spot, draw: (part: Builder) => void, move: (object: T.Object3D, time: number) => void) {
    const part = new Builder(this.materials);
    draw(part);
    const object = part.finish();
    object.position.set(...pivot);
    this.movers.push({ object, move });
  }

  finish(): T.Group {
    const group = new T.Group();
    this.parts.forEach((parts, material) => {
      const joined = new T.BufferGeometry();
      for (const name of ["position", "normal", "uv", "color"]) {
        const arrays = parts.map((part) => (part.getAttribute(name) as T.BufferAttribute).array as Float32Array);
        const all = new Float32Array(arrays.reduce((sum, array) => sum + array.length, 0));
        let offset = 0;
        for (const array of arrays) {
          all.set(array, offset);
          offset += array.length;
        }
        joined.setAttribute(name, new T.BufferAttribute(all, name === "uv" ? 2 : 3));
      }
      parts.forEach((part) => part.dispose());
      const mesh = new T.Mesh(joined, material);
      mesh.castShadow = mesh.receiveShadow = material !== this.materials.glow;
      group.add(mesh);
    });
    this.movers.forEach(({ object }) => group.add(object));
    return group;
  }
}

/* ---------- Ordinary plots ---------- */

const INK = "#2b2140";
const GRASS = "#7fae62";
const WATER = "#4fb8d8";

// Each function returns the height at which the plot's billboard stands.

function cityPark(b: Builder) {
  b.box([5.9, 0.08, 5.9], [0, 0, 0], GRASS);
  b.box([5.9, 0.03, 0.8], [0, 0.08, 1.2], "#e6cfa2");
  b.box([0.8, 0.03, 5.9], [1.2, 0.08, 0], "#e6cfa2");
  b.round([1.5, 1.5, 0.08], [-1.2, 0.08, -1.2], "#d9c3a0", 10);
  b.round([1.3, 1.3, 0.05], [-1.2, 0.14, -1.2], WATER, 10);
  b.round([0.3, 0.2, 0.5], [-1.2, 0.14, -1.2], "#fff3dc");
  b.box([0.12, 0.5, 0.12], [-1.2, 0.6, -1.2], "#d8f6fa");
  // Bandstand
  b.round([0.95, 0.95, 0.2], [1.3, 0.1, 1.3], "#fff3dc");
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    b.box([0.1, 1, 0.1], [1.3 + Math.cos(a) * 0.75, 0.3, 1.3 + Math.sin(a) * 0.75], "#fff3dc");
  }
  b.round([1.15, 0.1, 0.8], [1.3, 1.3, 1.3], "#e8503a");
  [[-1, 2.1], [2.1, -0.6]].forEach(([x, z]) => {
    b.box([0.8, 0.1, 0.3], [x, 0.3, z], "#a8654a");
    b.box([0.8, 0.3, 0.08], [x, 0.4, z + 0.16], "#a8654a");
  });
  const spots: [number, number][] = [
    [-2.4, -2.5], [-0.8, -2.6], [2.4, -2.4], [-2.5, 0.2], [-2.4, 2.4], [0, 2.5], [2.5, 2.6], [2.3, -1.3], [0.3, -0.3],
  ];
  spots.forEach((at, i) => b.tree(at, 0.95 + (i % 3) * 0.2, ["#4f8f4a", "#5c9c4c", "#e58a5a"][i % 3]));
  return 3.2;
}

function waterPark(b: Builder) {
  b.box([5.9, 0.1, 5.9], [0, 0, 0], "#f1dcae");
  b.box([3.6, 0.1, 4.6], [0.9, 0.06, 0.4], "#ffffff");
  b.box([3.3, 0.1, 4.3], [0.9, 0.08, 0.4], WATER);
  for (let i = 0; i < 4; i++) b.box([2.6 - (i % 2) * 0.8, 0.02, 0.12], [0.9, 0.18, 0.2 + i * 0.6], "#d8f6fa");
  // Slide tower, with two slides running down into the pool
  for (const x of [-2.6, -1.4]) for (const z of [-2.6, -1.4]) b.box([0.16, 3, 0.16], [x, 0, z], "#fff3dc");
  b.box([1.5, 0.15, 1.5], [-2, 3, -2], "#a8654a");
  b.round([1.15, 0.05, 0.9], [-2, 4, -2], "#ffd166", 4);
  for (const x of [-2.6, -1.4]) for (const z of [-2.6, -1.4]) b.box([0.1, 0.9, 0.1], [x, 3.1, z], "#fff3dc");
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const y = 2.8 * (1 - t) ** 1.3 + 0.2;
    b.box([0.42, 0.16, 0.7], [-1.2 + t * 2.2, y, -2.1 + Math.sin(t * Math.PI) * 0.5], "#e8503a");
    b.box([0.7, 0.16, 0.42], [-2.1 + Math.sin(t * Math.PI) * 0.5 + t * 1.8, y, -1.2 + t * 2.6], "#ffb833");
  }
  [["#e8503a", -2.2, 1.4], ["#5fa8a0", -2.2, 2.5], ["#c4788f", 2.2, -2.5]].forEach(([color, x, z]) => {
    b.box([0.08, 0.9, 0.08], [+x, 0.1, +z], "#fff3dc");
    b.round([0.6, 0.05, 0.35], [+x, 0.9, +z], color as string);
    b.box([0.35, 0.14, 0.8], [+x + 0.5, 0.1, +z], "#ffffff");
  });
  for (const [x, z, color] of [[0.4, 1.6, "#ffd166"], [1.7, 0.2, "#e8503a"]] as const) {
    b.round([0.26, 0.26, 0.1], [x, 0.18, z], color);
  }
  return 5.4;
}

function cityBank(b: Builder) {
  const marble = "#efe6d2";
  for (let i = 0; i < 3; i++) b.box([5 - i * 0.3, 0.2, 4.2 - i * 0.3], [0, i * 0.2, 0], "#d6cbb4");
  b.building([3.8, 2.4, 2.6], [0, 0.6, -0.4], ["#dfd3b9", marble, "#8c7f6a"]);
  for (let i = 0; i < 5; i++) {
    b.round([0.24, 0.2, 2.2], [-1.7 + i * 0.85, 0.7, 1.4], marble);
    b.box([0.56, 0.12, 0.56], [-1.7 + i * 0.85, 0.6, 1.4], marble);
  }
  b.box([4.4, 0.4, 3.6], [0, 2.95, 0], marble);
  for (let i = 0; i < 5; i++) b.box([4.4 - i * 0.85, 0.24, 3.4], [0, 3.35 + i * 0.24, 0], i % 2 ? marble : "#dfd3b9");
  // A gold coin on the gable
  b.glow([0.7, 0.7, 0.1], [0, 3.42, 1.75], "#ffc93c");
  b.glow([0.12, 0.44, 0.06], [0, 3.55, 1.83], "#a8701c");
  b.box([0.9, 1.5, 0.1], [0, 0.6, 0.95], "#6d4a3a");
  for (const x of [-2.5, 2.5]) {
    b.box([0.5, 0.5, 0.5], [x, 0, 2.3], "#c9b98f");
    b.round([0.28, 0.28, 0.14], [x, 0.5, 2.3], "#ffc93c");
    b.round([0.28, 0.28, 0.14], [x, 0.68, 2.3], "#ffd970");
  }
  return 5.4;
}

function canalHomes(b: Builder) {
  const houses: [string, number][] = [
    ["#d9695f", 3.6], ["#f2b35e", 4.2], ["#5fa8a0", 3.4], ["#e8dcc0", 4.5], ["#c4788f", 3.8],
  ];
  houses.forEach(([wall, h], k) => {
    const z = -2.2 + k * 1.1;
    b.building([2.2, h, 1.08], [-0.8, 0, z], [wall, "#fff0d6", "#6d4552"]);
    for (let j = 0; j < 3; j++) {
      b.box([2.2 - j * 0.05, 0.22, 0.9 - j * 0.3], [-0.8, h + 0.15 + j * 0.22, z], "#8a4a4c");
    }
    b.box([0.06, 0.7, 0.35], [0.32, 0, z + 0.2], "#4a3148");
  });
  b.box([1.5, 0.06, 5.9], [2.1, 0, 0], WATER);
  b.box([0.14, 0.2, 5.9], [1.3, 0, 0], "#d9c3a0");
  b.box([0.5, 0.25, 1.2], [2.1, 0.05, -1.2], "#a8654a");
  b.box([0.5, 0.25, 1.2], [2.1, 0.05, 1.6], "#e8503a");
  return 6;
}

function cornerMarket(b: Builder) {
  b.building([4, 2, 2.4], [0, 0, -0.4], ["#f0c070", "#fff0cf", "#b9684a"]);
  for (let k = 0; k < 10; k++) {
    b.box([0.4, 0.12, 0.8], [-1.8 + k * 0.4, 1.05, 1.15], k % 2 ? "#fff3dc" : "#e8503a");
  }
  ["#e8503a", "#f5a33b", "#74b055", "#ffd166", "#c94f6d"].forEach((fruit, k) => {
    b.box([0.6, 0.35, 0.45], [-1.6 + k * 0.8, 0, 1.2], "#8a5a40");
    b.box([0.5, 0.14, 0.35], [-1.6 + k * 0.8, 0.35, 1.2], fruit);
  });
  b.glow([2.4, 0.7, 0.15], [0, 2.3, 0.5], "#ff8a5c");
  b.box([0.9, 0.6, 0.9], [-1.2, 2.15, -0.8], "#9aa3ad");
  b.box([1, 0.9, 1], [1.2, 2.15, -0.8], "#8a5a40");
  b.tree([-2.4, 2.3]);
  b.tree([2.4, 2.3], 0.9);
  return 4.2;
}

function starlightCinema(b: Builder) {
  b.building([4, 3.4, 2.4], [0, 0, -0.4], ["#35707f", "#f3d9a4", "#24475a"]);
  b.box([1, 5, 0.5], [-1.2, 0, 0.9], "#c23f4a");
  for (let k = 0; k < 5; k++) {
    b.glow([0.55, 0.55, 0.08], [-1.2, 0.95 + k * 0.78, 1.18], k % 2 ? "#ffd166" : "#fff3c8");
  }
  b.box([2.6, 0.35, 1], [0.55, 1.25, 1.2], "#c23f4a");
  b.glow([2.4, 0.2, 0.06], [0.55, 1.32, 1.72], "#ffe9a8");
  for (let k = 0; k < 3; k++) b.glow([0.6, 0.9, 0.06], [-0.2 + k * 0.8, 0.15, 0.83], "#ffb45e");
  b.box([1.2, 0.5, 1], [1, 3.55, -0.7], "#9aa3ad");
  b.box([1.6, 0.03, 1.4], [0.6, 0, 2.2], "#c23f4a");
  return 6;
}

function clockTower(b: Builder) {
  b.building([2, 4.6, 2], [0, 0, 0], ["#c96f52", "#f2dcb8", "#7d3f3c"]);
  b.building([1.7, 1.5, 1.7], [0, 4.75, 0], ["#e0906a", "#f2dcb8", "#7d3f3c"]);
  for (let side = 0; side < 4; side++) {
    b.at([0, (side * Math.PI) / 2, 0], [0, 0, 0], () => {
      b.glow([1, 1, 0.06], [0, 5, 0.87], "#fff3c8");
      b.box([0.1, 0.4, 0.1], [0, 5.5, 0.9], INK);
      b.box([0.35, 0.1, 0.1], [0.12, 5.45, 0.9], INK);
      b.tree([2.2, 2.2], 0.9);
    });
  }
  for (let k = 0; k < 5; k++) b.box([1.9 - k * 0.38, 0.34, 1.9 - k * 0.38], [0, 6.4 + k * 0.34, 0], "#2f7f7c");
  b.box([0.08, 0.9, 0.08], [0, 8.1, 0], "#f2dcb8");
  return 9.2;
}

function funFair(b: Builder) {
  b.box([5.9, 0.06, 5.9], [0, 0, 0], "#e3c48f");
  const hub: Spot = [0, 3, -1.2];
  for (const z of [-1.75, -0.65]) {
    b.at([0, 0, 0.32], [0.95, 0, z], () => b.box([0.16, 3.1, 0.16], [0, 0, 0], "#fff3dc"));
    b.at([0, 0, -0.32], [-0.95, 0, z], () => b.box([0.16, 3.1, 0.16], [0, 0, 0], "#fff3dc"));
  }
  b.mover(
    hub,
    (wheel) => {
      const cabins = ["#e8503a", "#ffd166", "#5fa8a0", "#c4788f", "#4c7fb0", "#74b055", "#f5a33b", "#9a6fb0"];
      cabins.forEach((color, i) => {
        wheel.at([0, 0, (i * Math.PI) / 4], [0, 0, 0], () => {
          wheel.box([0.1, 2.4, 0.1], [0, 0, 0], "#fff3dc");
          wheel.at([0, 0, Math.PI / 8], [0, 0, 0], () => wheel.glow([1.9, 0.1, 0.1], [0, 2.15, 0], "#ffe9a8"));
          wheel.box([0.55, 0.5, 0.6], [0, 2.1, 0], color);
        });
      });
      wheel.box([0.5, 0.5, 1.3], [0, -0.25, 0], "#e8503a");
    },
    (wheel, time) => (wheel.rotation.z = time * 0.3)
  );
  for (const [x, color] of [[-1.7, "#e8503a"], [1.7, "#4c7fb0"]] as const) {
    b.round([0.95, 0.95, 0.9], [x, 0, 1.6], "#fff3dc");
    b.round([1.15, 0.05, 1], [x, 0.9, 1.6], color);
    b.box([0.4, 0.6, 0.1], [x, 0, 2.5], color);
    b.box([0.06, 0.5, 0.06], [x, 1.8, 1.6], "#fff3dc");
    b.box([0.3, 0.2, 0.05], [x + 0.16, 2.1, 1.6], "#ffd166");
  }
  b.box([0.9, 0.9, 0.6], [0, 0, 2.4], "#ffd166");
  b.box([1.1, 0.14, 0.8], [0, 0.9, 2.4], "#e8503a");
  return 6.2;
}

function stadium(b: Builder) {
  b.box([5.9, 0.1, 5.9], [0, 0, 0], "#b9b4c4");
  for (let i = 0; i < 5; i++) b.box([0.64, 0.06, 2.4], [-1.28 + i * 0.64, 0.1, 0], i % 2 ? "#5fa04e" : "#74b55e");
  b.box([0.06, 0.02, 2.4], [0, 0.16, 0], "#ffffff");
  b.box([0.7, 0.02, 0.7], [0, 0.155, 0], "#ffffff");
  b.box([0.56, 0.02, 0.56], [0, 0.165, 0], "#74b55e");
  for (const x of [-1.5, 1.5]) b.box([0.08, 0.4, 0.8], [x, 0.16, 0], "#ffffff");
  const crowd = ["#e8503a", "#fff3dc", "#4c7fb0", "#ffd166"];
  for (let step = 0; step < 4; step++) {
    const h = 0.4 + step * 0.4;
    for (const s of [-1, 1]) {
      b.box([3.5 + step * 0.6, h, 0.32], [0, 0.1, s * (1.45 + step * 0.31)], "#8c8799");
      b.box([0.32, h, 2.7 + step * 0.6], [s * (1.85 + step * 0.31), 0.1, 0], "#8c8799");
      for (let i = 0; i < 9 + step; i++) {
        const along = (i - (8 + step) / 2) * 0.36;
        b.box([0.2, 0.18, 0.2], [along, h + 0.1, s * (1.45 + step * 0.31)], crowd[(i * 3 + step) % 4]);
        if (i < 7 + step) {
          b.box([0.2, 0.18, 0.2], [s * (1.85 + step * 0.31), h + 0.1, (i - (6 + step) / 2) * 0.36], crowd[(i + step) % 4]);
        }
      }
    }
  }
  for (const x of [-2.75, 2.75]) {
    for (const z of [-2.75, 2.75]) {
      b.box([0.16, 3.6, 0.16], [x, 0, z], "#5b5670");
      b.glow([0.7, 0.45, 0.2], [x, 3.6, z], "#fff8d8");
    }
  }
  return 4.6;
}

function skyOffices(b: Builder) {
  b.box([5.4, 0.3, 4.4], [0, 0, 0], "#c3c9d6");
  b.building([2, 7, 2], [-1.35, 0.3, -0.5], ["#4f8fa8", "#8fc3d1", "#2f5d72"], false);
  b.building([2, 5.4, 2], [1.35, 0.3, 0.3], ["#5f7fb0", "#9db6da", "#38507c"], false);
  b.box([1, 0.5, 0.8], [0, 3.6, 0], "#dfe7f2");
  b.round([0.85, 0.85, 0.12], [1.35, 5.7, 0.3], "#59576b");
  b.box([0.12, 0.03, 0.7], [1.15, 5.82, 0.3], "#ffd166");
  b.box([0.12, 0.03, 0.7], [1.55, 5.82, 0.3], "#ffd166");
  b.box([0.4, 0.03, 0.12], [1.35, 5.82, 0.3], "#ffd166");
  b.box([1, 0.5, 1], [-1.35, 7.3, -0.5], "#9aa3ad");
  b.box([0.08, 1.2, 0.08], [-1.35, 7.8, -0.5], "#5b5670");
  b.glow([0.2, 0.2, 0.2], [-1.35, 9, -0.5], "#ff6a5a");
  for (const x of [-2.2, 0, 2.2]) b.tree([x, 2.55], 0.8);
  return 9.6;
}

/* ---------- Landmarks ---------- */

function burjKhalifa(b: Builder) {
  const glass: Paint = ["#8fb3c9", "#dbe9f0", "#6f94ab"];
  b.box([5.6, 0.12, 5.6], [0, 0, 0], "#e9d9b8");
  b.box([2.2, 0.06, 1], [1.5, 0.12, 2.2], WATER);
  b.box([1, 0.06, 2.2], [-2.2, 0.12, -1.2], WATER);
  // Three wings step back one after another around the core.
  const steps = [
    [2.5, 2.4, 4.4, 6.4],
    [2.3, 3.1, 5.2, 7.4],
    [2.4, 3.8, 6, 8.4],
  ];
  steps.forEach(([reach, ...heights], wing) => {
    b.at([0, (wing * Math.PI * 2) / 3 + Math.PI / 6, 0], [0, 0.1, 0], () => {
      heights.forEach((h, i) => {
        const long = reach - i * 0.65;
        b.building([0.95 - i * 0.08, h, long], [0, 0, long / 2], glass, false);
      });
    });
  });
  b.round([0.72, 0.66, 10], [0, 0, 0], "#a9c8d8", 6);
  for (let y = 1; y < 10; y += 0.9) b.round([0.75, 0.75, 0.1], [0, y, 0], "#eef6fa", 6);
  b.round([0.5, 0.42, 1.8], [0, 10, 0], "#b9d4e0", 6);
  b.round([0.3, 0.22, 1.5], [0, 11.8, 0], "#cfe3ec", 6);
  b.round([0.14, 0.04, 2], [0, 13.3, 0], "#eef6fa", 6);
  b.glow([0.16, 0.16, 0.16], [0, 15.2, 0], "#ff6a5a");
  for (const [x, z] of [[-2.3, 2.3], [2.4, -2.3], [2.5, 0]] as const) palm(b, x, z);
  return 15.8;
}

function palm(b: Builder, x: number, z: number) {
  b.box([0.14, 1.2, 0.14], [x, 0, z], "#9a6d4a");
  b.box([1.1, 0.12, 0.24], [x, 1.2, z], "#5c9c4c");
  b.box([0.24, 0.12, 1.1], [x, 1.22, z], "#74b055");
}

function eiffelTower(b: Builder) {
  const iron = "#a8714a";
  const light = "#c98f60";
  b.box([5.8, 0.08, 5.8], [0, 0, 0], GRASS);
  b.box([1.2, 0.03, 5.8], [0, 0.08, 0], "#e6cfa2");
  // The legs lean in as they rise.
  const reach = (y: number) => 0.12 + 1.9 * Math.exp(-y * 0.36);
  for (let y = 0; y < 9.6; y += 0.3) {
    const r = reach(y);
    const thick = Math.max(0.14, 0.62 - y * 0.075);
    if (r > thick * 0.6) {
      for (const x of [-r, r]) for (const z of [-r, r]) b.box([thick, 0.32, thick], [x, y, z], y % 0.6 < 0.3 ? iron : light);
    } else {
      b.box([r * 2 + 0.12, 0.32, r * 2 + 0.12], [0, y, 0], y % 0.6 < 0.3 ? iron : light);
    }
  }
  // Arches between the legs
  for (let side = 0; side < 4; side++) {
    b.at([0, (side * Math.PI) / 2, 0], [0, 0, 0], () => {
      for (let i = -4; i <= 4; i++) b.box([0.3, 0.2, 0.16], [i * 0.26, 1.65 - (i * i) / 22, 1.12], light);
    });
  }
  for (const [y, w] of [[1.9, 2.9], [4.2, 1.45], [9.3, 0.6]]) {
    b.box([w, 0.22, w], [0, y, 0], "#8a5638");
    b.glow([w + 0.06, 0.07, w + 0.06], [0, y + 0.22, 0], "#ffd98a");
  }
  b.round([0.24, 0.16, 0.5], [0, 9.6, 0], iron);
  b.box([0.08, 1.2, 0.08], [0, 10.1, 0], light);
  for (const x of [-2.5, 2.5]) for (const z of [-2.5, 0, 2.5]) b.tree([x, z], 0.8);
  return 11.8;
}

function tajMahal(b: Builder) {
  const marble = "#fbf4e6";
  const shade = "#e6d9c4";
  const arch = "#8f8398";
  b.box([5.8, 0.1, 5.8], [0, 0, 0], GRASS);
  b.box([0.7, 0.05, 1.5], [0, 0.08, 2.15], WATER);
  b.box([5, 0.5, 4.2], [0, 0.05, -0.6], shade);
  b.box([3, 2.1, 2.8], [0, 0.55, -0.6], marble);
  b.at([0, 0, 0], [0, 0.55, -0.6], () => {
    for (let side = 0; side < 4; side++) {
      const depth = side % 2 ? 1.5 : 1.4;
      b.at([0, (side * Math.PI) / 2, 0], [0, 0, 0], () => {
        b.box([1.1, 2.4, 0.16], [0, 0, depth + 0.04], shade);
        b.box([0.7, 1.5, 0.1], [0, 0.1, depth + 0.1], arch);
        b.box([0.4, 0.25, 0.1], [0, 1.6, depth + 0.1], arch);
        for (const x of [-1, 1]) {
          b.box([0.34, 0.65, 0.08], [x, 0.15, depth], arch);
          b.box([0.34, 0.65, 0.08], [x, 1.15, depth], arch);
        }
      });
    }
    b.round([0.95, 0.95, 0.6], [0, 2.1, 0], marble);
    b.dome(1.15, [0, 2.6, 0], marble, true);
    b.box([0.08, 0.7, 0.08], [0, 4.45, 0], "#ffc93c");
    for (const x of [-1.05, 1.05]) {
      for (const z of [-0.95, 0.95]) {
        b.round([0.3, 0.3, 0.35], [x, 2.1, z], shade);
        b.dome(0.4, [x, 2.45, z], marble, true);
      }
    }
  });
  for (const x of [-2.3, 2.3]) {
    for (const z of [-2.45, 1.25]) {
      b.round([0.24, 0.17, 3.6], [x, 0.5, z], marble);
      for (const y of [1.6, 2.8, 4]) b.round([0.3, 0.3, 0.1], [x, y, z], shade);
      b.dome(0.25, [x, 4.1, z], marble, true);
    }
  }
  for (const x of [-1.1, 1.1]) for (const z of [1.9, 2.6]) b.round([0.22, 0.04, 0.9], [x, 0.1, z], "#4f8f4a");
  return 6.4;
}

function greatPyramid(b: Builder) {
  b.box([5.9, 0.1, 5.9], [0, 0, 0], "#ecd193");
  const layers = 14;
  for (let i = 0; i < layers; i++) {
    const w = 4.6 * (1 - i / layers);
    b.box([w, 0.27, w], [-0.45, 0.1 + i * 0.27, -0.45], i % 2 ? "#d9b266" : "#e6c37c");
  }
  b.glow([0.32, 0.27, 0.32], [-0.45, 0.1 + layers * 0.27, -0.45], "#ffe08a");
  b.box([0.5, 0.6, 0.12], [-0.45, 0.1, 1.84], "#6d4a3a");
  // A small sphinx keeps watch.
  b.box([0.6, 0.4, 1.3], [2.3, 0.1, 1.3], "#cfa257");
  b.box([0.2, 0.2, 0.6], [2.1, 0.1, 2.2], "#cfa257");
  b.box([0.2, 0.2, 0.6], [2.5, 0.1, 2.2], "#cfa257");
  b.box([0.7, 0.6, 0.4], [2.3, 0.5, 1.8], "#4c7fb0");
  b.box([0.4, 0.45, 0.4], [2.3, 0.6, 1.9], "#e6c37c");
  palm(b, 2.5, -2.4);
  palm(b, -2.5, 2.5);
  return 4.8;
}

function towerOfPisa(b: Builder) {
  const marble = "#fbf4e6";
  const shade = "#cdbfa8";
  b.box([5.8, 0.08, 5.8], [0, 0, 0], GRASS);
  b.round([1.9, 1.9, 0.12], [0, 0.06, 0], "#e6d9c4", 12);
  b.at([0, 0, -0.1], [-0.35, 0.05, 0], () => {
    b.round([1.25, 1.25, 1.3], [0, 0, 0], marble, 12);
    for (let floor = 0; floor < 6; floor++) {
      const y = 1.3 + floor * 0.85;
      b.round([1.38, 1.38, 0.14], [0, y, 0], marble, 12);
      b.round([0.95, 0.95, 0.75], [0, y + 0.1, 0], shade, 12);
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        b.box([0.13, 0.72, 0.13], [Math.cos(a) * 1.18, y + 0.14, Math.sin(a) * 1.18], marble);
      }
    }
    b.round([1.38, 1.38, 0.16], [0, 6.4, 0], marble, 12);
    b.round([0.9, 0.9, 0.9], [0, 6.5, 0], shade, 12);
    b.round([1, 1, 0.14], [0, 7.4, 0], marble, 12);
    b.box([0.06, 0.8, 0.06], [0, 7.5, 0], "#6d4a3a");
    b.box([0.45, 0.28, 0.05], [0.24, 8, 0], "#e8503a");
  });
  for (const [x, z] of [[-2.4, -2.4], [2.4, 2.3], [-2.4, 2.4], [2.4, -2.4]] as const) b.tree([x, z], 0.9);
  return 9;
}

function statueOfLiberty(b: Builder) {
  const copper = "#6fb8a0";
  const fold = "#58a08b";
  b.box([5.9, 0.1, 5.9], [0, 0, 0], WATER);
  b.round([2.5, 2.3, 0.4], [0, 0.05, 0], GRASS);
  b.round([1.9, 1.8, 0.5], [0, 0.4, 0], "#b9a88c", 6);
  b.box([1.7, 1.6, 1.7], [0, 0.9, 0], "#d6c6a6");
  b.box([2, 0.2, 2], [0, 2.5, 0], "#efe2c6");
  // Robe
  for (let i = 0; i < 7; i++) b.box([1.25 - i * 0.07, 0.42, 1.05 - i * 0.06], [0, 2.7 + i * 0.42, 0], i % 2 ? copper : fold);
  b.at([0, 0, 0.35], [-0.1, 2.9, 0.5], () => b.box([0.2, 2.4, 0.12], [0, 0, 0], copper));
  // Head and crown
  b.box([0.5, 0.6, 0.5], [0, 5.7, 0], copper);
  b.box([0.7, 0.16, 0.66], [0, 6.2, 0], fold);
  for (let i = -3; i <= 3; i++) {
    b.at([0, 0, -i * 0.42], [0, 6.2, 0], () => b.box([0.08, 0.75, 0.08], [0, 0.1, 0], copper));
  }
  // Raised torch and tablet
  b.at([0, 0, -0.18], [0.45, 5.2, 0], () => {
    b.box([0.28, 1.9, 0.28], [0, 0, 0], copper);
    b.box([0.46, 0.14, 0.46], [0, 1.9, 0], fold);
    b.glow([0.32, 0.45, 0.32], [0, 2.04, 0], "#ffc93c");
    b.glow([0.18, 0.25, 0.18], [0, 2.49, 0], "#fff3c8");
  });
  b.box([0.26, 0.9, 0.6], [-0.7, 4.3, 0.25], fold);
  for (const [x, z] of [[-1.7, 1.2], [1.7, 1.1], [-1.5, -1.4], [1.6, -1.3]] as const) b.at([0, 0, 0], [0, 0.4, 0], () => b.tree([x, z], 0.6));
  return 8.6;
}

const DESIGNS = [
  cityPark, waterPark, cityBank, canalHomes, cornerMarket, starlightCinema, clockTower, funFair,
  stadium, skyOffices, burjKhalifa, eiffelTower, tajMahal, greatPyramid, towerOfPisa, statueOfLiberty,
];

/** Builds a plot, and says how high its billboard stands. */
export const design = (kind: number, builder: Builder): number =>
  (DESIGNS[kind] || cityPark)(builder);
