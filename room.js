// The room. Every object in it is a control; nothing moves unless something is really on.
import * as T from "./vendor/three.js";

const WOOD = 0x6b3d22, DARK = 0x2b1a12, CREAM = 0xeadbb9, WALL = 0x2f5a52, BRICK = 0xa63d26, BRASS = 0xb98a45, INK = 0x1b1613;
const SKY = { late: ["#0b1830", "#1f3450"], night: ["#13284a", "#3b4a66"], dawn: ["#6f8fae", "#f0b98a"], day: ["#86b4cf", "#dcebe8"], dusk: ["#2f4270", "#e08a4e"] };
const VIEWS = {
  room: [[5.1, 3.7, 7.6], [0, 1.22, -0.7]], radio: [[-1.55, 1.45, 0.75], [-2.0, 1.0, -1.75]], library: [[-0.35, 2.05, 0.35], [-0.76, 0.84, -1.72]],
  window: [[1.2, 1.85, 2.5], [1.72, 1.75, -2.3]], diary: [[1.75, 2.0, 0.35], [1.7, 0.75, -1.45]], stamps: [[-0.75, 2.2, 1.5], [-0.95, 2.18, -2.3]],
};
const SPOTS = { radio: [-2.02, 1.42, -1.7], library: [-0.62, 1.2, -1.5], stamps: [-0.95, 2.78, -2.15], window: [1.72, 2.86, -2.15], diary: [1.45, 0.98, -1.2] };

const paint = (w, h, draw) => {
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  draw(canvas.getContext("2d"), w, h);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
};
const grain = (base, dark, turns = 1) => {
  const texture = paint(512, 512, (c, w, h) => {
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = dark;
    for (let i = 0; i < 90; i++) {
      c.globalAlpha = 0.08 + Math.random() * 0.2;
      c.lineWidth = 1 + Math.random() * 2.5;
      c.beginPath();
      const y = Math.random() * h, bend = Math.random() * 14;
      c.moveTo(0, y);
      c.bezierCurveTo(w * 0.3, y + bend, w * 0.6, y - bend, w, y);
      c.stroke();
    }
  });
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(turns, turns);
  return texture;
};

export function createRoom(canvas, spots, { pick, calm }) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: "low-power" });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new T.Scene();
  scene.background = new T.Color(0x14211f);
  const camera = new T.PerspectiveCamera(27, 1, 0.1, 60);

  const mat = (color, rest) => new T.MeshStandardMaterial({ color, roughness: 0.8, ...rest });
  const put = (parent, geometry, material, [x, y, z], rest = {}) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    if (rest.turn) mesh.rotation.set(...rest.turn);
    if (rest.size) mesh.scale.set(...rest.size);
    if (rest.flat) mesh.castShadow = false;
    parent.add(mesh);
    return mesh;
  };
  const box = (parent, [w, h, d], material, at, rest) => put(parent, new T.RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.12), material, at, rest);
  const tube = (parent, top, bottom, h, material, at, rest) => put(parent, new T.CylinderGeometry(top, bottom, h, 40), material, at, rest);
  const group = (name, at, turn = 0) => {
    const g = new T.Group();
    g.position.set(...at);
    g.rotation.y = turn;
    g.userData.pick = name;
    scene.add(g);
    return g;
  };

  const walnut = mat(0xffffff, { map: grain("#7a4526", "#2f170b"), roughness: 0.55 });
  const teak = mat(0xffffff, { map: grain("#9a5c33", "#4a2612"), roughness: 0.6 });
  const wall = mat(WALL, { roughness: 0.95 }), cream = mat(CREAM), dark = mat(DARK, { roughness: 0.6 }), ink = mat(INK, { roughness: 0.45 }), brass = mat(BRASS, { metalness: 0.75, roughness: 0.35 }), brick = mat(BRICK);

  // Floor and walls
  const boards = paint(1024, 1024, (c, w, h) => {
    for (let i = 0; i < 10; i++) {
      c.fillStyle = ["#7d5030", "#85573a", "#74492c", "#8a5b38"][(i * 7) % 4];
      c.fillRect(0, (i * h) / 10, w, h / 10);
      c.fillStyle = "#3a2113";
      c.fillRect(0, (i * h) / 10, w, 3);
      c.fillRect((i * 397) % w, (i * h) / 10, 3, h / 10);
    }
  });
  put(scene, new T.BoxGeometry(6.9, 0.2, 5.4), mat(0xffffff, { map: boards, roughness: 0.7 }), [0.25, -0.1, 0.4], { flat: true });
  box(scene, [0.18, 3.5, 5.4], wall, [-3.2, 1.75, 0.4]);
  const hole = { x: 1.72, y: 1.85, w: 1.9, h: 1.75 };
  const back = (w, h, x, y) => put(scene, new T.BoxGeometry(w, h, 0.18), wall, [x, y, -2.4]);
  back(3.2 + hole.x - hole.w / 2, 3.5, (hole.x - hole.w / 2 - 3.2) / 2, 1.75);
  back(3.7 - hole.x - hole.w / 2, 3.5, (hole.x + hole.w / 2 + 3.7) / 2, 1.75);
  back(hole.w, hole.y - hole.h / 2, hole.x, (hole.y - hole.h / 2) / 2);
  back(hole.w, 3.5 - hole.y - hole.h / 2, hole.x, (3.5 + hole.y + hole.h / 2) / 2);
  box(scene, [3.95, 0.14, 0.05], cream, [-1.18, 0.07, -2.29]);
  box(scene, [2.9, 0.14, 0.05], cream, [2.25, 0.07, -2.29]);
  box(scene, [0.05, 0.14, 5.3], cream, [-3.09, 0.07, 0.4]);
  const rug = paint(1024, 700, (c, w, h) => {
    c.fillStyle = "#8d3a28";
    c.fillRect(0, 0, w, h);
    [["#e4cf9f", 26], ["#24453f", 46], ["#c98f3f", 110]].forEach(([color, inset], n) => {
      c.strokeStyle = color;
      c.lineWidth = [10, 22, 8][n];
      c.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    });
    for (let x = 0; x < 7; x++) for (let y = 0; y < 4; y++) {
      c.save();
      c.translate(190 + x * 107, 185 + y * 110);
      c.rotate(Math.PI / 4);
      c.fillStyle = ["#e4cf9f", "#24453f", "#c98f3f"][(x + y) % 3];
      c.fillRect(-22, -22, 44, 44);
      c.fillStyle = "#8d3a28";
      c.fillRect(-9, -9, 18, 18);
      c.restore();
    }
  });
  put(scene, new T.BoxGeometry(3.3, 0.03, 2.2), mat(0xffffff, { map: rug, roughness: 1 }), [0.1, 0.015, 0.75], { flat: true });

  [[[6.8, 0.045, 0.04], [0.2, 0.93, -2.29]], [[0.04, 0.045, 5.3], [-3.09, 0.93, 0.4]]].forEach(([size, spot]) => box(scene, size, teak, spot));

  // Armchair
  const chair = new T.Group();
  chair.position.set(-2.05, 0, 1.95);
  chair.rotation.y = 2.05;
  scene.add(chair);
  const wool = mat(0xc08a35, { roughness: 1 }), woolLow = mat(0xa87427, { roughness: 1 });
  box(chair, [0.86, 0.2, 0.8], woolLow, [0, 0.3, 0]);
  box(chair, [0.62, 0.15, 0.68], wool, [0, 0.45, 0.05]);
  box(chair, [0.82, 0.72, 0.18], wool, [0, 0.72, -0.34], { turn: [-0.16, 0, 0] });
  [-0.39, 0.39].forEach((x) => box(chair, [0.15, 0.4, 0.8], woolLow, [x, 0.46, 0]));
  [[-0.34, 0.32], [0.34, 0.32], [-0.34, -0.32], [0.34, -0.32]].forEach(([x, z]) => tube(chair, 0.025, 0.016, 0.22, dark, [x, 0.11, z]));
  box(chair, [0.34, 0.34, 0.1], brick, [0.08, 0.66, -0.16], { turn: [-0.3, 0, 0.18] });

  // Fairy lights along the wall
  const bulbs = 26, spots3 = new Float32Array(bulbs * 3), wire = [];
  for (let i = 0; i < bulbs; i++) {
    const x = -3.05 + i * 0.245, y = 3.24 - Math.abs(Math.sin((i / 6.5) * Math.PI)) * 0.2;
    spots3.set([x, y - 0.03, -2.22], i * 3);
    if (i) wire.push(...spots3.slice(i * 3 - 3, i * 3), x, y - 0.03, -2.22);
  }
  const soften = paint(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "#fff");
    g.addColorStop(0.2, "#ffe2a0");
    g.addColorStop(0.34, "#ffb04d90");
    g.addColorStop(0.62, "#ff9a3c30");
    g.addColorStop(1, "#ff9a3c00");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const halo = (positions, size, opacity) => {
    const points = new T.Points(new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(positions, 3)), new T.PointsMaterial({ map: soften, size, opacity, transparent: true, depthWrite: false, blending: 2, toneMapped: false }));
    scene.add(points);
    return points;
  };
  const fairy = halo(spots3, 0.4, 0.95);
  const spill = halo(spots3, 1.1, 0.3);
  const lampGlow = halo(Float32Array.of(2.28, 1.23, -1.5), 2.6, 0.55);
  const dust = halo(Float32Array.from({ length: 105 }, (_, i) => (i % 3 === 0 ? Math.random() * 4.6 - 2 : i % 3 === 1 ? 0.5 + Math.random() * 2.2 : Math.random() * 3 - 1.8)), 0.035, 0.35);
  scene.add(new T.LineSegments(new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(new Float32Array(wire), 3)), new T.LineBasicMaterial({ color: 0x1a120c })));

  // Sideboard
  box(scene, [3.0, 0.52, 0.72], walnut, [-1.25, 0.48, -1.85]);
  [-2.25, -1.25, -0.25].forEach((x) => {
    box(scene, [0.94, 0.42, 0.03], teak, [x, 0.48, -1.48]);
    tube(scene, 0.025, 0.025, 0.04, brass, [x + 0.34, 0.5, -1.45], { turn: [Math.PI / 2, 0, 0] });
  });
  [[-2.62, -1.6], [0.12, -1.6], [-2.62, -2.1], [0.12, -2.1]].forEach(([x, z]) => tube(scene, 0.035, 0.022, 0.24, dark, [x, 0.12, z]));

  // Radio
  const radio = group("radio", [-2.02, 0.74, -1.78], 0.12);
  box(radio, [0.86, 0.5, 0.26], teak, [0, 0.27, 0]);
  box(radio, [0.8, 0.44, 0.02], cream, [0, 0.27, 0.13]);
  const dialArt = document.createElement("canvas");
  dialArt.width = 1024;
  dialArt.height = 330;
  const dialMap = new T.CanvasTexture(dialArt);
  dialMap.colorSpace = T.SRGBColorSpace;
  const glass = new T.MeshStandardMaterial({ map: dialMap, emissiveMap: dialMap, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.2 });
  put(radio, new T.PlaneGeometry(0.72, 0.23), glass, [0, 0.35, 0.146], { flat: true });
  const needle = put(radio, new T.BoxGeometry(0.008, 0.23, 0.004), new T.MeshBasicMaterial({ color: 0xc52e17 }), [0, 0.35, 0.15], { flat: true });
  const cloth = paint(256, 64, (c, w, h) => {
    c.fillStyle = "#a98c5e";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#3a2516";
    for (let x = 3; x < w; x += 6) for (let y = 3; y < h; y += 6) c.fillRect(x, y, 3, 3);
  });
  put(radio, new T.PlaneGeometry(0.4, 0.13), mat(0xffffff, { map: cloth }), [0, 0.145, 0.146], { flat: true });
  const knobs = [-0.3, 0.3].map((x) => {
    const knob = new T.Group();
    knob.position.set(x, 0.145, 0.16);
    radio.add(knob);
    tube(knob, 0.055, 0.06, 0.05, dark, [0, 0, 0], { turn: [Math.PI / 2, 0, 0] });
    box(knob, [0.01, 0.045, 0.01], cream, [0, 0.025, 0.028]);
    return knob;
  });
  tube(radio, 0.006, 0.008, 0.8, brass, [0.33, 0.85, -0.08], { turn: [0, 0, -0.35] });

  // Turntable
  const deck = group("library", [-0.72, 0.74, -1.8]);
  box(deck, [0.86, 0.13, 0.64], walnut, [0, 0.075, 0]);
  tube(deck, 0.285, 0.285, 0.03, brass, [-0.09, 0.155, 0]);
  const platter = new T.Group();
  platter.position.set(-0.09, 0.178, 0);
  deck.add(platter);
  tube(platter, 0.27, 0.27, 0.014, mat(INK, { roughness: 0.3 }), [0, 0, 0]);
  const grooves = paint(512, 512, (c, w) => {
    c.fillStyle = "#17120f";
    c.fillRect(0, 0, w, w);
    for (let r = 100; r < 252; r += 4) {
      c.strokeStyle = r % 12 ? "#2b2420" : "#40362f";
      c.beginPath();
      c.arc(w / 2, w / 2, r, 0, 7);
      c.stroke();
    }
    c.fillStyle = "#c9882f";
    c.beginPath();
    c.arc(w / 2, w / 2, 92, 0, 7);
    c.fill();
    c.fillStyle = "#2b1a12";
    c.font = "bold 34px Oleo, serif";
    c.textAlign = "center";
    c.fillText("Nightshift", w / 2, w / 2 - 30);
    c.fillRect(w / 2 - 60, w / 2 + 34, 120, 4);
    c.beginPath();
    c.arc(w / 2, w / 2, 7, 0, 7);
    c.fill();
  });
  put(platter, new T.CircleGeometry(0.268, 64), mat(0xffffff, { map: grooves, roughness: 0.35 }), [0, 0.009, 0], { turn: [-Math.PI / 2, 0, 0], flat: true });
  // The sleeve of what is playing stands beside the deck, and its picture is on the label.
  const coverArt = document.createElement("canvas");
  coverArt.width = coverArt.height = 256;
  const coverMap = new T.CanvasTexture(coverArt);
  coverMap.colorSpace = T.SRGBColorSpace;
  const sleeve = new T.Group();
  sleeve.position.set(-0.02, 0.97, -2.12);
  sleeve.rotation.x = -0.2;
  sleeve.userData.pick = "library";
  sleeve.visible = false;
  scene.add(sleeve);
  put(sleeve, new T.BoxGeometry(0.44, 0.44, 0.012), [cream, cream, cream, cream, mat(0xffffff, { map: coverMap, roughness: 0.6 }), cream], [0, 0, 0]);
  const label = put(platter, new T.CircleGeometry(0.095, 40), mat(0xffffff, { map: coverMap, roughness: 0.6 }), [0, 0.0105, 0], { turn: [-Math.PI / 2, 0, 0], flat: true });
  label.visible = false;
  const arm = new T.Group();
  arm.position.set(0.32, 0.2, -0.2);
  deck.add(arm);
  tube(arm, 0.035, 0.04, 0.08, brass, [0, 0, 0]);
  tube(arm, 0.008, 0.008, 0.42, cream, [0, 0.03, 0.2], { turn: [Math.PI / 2, 0, 0] });
  box(arm, [0.04, 0.03, 0.07], ink, [0, 0.02, 0.41]);

  // Speakers
  const cones = [[-2.84, 0.32], [0.62, -0.18]].map(([x, turn]) => {
    const speaker = group("library", [x, 0, x > 0 ? -1.85 : -1.05], x > 0 ? turn : 1.2);
    box(speaker, [0.42, 1.05, 0.36], walnut, [0, 0.54, 0]);
    box(speaker, [0.36, 0.97, 0.02], dark, [0, 0.54, 0.18]);
    return [[0.36, 0.14], [0.76, 0.085]].map(([y, r]) => {
      const cone = new T.Group();
      cone.position.set(0, y, 0.19);
      speaker.add(cone);
      put(speaker, new T.TorusGeometry(r, 0.012, 12, 40), brass, [0, y, 0.193]);
      put(cone, new T.CylinderGeometry(r, r * 0.35, 0.05, 36, 1, true), mat(0x4c4038, { side: 2 }), [0, 0, 0], { turn: [Math.PI / 2, 0, 0], flat: true });
      put(cone, new T.SphereGeometry(r * 0.36, 20, 12), cream, [0, 0, -0.02], { flat: true });
      return cone;
    });
  }).flat();

  // Records in a crate
  const crate = group("library", [-2.25, 0, 0.45], 0.35);
  [-0.26, 0.26].forEach((z) => [0.1, 0.26].forEach((y) => box(crate, [0.72, 0.12, 0.03], teak, [0, y, z])));
  [-0.35, 0.35].forEach((x) => [0.1, 0.26].forEach((y) => box(crate, [0.03, 0.12, 0.52], teak, [x, y, 0])));
  const inks = ["#a63d26", "#24453f", "#d19a3c", "#e6d6b0", "#2d4a6b", "#6f7a3c", "#7a4526"];
  for (let i = 0; i < 15; i++) {
    const art = paint(128, 128, (c, w) => {
      c.fillStyle = inks[i % 7];
      c.fillRect(0, 0, w, w);
      c.fillStyle = inks[(i * 3 + 2) % 7];
      if (i % 3 === 0) for (let y = 0; y < w; y += 32) c.fillRect(0, y, w, 16);
      else {
        c.beginPath();
        c.arc(64, 64, 20 + (i % 4) * 9, 0, i % 3 === 1 ? 7 : Math.PI);
        c.fill();
      }
    });
    put(crate, new T.BoxGeometry(0.022, 0.46, 0.46), mat(0xffffff, { map: art }), [-0.29 + i * 0.041, 0.29, 0], { turn: [0, 0, -0.1 - (i % 4) * 0.035] });
  }

  // Stamps on a board
  const board = group("stamps", [-0.95, 2.2, -2.28]);
  box(board, [1.65, 0.98, 0.04], teak, [0, 0, 0]);
  put(board, new T.PlaneGeometry(1.55, 0.88), mat(0xb98d5c, { roughness: 1 }), [0, 0, 0.025], { flat: true });
  const slots = Array.from({ length: 16 }, (_, i) => {
    const slot = put(board, new T.PlaneGeometry(0.15, 0.18), mat(0x9c744a, { roughness: 1 }), [-0.62 + (i % 8) * 0.177, i < 8 ? 0.2 : -0.18, 0.03], { turn: [0, 0, Math.sin(i * 9) * 0.07], flat: true });
    slot.userData.ink = new T.Color(inks[i % 7]);
    return slot;
  });

  // Window, city, weather
  const view = group("window", [hole.x, hole.y, -2.4]);
  const skyArt = document.createElement("canvas");
  skyArt.width = 640;
  skyArt.height = 560;
  const skyMap = new T.CanvasTexture(skyArt);
  skyMap.colorSpace = T.SRGBColorSpace;
  const outside = new T.Mesh(new T.PlaneGeometry(6.2, 5), new T.MeshBasicMaterial({ map: skyMap, toneMapped: false }));
  outside.position.set(-0.45, -0.32, -1.6);
  view.add(outside);
  // Whatever is outside is drawn only where the window opening is.
  const opening = new T.Mesh(new T.PlaneGeometry(hole.w, hole.h), new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: 519, stencilZPass: 7681 }));
  opening.renderOrder = -2;
  view.add(opening);
  const beyond = (thing) => {
    Object.assign(thing.material, { stencilWrite: true, stencilRef: 1, stencilFunc: 514 });
    thing.renderOrder = Math.max(thing.renderOrder, -1);
  };
  beyond(outside);
  const frame = (w, h, x, y) => box(view, [w, h, 0.12], cream, [x, y, 0.08]);
  frame(hole.w + 0.16, 0.09, 0, hole.h / 2);
  frame(hole.w + 0.16, 0.09, 0, -hole.h / 2);
  frame(0.09, hole.h, -hole.w / 2, 0);
  frame(0.09, hole.h, hole.w / 2, 0);
  frame(0.05, hole.h, 0, 0);
  frame(hole.w, 0.05, 0, 0.28);
  box(view, [hole.w + 0.3, 0.06, 0.3], cream, [0, -hole.h / 2 - 0.05, 0.16]);
  const drops = 260, wet = new Float32Array(drops * 6);
  for (let i = 0; i < drops; i++) {
    const x = Math.random() * 2.6 - 1.5, y = Math.random() * 2.4 - 1.2, z = -0.2 - Math.random() * 1.2;
    wet.set([x, y, z, x - 0.012, y + 0.12, z], i * 6);
  }
  const rain = new T.LineSegments(new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(wet, 3)), new T.LineBasicMaterial({ color: 0xcfe0e4, transparent: true, opacity: 0.5 }));
  view.add(rain);
  const bugs = new T.Points(new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(Float32Array.from({ length: 54 }, (_, i) => (i % 3 === 0 ? Math.random() * 2.2 - 1.2 : i % 3 === 1 ? -Math.random() * 0.8 : -0.3 - Math.random())), 3)), new T.PointsMaterial({ color: 0xffd66b, size: 0.035, transparent: true }));
  view.add(bugs);
  // The carriages slide inside a strip as wide as the view, so none ever shows outside the window.
  const coaches = paint(2048, 128, (c) => {
    for (let coach = 0; coach < 4; coach++) {
      c.fillStyle = "#1a2230";
      c.fillRect(coach * 510 + 14, 0, 490, 112);
      c.fillStyle = "#ffcf73";
      for (let x = 40; x < 460; x += 74) c.fillRect(coach * 510 + 14 + x, 24, 46, 42);
    }
  });
  const train = new T.Mesh(new T.PlaneGeometry(3.9, 0.24), new T.MeshBasicMaterial({ map: coaches, transparent: true, toneMapped: false }));
  train.position.set(-0.45, -0.62, -1.5);
  coaches.offset.x = -1;
  view.add(train);
  [rain, bugs, train].forEach(beyond);
  [-1, 1].forEach((side) => {
    for (let i = 0; i < 5; i++) tube(view, 0.05, 0.06, hole.h + 0.35, brick, [side * (hole.w / 2 + 0.28 - i * 0.075), -0.02, 0.2 + (i % 2) * 0.03]);
  });
  tube(view, 0.02, 0.02, hole.w + 0.9, brass, [0, hole.h / 2 + 0.19, 0.2], { turn: [0, 0, Math.PI / 2] });

  // Desk under the window
  const desk = group("diary", [1.7, 0, -1.55]);
  box(desk, [1.7, 0.06, 0.78], teak, [0, 0.72, 0]);
  [[-0.77, 0.32], [0.77, 0.32], [-0.77, -0.32], [0.77, -0.32]].forEach(([x, z]) => tube(desk, 0.032, 0.02, 0.7, dark, [x, 0.35, z]));
  const page = (left) => paint(256, 340, (c, w, h) => {
    c.fillStyle = "#f1e6cb";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "#a9bcb8";
    for (let y = 50; y < h - 20; y += 24) {
      c.beginPath();
      c.moveTo(20, y);
      c.lineTo(w - 20, y);
      c.stroke();
    }
    if (!left) return;
    c.strokeStyle = "#27405e";
    c.lineWidth = 3;
    for (let y = 46; y < 240; y += 24) {
      c.beginPath();
      for (let x = 24; x < 130 + ((y * 37) % 90); x += 4) c.lineTo(x, y - 5 + Math.sin(x * 0.55 + y) * 5);
      c.stroke();
    }
  });
  const book = new T.Group();
  book.position.set(-0.18, 0.76, 0.08);
  book.rotation.y = 0.12;
  desk.add(book);
  box(book, [0.62, 0.02, 0.42], brick, [0, 0, 0]);
  [-1, 1].forEach((side) => box(book, [0.29, 0.03, 0.39], mat(0xffffff, { map: page(side < 0) }), [side * 0.147, 0.02, 0], { turn: [0, 0, side * -0.04] }));
  tube(book, 0.008, 0.008, 0.3, ink, [0.18, 0.05, 0.03], { turn: [Math.PI / 2, 0, 0.6] });
  tube(desk, 0.05, 0.036, 0.11, mat(0xb9682f, { roughness: 0.15 }), [0.34, 0.81, 0.18]);
  const steam = [0, 1, 2].map((n) => {
    const puff = put(desk, new T.SphereGeometry(0.03, 12, 8), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false }), [0.34, 0.9 + n * 0.08, 0.18], { flat: true });
    puff.receiveShadow = false;
    return puff;
  });
  const lampBase = group("lamp", [2.28, 0.75, -1.7]);
  tube(lampBase, 0.09, 0.11, 0.03, brass, [0, 0.015, 0]);
  tube(lampBase, 0.012, 0.012, 0.42, brass, [0, 0.22, 0]);
  const shade = mat(0xf2d9a0, { emissive: 0xffb04d, emissiveIntensity: 0.9, side: 2 });
  put(lampBase, new T.CylinderGeometry(0.1, 0.2, 0.22, 36, 1, true), shade, [0, 0.48, 0], { flat: true });
  const stool = new T.Group();
  stool.position.set(1.55, 0, -0.65);
  scene.add(stool);
  tube(stool, 0.21, 0.21, 0.07, brick, [0, 0.46, 0]);
  [0, 2.1, 4.2].forEach((a) => tube(stool, 0.022, 0.018, 0.44, dark, [Math.cos(a) * 0.14, 0.22, Math.sin(a) * 0.14]));

  // Fan, plant, shelf, cat
  const fan = group("fan", [2.72, 0, 0.35], -0.75);
  tube(fan, 0.2, 0.22, 0.04, cream, [0, 0.02, 0]);
  tube(fan, 0.018, 0.022, 1.1, cream, [0, 0.58, 0]);
  tube(fan, 0.07, 0.07, 0.16, cream, [0, 1.18, -0.04], { turn: [Math.PI / 2, 0, 0] });
  [0.27, 0.18, 0.09].forEach((r) => put(fan, new T.TorusGeometry(r, 0.006, 8, 48), brass, [0, 1.18, 0.11]));
  const blades = new T.Group();
  blades.position.set(0, 1.18, 0.07);
  fan.add(blades);
  [0, 2.094, 4.189].forEach((a) => put(blades, new T.SphereGeometry(0.11, 20, 10), mat(0x3f7168), [Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0], { size: [1, 0.62, 0.08], turn: [0.3, 0, a] }));

  const plant = new T.Group();
  plant.position.set(-2.7, 0, -0.15);
  scene.add(plant);
  tube(plant, 0.17, 0.13, 0.3, brick, [0, 0.15, 0]);
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4, lean = 0.25 + (i % 4) * 0.17;
    put(plant, new T.SphereGeometry(0.1, 14, 8), mat(i % 2 ? 0x54803f : 0x3d6a3a), [Math.cos(a) * lean * 0.55, 0.62 + (i % 5) * 0.12, Math.sin(a) * lean * 0.55], { size: [0.55, 2.6, 0.16], turn: [Math.sin(a) * lean, -a, -Math.cos(a) * lean] });
  }
  [1.55, 2.2].forEach((y, row) => {
    box(scene, [0.3, 0.04, 1.7], teak, [-2.95, y, 0.55]);
    let z = -0.2;
    for (let i = 0; i < 17 && z < 1.3; i++) {
      const w = 0.045 + ((i * 7 + row) % 4) * 0.014, h = 0.28 + ((i * 5 + row) % 4) * 0.045;
      if ((i + row * 3) % 9 !== 7) box(scene, [0.2, h, w], mat(new T.Color(inks[(i * 3 + row) % 7])), [-2.95, y + h / 2 + 0.02, z]);
      z += w + 0.012;
    }
  });
  const cat = group("cat", [0.75, 0.03, 0.95], 0.6);
  const fur = mat(0xc9803a, { roughness: 1 }), belly = mat(0xefe0c2, { roughness: 1 });
  const body = put(cat, new T.SphereGeometry(0.2, 32, 20), fur, [0, 0.12, 0], { size: [1.35, 0.68, 0.95] });
  const head = new T.Group();
  head.position.set(0.23, 0.13, 0.1);
  cat.add(head);
  put(head, new T.SphereGeometry(0.105, 28, 18), fur, [0, 0, 0], { size: [1, 0.86, 0.95] });
  put(head, new T.SphereGeometry(0.045, 16, 10), belly, [0.045, -0.025, 0.075]);
  [[-0.035, 0.07], [0.075, 0.02]].forEach(([x, z]) => put(head, new T.CylinderGeometry(0.001, 0.036, 0.07, 4), fur, [x, 0.095, z - 0.03]));
  put(cat, new T.TorusGeometry(0.2, 0.032, 12, 30, 3.3), fur, [0.02, 0.045, 0.05], { turn: [Math.PI / 2, 0, -0.5] });

  // Light
  const soft = new T.HemisphereLight(0x9fb8c4, 0x5a3a24, 0.7);
  const moon = new T.DirectionalLight(0xa9c4e6, 1.2);
  moon.position.set(3.6, 5.2, 5);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -5, right: 5, top: 5, bottom: -4, far: 16 });
  moon.shadow.bias = -0.0006;
  moon.shadow.normalBias = 0.03;
  moon.shadow.radius = 5;
  const lamp = new T.PointLight(0xffa850, 7, 7, 1.7);
  lamp.position.set(2.24, 1.35, -1.45);
  const glow = new T.PointLight(0xffb95e, 0, 2.6, 1.6);
  glow.position.set(-1.95, 1.15, -1.15);
  const corner = new T.PointLight(0xff9c4a, 5, 6, 1.7);
  corner.position.set(-1.6, 2.6, 0.9);
  scene.add(soft, moon, lamp, glow, corner);

  const now = { view: "room", playing: false, radio: false, needle: 3, volume: 70, rain: 0, fan: 0, crickets: 0, train: 0, lamp: true, sky: "" };
  let bands = () => null;
  const eye = new T.Vector3(...VIEWS.room[0]), aim = new T.Vector3(...VIEWS.room[1]), wantEye = eye.clone(), wantAim = aim.clone();
  const lean = new T.Vector2();
  const look = { yaw: 0, pitch: 0, zoom: 1, x: 0, y: 0, z: 1 }; // wanted turn, then the turn shown
  let spin = 0, last = 0, awake = 0, purr = 0, slow = 0, sharp = Math.min(devicePixelRatio, 1.75);

  function sky(name) {
    now.sky = name;
    const c = skyArt.getContext("2d"), [top, low] = SKY[name], bright = name === "day" || name === "dawn";
    const fade = c.createLinearGradient(0, 0, 0, 420);
    fade.addColorStop(0, top);
    fade.addColorStop(1, low);
    c.fillStyle = fade;
    c.fillRect(0, 0, 640, 560);
    let seed = 7;
    const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    if (!bright) {
      c.fillStyle = "#f6ecd2";
      for (let i = 0; i < 60; i++) c.fillRect(roll() * 640, roll() * 260, 1.6, 1.6);
    }
    c.fillStyle = bright ? "#fff3cf" : "#f3e6c4";
    c.beginPath();
    c.arc(505, 92, 24, 0, 7);
    c.fill();
    [[0.55, 250, 130], [0.8, 310, 160], [1, 380, 180]].forEach(([deep, y, tall], row) => {
      for (let x = -20; x < 640; ) {
        const w = 34 + roll() * 46, h = tall * (0.35 + roll() * 0.65), shade = bright ? [142, 164, 170] : [34, 48, 72];
        c.fillStyle = `rgb(${shade.map((v) => v * (1.25 - deep * 0.6)).join(",")})`;
        c.fillRect(x, y + tall - h, w, 600);
        if (row === 2 && roll() > 0.6) c.fillRect(x + w / 2 - 8, y + tall - h - 16, 16, 16);
        c.fillStyle = bright ? "#eef3ee" : "#ffcf7a";
        for (let i = x + 6; i < x + w - 7; i += 11) for (let j = y + tall - h + 9; j < 560; j += 15) if (roll() < (bright ? 0.35 : name === "late" ? 0.1 : 0.32)) c.fillRect(i, j, 5, 7);
        x += w + roll() * 5;
      }
    });
    skyMap.needsUpdate = true;
    moon.color.set(bright ? 0xfff0d8 : name === "dusk" ? 0xffb98a : 0xa9c4e6);
    moon.intensity = bright ? 2.4 : name === "dusk" ? 1.7 : 1.2;
    soft.intensity = bright ? 1.7 : name === "dusk" ? 1.1 : 0.8;
    wake(true);
  }
  function dial(names, lit) {
    const c = dialArt.getContext("2d");
    c.fillStyle = lit ? "#f6c56c" : "#1c3b34";
    c.fillRect(0, 0, 1024, 330);
    c.fillStyle = lit ? "#2a1710" : "#f0dba6";
    for (let i = 0; i <= 50; i++) c.fillRect(12 + i * 20, 14, 3, i % 5 ? 16 : 34);
    c.font = "600 27px Jost, sans-serif";
    names.slice(0, 16).forEach((name, i) => c.fillText(name.slice(0, 15), 14 + ((i + 0.5) / names.length) * 850, 96 + (i % 4) * 66));
    dialMap.needsUpdate = true;
    glass.emissiveIntensity = lit ? 0.38 : 0.12;
    glow.intensity = lit ? 0.7 : 0;
    wake();
  }

  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(sharp);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    go(now.view);
    if (!eye.userSet) {
      eye.copy(wantEye);
      aim.copy(wantAim);
      eye.userSet = true;
    }
    wake(true);
  }
  function go(name) {
    now.view = VIEWS[name] ? name : "room";
    const [from, to] = VIEWS[now.view];
    wantAim.set(...to);
    // Step back on narrow screens until the whole subject fits.
    const back = Math.max(1, (now.view === "room" ? 1.36 : 1.05) / camera.aspect);
    Object.assign(look, { yaw: 0, pitch: 0, zoom: 1 });
    wantEye.set(...from).sub(wantAim).multiplyScalar(back ** 0.92).add(wantAim);
    wake();
  }
  function wake(shadows) {
    if (shadows) renderer.shadowMap.needsUpdate = true;
    awake = performance.now() + 1600;
    if (!last) {
      last = performance.now();
      requestAnimationFrame(tick);
    }
  }
  const busy = () => !calm && (now.playing || now.rain || now.fan || now.crickets || now.train || purr > 0);

  const at = new T.Vector3(), side = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
  function tick(time) {
    const step = Math.min(0.05, (time - last) / 1000 || 0.016);
    // A weak graphics chip gets fewer pixels, not fewer frames.
    slow = step > 0.024 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 40 && sharp > 0.8) {
      sharp = Math.max(0.8, sharp * 0.8);
      slow = 0;
      renderer.setPixelRatio(sharp);
      renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    }
    last = time;
    const ease = calm ? 1 : 1 - Math.exp(-step * 4.2);
    eye.lerp(wantEye, ease);
    aim.lerp(wantAim, ease);
    look.x += (look.yaw - look.x) * ease * 1.6;
    look.y += (look.pitch - look.y) * ease * 1.6;
    look.z += (look.zoom - look.z) * ease * 1.6;
    at.copy(eye).sub(aim).multiplyScalar(look.z).applyAxisAngle(UP, look.x);
    at.applyAxisAngle(side.set(at.z, 0, -at.x).normalize(), -look.y);
    camera.position.copy(aim).add(at);
    if (!calm) {
      const far = eye.distanceTo(aim) * 0.05;
      camera.position.x += lean.x * far;
      camera.position.y -= lean.y * far * 0.6;
    }
    camera.lookAt(aim);

    spin += ((now.playing && !now.radio ? 3.49 : 0) - spin) * ease; // 33 turns a minute
    platter.rotation.y -= spin * step;
    arm.rotation.y += ((now.playing && !now.radio ? -0.62 : 0.05) - arm.rotation.y) * ease;
    needle.position.x += (-0.345 + (now.needle / 100) * 0.69 - needle.position.x) * ease;
    knobs[0].rotation.z = -((now.volume - 50) / 50) * 2.3;
    knobs[1].rotation.z = -(now.needle / 100) * 12;
    if (!calm) {
      const heard = bands();
      cones.forEach((cone, i) => (cone.position.z = 0.19 + (heard ? heard[i % 2] * 0.035 : 0)));
      fairy.material.opacity = 0.75 + Math.sin(time / 1300) * 0.1 + (heard ? heard[0] * 0.5 : 0);
      spill.material.opacity = 0.3 + (heard ? heard[0] * 0.3 : 0);
      fairy.material.size = 0.4 + (heard ? heard[0] * 0.16 : 0);
      dust.position.set(Math.sin(time / 7000) * 0.25, Math.sin(time / 5200) * 0.12, Math.cos(time / 8000) * 0.2);
      blades.rotation.z -= now.fan * step * 22;
      rain.visible = now.rain > 0;
      if (rain.visible) {
        rain.material.opacity = 0.2 + now.rain * 0.5;
        for (let i = 0; i < drops; i++) {
          const fall = (3 + (i % 5) * 0.35) * step, low = wet[i * 6 + 1] - fall < -1.2 ? 2.4 : 0;
          wet[i * 6 + 1] += low - fall;
          wet[i * 6 + 4] += low - fall;
        }
        rain.geometry.attributes.position.needsUpdate = true;
      }
      bugs.visible = now.crickets > 0;
      bugs.material.opacity = 0.35 + Math.sin(time / 420) * 0.35;
      bugs.position.x = Math.sin(time / 1900) * 0.09;
      if (now.train || coaches.offset.x > -1) coaches.offset.x = coaches.offset.x > 1.2 ? -1 : coaches.offset.x + step * 0.42;
      train.visible = coaches.offset.x > -1;
      steam.forEach((puff, n) => {
        const life = (time / 2600 + n / 3) % 1;
        puff.position.set(0.34 + Math.sin(life * 5 + n) * 0.02, 0.88 + life * 0.26, 0.18);
        puff.scale.setScalar(0.5 + life);
        puff.material.opacity = 0.16 * (1 - life);
      });
      purr = Math.max(0, purr - step);
      body.scale.y = 0.68 + Math.sin(time / 900) * 0.018 + (purr ? Math.sin(time / 18) * 0.006 : 0);
      head.rotation.y += ((purr ? -0.5 : 0) - head.rotation.y) * ease;
    } else rain.visible = bugs.visible = false;

    renderer.render(scene, camera);
    if (now.view === "room") {
      const w = canvas.clientWidth, h = canvas.clientHeight, placed = [];
      for (const [name, spot] of Object.entries(SPOTS)) {
        at.set(...spot).project(camera);
        const x = ((at.x + 1) / 2) * w, wide = spots[name].offsetWidth, tall = spots[name].offsetHeight;
        let y = ((1 - at.y) / 2) * h;
        // A label that would cover another moves above or below it.
        for (const o of placed) if (Math.abs(o.x - x) < (o.wide + wide) / 2 + 4 && Math.abs(o.y - y) < tall + 4) y = o.y + (y < o.y ? -1 : 1) * (tall + 4);
        placed.push({ x, y, wide });
        spots[name].style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      }
    }
    if (!document.hidden && (time < awake || busy())) requestAnimationFrame(tick);
    else last = 0;
  }

  const ray = new T.Raycaster(), spot = new T.Vector2();
  const under = (event) => {
    const area = canvas.getBoundingClientRect();
    spot.set(((event.clientX - area.left) / area.width) * 2 - 1, 1 - ((event.clientY - area.top) / area.height) * 2);
    ray.setFromCamera(spot, camera);
    for (let thing = ray.intersectObjects(scene.children, true)[0]?.object; thing; thing = thing.parent) if (thing.userData.pick) return thing.userData.pick;
  };
  let drag = null, moved = 0;
  const fingers = new Map();
  canvas.addEventListener("pointerdown", (event) => {
    fingers.set(event.pointerId, [event.clientX, event.clientY]);
    drag = [event.clientX, event.clientY];
    moved = 0;
    canvas.setPointerCapture(event.pointerId);
  });
  const turnBy = (x, y) => {
    const loose = now.view === "room" ? 1 : 0.45;
    look.yaw = Math.min(0.55 * loose, Math.max(-0.55 * loose, look.yaw - x * 0.0045));
    look.pitch = Math.min(0.42 * loose, Math.max(-0.2 * loose, look.pitch + y * 0.0035));
  };
  const near = (by) => (look.zoom = Math.min(1.12, Math.max(0.5, look.zoom * by)));
  const gap = () => {
    const [a, b] = [...fingers.values()];
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  };
  canvas.addEventListener("pointermove", (event) => {
    if (!fingers.has(event.pointerId)) return;
    const before = fingers.size === 2 ? gap() : 0;
    fingers.set(event.pointerId, [event.clientX, event.clientY]);
    if (before) near(before / gap());
    else turnBy(event.clientX - drag[0], event.clientY - drag[1]);
    moved += Math.abs(event.clientX - drag[0]) + Math.abs(event.clientY - drag[1]) + (before ? 9 : 0);
    drag = [event.clientX, event.clientY];
  });
  for (const end of ["pointerup", "pointercancel"]) canvas.addEventListener(end, (event) => {
    fingers.delete(event.pointerId);
    drag = [...fingers.values()][0] ?? null;
  });
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    near(Math.exp(event.deltaY * 0.0012));
    wake();
  }, { passive: false });
  canvas.addEventListener("click", (event) => {
    if (moved > 8) return;
    const name = under(event);
    if (name === "cat") purr = 3;
    if (name) pick(name);
    wake();
  });
  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerType === "mouse") canvas.style.cursor = drag ? "grabbing" : under(event) ? "pointer" : "";
    const area = canvas.getBoundingClientRect();
    lean.set((event.clientX - area.left) / area.width - 0.5, (event.clientY - area.top) / area.height - 0.5);
    wake();
  });
  document.addEventListener("visibilitychange", () => document.hidden || wake());
  new ResizeObserver(size).observe(canvas);
  size();

  return {
    go, sky, dial,
    listen: (read) => (bands = read),
    set(next) {
      Object.assign(now, next);
      if ("lamp" in next) {
        lamp.intensity = next.lamp ? 7 : 0;
        corner.intensity = next.lamp ? 5 : 1.2;
        lampGlow.visible = next.lamp;
        shade.emissiveIntensity = next.lamp ? 0.9 : 0.02;
      }
      wake();
    },
    paint(name) {
      wall.color.set({ green: 0x2f5a52, indigo: 0x4f6a9c, ochre: 0xb98238, plum: 0x7a3a2c }[name]);
      wake();
    },
    sleeve(url, title) {
      const c = coverArt.getContext("2d");
      const done = () => {
        coverMap.needsUpdate = true;
        sleeve.visible = label.visible = true;
        wake(true);
      };
      c.fillStyle = inks[title.length % 6];
      c.fillRect(0, 0, 256, 256);
      c.fillStyle = title.length % 6 === 3 ? "#2a1710" : "#f4ead2";
      c.font = "700 40px Oleo, serif";
      title.split(" ").slice(0, 5).forEach((word, i) => c.fillText(word.slice(0, 11), 20, 56 + i * 44));
      done();
      if (!url) return;
      const picture = new Image();
      picture.crossOrigin = "anonymous";
      picture.onload = () => {
        const cut = Math.min(picture.width, picture.height);
        c.drawImage(picture, (picture.width - cut) / 2, (picture.height - cut) / 2, cut, cut, 0, 0, 256, 256);
        done();
      };
      picture.src = url;
    },
    stamps(count) {
      slots.forEach((slot, i) => slot.material.color.copy(i < count ? slot.userData.ink : new T.Color(0x9c744a)));
      wake();
    },
  };
}
