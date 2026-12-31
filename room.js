// The club. Every object in it is a control, and the lights follow the music where the browser lets us hear it.
import * as T from "./vendor/three.js";

const VIEWS = {
  room: [[0, 2.5, 9.4], [0, 2.75, -3]], library: [[-0.8, 2.75, -2.75], [-0.75, 1.5, -1.1]], radio: [[-0.9, 1.5, 2.1], [0, 1.15, -1]],
  window: [[-1.6, 1.5, 5.6], [0.6, 4.1, -3]], diary: [[2.5, 2.35, 0.75], [2.75, 1.05, -0.95]], stamps: [[0.1, 2.75, -1.95], [0.1, 1.55, -1.3]],
};
const SPOTS = { library: [-1.05, 1.95, -1.2], radio: [0, 0.95, -0.7], stamps: [1.1, 1.85, -1.2], window: [0, 5.62, 0.9], diary: [2.9, 1.3, -0.9] };
// Two lights and a white for each look. The names are the ones older visits saved.
const LOOKS = { green: [0x18ff6a, 0x12b8ff, 0xffa51f], indigo: [0x16c8ff, 0x2f6bff, 0xd8f1ff], ochre: [0xffa51f, 0xff4a14, 0xfff0d0], plum: [0xff2414, 0xffa51f, 0xffe6d8] };
const HAZE = { late: 0.75, night: 1, dawn: 0.85, day: 0.7, dusk: 1.1 };

const paint = (w, h, draw) => {
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  draw(canvas.getContext("2d"), w, h);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
};

// A person seen from behind: a black shape with a thin edge where the stage light catches it.
const person = (pose) => paint(256, 512, (c) => {
  const body = new Path2D("M112 180 C112 214 84 218 70 226 C54 236 54 262 58 300 L76 392 L74 512 L122 512 L128 418 L134 512 L182 512 L180 392 L198 300 C202 262 202 236 186 226 C172 218 144 214 144 180 Z");
  const head = new Path2D(pose % 2 ? "M128 112 C168 112 164 158 168 196 C170 222 160 240 128 240 C96 240 86 222 88 196 C92 158 88 112 128 112 Z" : "M128 116 C150 116 158 134 156 156 C154 180 142 194 128 194 C114 194 102 180 100 156 C98 134 106 116 128 116 Z");
  const arms = { 0: ["M184 246 L214 168 L194 74"], 1: ["M72 246 L38 166 L62 70", "M184 246 L220 170 L200 80"], 3: ["M184 246 L216 178 L176 104"] }[pose] ?? [];
  const phone = pose === 3 && new Path2D("M160 58 H192 V108 H160 Z");
  const edge = c.createLinearGradient(0, 40, 0, 300);
  edge.addColorStop(0, "#fff");
  edge.addColorStop(1, "#000");
  c.lineCap = c.lineJoin = "round";
  // All the edges first, then all the black, so nothing is outlined inside the shape.
  for (const [ink, grow] of [[edge, 4], ["#000", 0]]) {
    c.fillStyle = c.strokeStyle = ink;
    for (const line of arms) {
      c.lineWidth = 27 + grow;
      c.stroke(new Path2D(line));
      // A hand: four fingers and a thumb, spread from the wrist.
      const [x, y] = line.split(" ").slice(-2).map((n) => +n.replace("L", ""));
      c.lineWidth = 8 + grow;
      for (const turn of pose === 3 ? [] : [-1.1, -0.42, -0.14, 0.14, 0.42]) c.stroke(new Path2D(`M${x + turn * 16} ${y} L${x + turn * 34} ${y - 36 + Math.abs(turn) * 16}`));
    }
    for (const shape of [body, head]) {
      c.fill(shape);
      c.lineWidth = grow || 0.01;
      c.stroke(shape);
    }
  }
  if (phone) {
    c.fillStyle = "#e8f6ff";
    c.fill(phone);
  }
});

const NOISE = `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float jag(float x, float s) { float i = floor(x), f = x - i; return mix(hash(vec2(i, s)), hash(vec2(i + 1., s)), f); }`;
const PLAIN = "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }";

export function createRoom(canvas, spots, { pick, calm }) {
  const renderer = new T.WebGLRenderer({ canvas, powerPreference: "low-power" });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  scene.background = new T.Color(0x030406);
  const camera = new T.PerspectiveCamera(46, 1, 0.1, 60);
  const now = { view: "room", playing: false, radio: false, needle: 3, volume: 70, lamp: true, rain: 0, train: 0, tempo: 112 };
  let bands = () => null, last = 0, awake = 0, slow = 0, sharp = Math.min(devicePixelRatio, 1.75), ballSpin = 0, haze = 1, bright = true;

  const light = LOOKS.green.map((hex) => new T.Color(hex));
  const u = { time: { value: 0 }, run: { value: 0 }, kick: { value: 0 }, high: { value: 0 }, level: { value: 0 }, a: { value: light[0] }, b: { value: light[1] }, c: { value: light[2] } };
  const glow = (fragmentShader, own = {}, rest = {}) => new T.ShaderMaterial({ uniforms: { ...u, ...own }, vertexShader: PLAIN, fragmentShader, ...rest });
  const add = { transparent: true, blending: T.AdditiveBlending, depthWrite: false };

  const black = new T.MeshStandardMaterial({ color: 0x14171b, roughness: 0.55, metalness: 0.35 });
  const steel = new T.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.32, metalness: 0.8 });
  const rubber = new T.MeshStandardMaterial({ color: 0x090a0c, roughness: 0.42, metalness: 0.2 });
  const lit = [0, 1, 2].map((n) => new T.MeshBasicMaterial({ color: light[n] }));
  const put = (parent, geometry, material, [x, y, z], turn = [0, 0, 0]) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(...turn);
    parent.add(mesh);
    return mesh;
  };
  const box = (parent, [w, h, d], material, at, turn) => put(parent, new T.BoxGeometry(w, h, d), material, at, turn);
  const touch = [];
  const group = (name, [x, y, z]) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    if (name) {
      g.userData.pick = name;
      touch.push(g);
    }
    scene.add(g);
    return g;
  };

  scene.add(new T.HemisphereLight(0xa8c4d8, 0x0a0c10, 0.55));
  const wash = [[-4.5, 3.5, 1.5], [4.5, 3.5, 1.5], [0, 3.2, -3.4]].map((at, n) => {
    const lamp = new T.PointLight(light[n % 2], 20, 14);
    lamp.position.set(...at);
    scene.add(lamp);
    return lamp;
  });
  const booth = new T.SpotLight(0xffe2b8, 40, 9, 0.6, 0.8);
  booth.position.set(0, 5.4, 0.8);
  booth.target.position.set(0, 1.4, -1.3);
  scene.add(booth, booth.target);

  // The floor: lines rushing under the crowd, and the wall's light lying on it.
  put(scene, new T.PlaneGeometry(40, 34), glow(`
    varying vec2 vUv; uniform float run, kick; uniform vec3 a, b;
    void main() {
      vec2 p = (vUv - .5) * vec2(40., 34.);
      vec2 g = vec2(p.x, p.y + run * 1.4), w = fwidth(g) * 1.1;
      vec2 line = 1. - smoothstep(vec2(0.), w, abs(fract(g - .5) - .5));
      float far = exp(-abs(p.y - 5.) * .13) * exp(-abs(p.x) * .12);
      float mirror = exp(-p.x * p.x * .028) * smoothstep(-13., 7., p.y);
      gl_FragColor = vec4(a * max(line.x, line.y) * far * (.16 + kick * .4) + b * mirror * mirror * (.05 + kick * .05), 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
    }`), [0, 0, 0], [-Math.PI / 2, 0, 0]);

  // The wall: a range of jagged lines that runs towards you, with the sleeve of what is playing hanging over it.
  const coverMap = paint(256, 256, (c) => c.fillRect(0, 0, 256, 256)), coverArt = coverMap.image;
  const wallLook = { cover: { value: coverMap }, has: { value: 0 } };
  put(scene, new T.PlaneGeometry(15, 6.4), glow(`${NOISE}
    varying vec2 vUv; uniform float time, run, kick, high, level, has; uniform vec3 a, b, c; uniform sampler2D cover;
    void main() {
      vec2 p = vec2((vUv.x - .5) * 15., vUv.y * 6.4);
      vec3 ink = vec3(0.);
      float roll = fract(run * .55), first = floor(run * .55), done = 0.;
      for (int i = 0; i < 17; i++) {
        float n = float(i) + 1. - roll, id = float(i) + first, deep = n / 17.;
        float x = p.x * (1. + deep * 1.3);
        float hill = pow(jag(x * .9, id), 2.) * 1.5 + pow(jag(x * 2.7 + 3., id + .5), 3.) * 1.1 + jag(x * 9., id + .7) * .16;
        float open = .16 + .84 * smoothstep(.5, 4.2, abs(p.x));
        float y = .25 + pow(deep, .75) * 2.5 + hill * open * (.35 + level * .5 + kick * .6) * (1.1 - deep * .5);
        float d = p.y - y;
        float line = 1. - smoothstep(0., fwidth(p.y) * 1.3 + .016, abs(d) / (1. + abs(dFdx(y) / max(fwidth(p.x), .0001)) * .5));
        ink += (1. - done) * line * mix(a, b, deep) * (1.25 - deep * .8) * (.55 + kick * .5);
        done = max(done, step(d, 0.));
      }
      ink += (1. - done) * b * .07 * smoothstep(6.4, 1.5, p.y) * (1. + kick);
      vec2 q = vec2(p.x, p.y - 4.05) / 1.75;
      float slice = floor(q.y * 14.), torn = step(.86, hash(vec2(slice, floor(time * 7.)))) * kick * level;
      vec2 s = vec2(q.x + (hash(vec2(slice, 3.)) - .5) * torn * .5, q.y);
      if (has > 0. && abs(s.x) < 1. && abs(q.y) < 1.) {
        vec3 art = texture2D(cover, s * .5 + .5).rgb;
        ink = art * (.42 + kick * .22) * (.86 + .14 * sin(p.y * 90.));
      }
      float edge = max(abs(q.x), abs(q.y));
      ink += has * c * smoothstep(.03, 0., abs(edge - 1.04)) * (.5 + kick);
      vec2 led = abs(fract(p * 22.) - .5);
      ink *= .72 + .28 * smoothstep(.5, .3, max(led.x, led.y));
      gl_FragColor = vec4(ink, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
    }`, wallLook), [0, 3.45, -6]);
  for (const x of [-7.6, 7.6]) box(scene, [0.16, 6.8, 0.2], steel, [x, 3.4, -5.9]);
  box(scene, [18, 0.5, 5.2], black, [0, 0.25, -3.4]);
  box(scene, [18, 0.03, 0.03], lit[0], [0, 0.49, -0.79]);

  // Tubes down both sides, lit one after another.
  const tubes = new T.InstancedMesh(new T.BoxGeometry(0.07, 4.6, 0.07), new T.MeshBasicMaterial(), 20);
  const spare = new T.Object3D(), tint = new T.Color();
  for (let i = 0; i < 20; i++) {
    spare.position.set(i % 2 ? 8 : -8, 2.6, -4.5 + (i >> 1) * 1.7);
    spare.updateMatrix();
    tubes.setMatrixAt(i, spare.matrix);
    tubes.setColorAt(i, tint);
  }
  scene.add(tubes);

  // The booth: decks and mixer on top, the radio dial across its front.
  const front = group("radio", [0, 0.5, -1.25]);
  box(front, [3.5, 1, 0.95], black, [0, 0.5, 0]);
  const dialMap = paint(1536, 384, () => {}), dialArt = dialMap.image;
  const dialFace = put(front, new T.PlaneGeometry(3.3, 0.82), new T.MeshBasicMaterial({ map: dialMap }), [0, 0.52, 0.481]);
  const needle = box(front, [0.022, 0.82, 0.01], new T.MeshBasicMaterial({ color: 0xff3020 }), [0, 0.52, 0.49]);
  const decks = group("library", [0, 1.5, -1.25]);
  const label = new T.MeshBasicMaterial({ map: coverMap, color: 0x8c8c8c });
  const groove = paint(256, 256, (c) => {
    c.fillStyle = "#08090b";
    c.fillRect(0, 0, 256, 256);
    for (let r = 40; r < 126; r += 3) {
      c.strokeStyle = r % 4 ? "#191c20" : "#2b3036";
      c.beginPath();
      c.arc(128, 128, r, 0, 7);
      c.stroke();
    }
    c.fillStyle = "#ffffff12";
    for (const turn of [0.4, 3.54]) {
      c.beginPath();
      c.moveTo(128, 128);
      c.arc(128, 128, 126, turn, turn + 0.4);
      c.fill();
    }
  });
  const platters = [-1.05, 1.05].map((x, n) => {
    box(decks, [1.1, 0.14, 0.86], black, [x, 0.07, 0]);
    put(decks, new T.TorusGeometry(0.385, 0.011, 6, 64), lit[n], [x - 0.08, 0.15, 0], [Math.PI / 2, 0, 0]);
    const platter = put(decks, new T.CylinderGeometry(0.37, 0.37, 0.03, 48), [rubber, new T.MeshStandardMaterial({ map: groove, roughness: 0.35, metalness: 0.2 }), rubber], [x - 0.08, 0.16, 0]);
    put(platter, new T.CircleGeometry(0.14, 40), label, [0, 0.017, 0], [-Math.PI / 2, 0, Math.PI]);
    const arm = new T.Group();
    arm.position.set(x + 0.42, 0.2, 0.28);
    box(arm, [0.02, 0.02, 0.52], steel, [0, 0, -0.26]);
    box(arm, [0.05, 0.03, 0.09], steel, [0, -0.01, -0.52]);
    put(arm, new T.CylinderGeometry(0.05, 0.05, 0.08, 20), steel, [0, -0.03, 0]);
    decks.add(arm);
    return { platter, arm };
  });
  box(decks, [0.84, 0.16, 0.86], black, [0, 0.08, 0]);
  const knobs = Array.from({ length: 9 }, (_, i) => {
    const knob = put(decks, new T.CylinderGeometry(0.03, 0.036, 0.05, 16), steel, [-0.3 + (i % 3) * 0.12, 0.185, 0.3 - Math.floor(i / 3) * 0.13]);
    box(knob, [0.008, 0.004, 0.03], lit[2], [0, 0.026, -0.016]);
    return knob;
  });
  const slides = [0, 1, 2].map((i) => {
    box(decks, [0.012, 0.004, 0.24], rubber, [-0.3 + i * 0.12, 0.162, -0.25]);
    return box(decks, [0.06, 0.03, 0.03], steel, [-0.3 + i * 0.12, 0.175, -0.25]);
  });
  // Sixteen pads, one for each stamp.
  const padBox = group("stamps", [0.2, 1.66, -1.25]);
  const pads = Array.from({ length: 16 }, (_, i) => box(padBox, [0.085, 0.03, 0.085], new T.MeshBasicMaterial({ color: 0x15181c }), [0.17 - (i % 4) * 0.105, 0.015, -0.3 + (i >> 2) * 0.105]));
  let padsLit = 0;

  // Stacks. The cones move with the low notes.
  const cones = [], rings = [];
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const cab = group(null, [side * 4.55, 1.15 + i * 1.32, -1.9]);
    cab.rotation.y = -side * 0.22;
    box(cab, [1.75, 1.28, 1.1], black, [0, 0, 0]);
    for (const x of i === 2 ? [-0.43, 0.43] : [0]) {
      const r = i === 2 ? 0.34 : 0.53;
      put(cab, new T.TorusGeometry(r, 0.045, 10, 48), rubber, [x, 0, 0.56]);
      rings.push(put(cab, new T.TorusGeometry(r + 0.055, 0.009, 6, 56), lit[i % 2], [x, 0, 0.565]));
      cones.push([put(cab, new T.CylinderGeometry(r, r * 0.36, 0.16, 40, 1, true), new T.MeshStandardMaterial({ color: 0x24292f, roughness: 0.5, metalness: 0.3, side: 2 }), [x, 0, 0.48], [Math.PI / 2, 0, 0]), put(cab, new T.SphereGeometry(r * 0.4, 24, 12, 0, 7, 0, 1.2), steel, [x, 0, 0.32], [Math.PI / 2, 0, 0])]);
    }
  }

  // A flight case with tonight's set list on it.
  const kase = group("diary", [2.9, 0.5, -0.95]);
  box(kase, [0.95, 0.5, 0.6], black, [0, 0.25, 0]);
  for (const x of [-0.47, 0.47]) for (const z of [-0.3, 0.3]) box(kase, [0.035, 0.53, 0.035], steel, [x, 0.255, z]);
  const list = paint(256, 340, (c, w, h) => {
    c.fillStyle = "#d9dde0";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#101216";
    c.font = "900 44px Shoulders, sans-serif";
    c.fillText("TONIGHT", 22, 58);
    for (let i = 0; i < 8; i++) c.fillRect(22, 92 + i * 28, 90 + ((i * 53) % 110), 6);
  });
  put(kase, new T.PlaneGeometry(0.36, 0.48), new T.MeshStandardMaterial({ map: list, color: 0x80868c, roughness: 0.9 }), [-0.12, 0.508, 0], [-Math.PI / 2, 0, 0.14]);
  box(kase, [0.02, 0.016, 0.3], lit[2], [0.18, 0.512, 0.02], [0, 0.5, 0]);

  // The truss, its moving heads and their beams.
  const rig = group("lamp", [0, 0, 0]);
  for (const [y, z] of [[5.75, -1], [5.75, 2.4]]) {
    for (const [dy, dz] of [[0, 0], [0.3, 0], [0.15, 0.26]]) box(rig, [15, 0.045, 0.045], steel, [0, y + dy, z + dz]);
    for (let i = 0; i < 30; i++) box(rig, [0.02, 0.36, 0.02], steel, [-7.25 + i * 0.5, y + 0.15, z], [0, 0, i % 2 ? 0.85 : -0.85]);
  }
  const shaft = new T.CylinderGeometry(0.05, 0.62, 8, 28, 1, true).translate(0, -4, 0);
  const beams = Array.from({ length: 12 }, (_, i) => {
    const head = new T.Group(), color = { value: light[i % 2] };
    head.position.set(-5.5 + (i % 6) * 2.2, 5.6, i < 6 ? -1 : 2.4);
    put(head, new T.CylinderGeometry(0.12, 0.15, 0.3, 16), black, [0, 0.05, 0]);
    put(head, new T.CircleGeometry(0.11, 20), lit[i % 2], [0, -0.105, 0], [Math.PI / 2, 0, 0]);
    const beam = put(head, shaft, new T.ShaderMaterial({
      uniforms: { color, power: { value: 0 } }, ...add,
      vertexShader: "varying vec3 n, v; varying float l; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -p.xyz; l = uv.y; gl_Position = projectionMatrix * p; }",
      fragmentShader: "varying vec3 n, v; varying float l; uniform vec3 color; uniform float power; void main() { float side = abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(color * pow(side, 2.4) * pow(max(l, 0.), 2.2) * power, 1.); }",
    }), [0, -0.12, 0]);
    beam.raycast = () => {};
    head.userData.pick = "lamp";
    touch.push(head);
    scene.add(head);
    return { head, beam };
  });

  // Lasers: four fans of thin lines.
  const FANS = [[-6.6, 6.2, -5.6], [6.6, 6.2, -5.6], [-3.1, 0.62, -5.4], [3.1, 0.62, -5.4]], EACH = 9;
  const lasers = new T.InstancedMesh(new T.BoxGeometry(0.014, 0.014, 26).translate(0, 0, 13), new T.MeshBasicMaterial({ ...add }), FANS.length * EACH);
  lasers.frustumCulled = false;
  for (let i = 0; i < lasers.count; i++) lasers.setColorAt(i, tint);
  scene.add(lasers);

  // The mirror ball.
  const ball = group("cat", [0, 5.05, 0.9]);
  box(ball, [0.012, 0.7, 0.012], steel, [0, 0.72, 0]);
  const facets = put(ball, new T.SphereGeometry(0.42, 26, 18).toNonIndexed(), glow(`${NOISE}
    varying vec2 vUv; uniform float time, kick; uniform vec3 a, b, c;
    void main() {
      vec2 cell = floor(vUv * vec2(26., 18.)), at = fract(vUv * vec2(26., 18.));
      float r = hash(cell), on = pow(.5 + .5 * sin(time * (.6 + r) + r * 40.), 9.);
      vec3 col = mix(mix(a, b, step(.5, r)), vec3(1.), step(.72, r)) * (.07 + on * (1.1 + kick));
      gl_FragColor = vec4(col * step(.07, at.x) * step(.07, at.y), 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
    }`), [0, 0, 0]);
  const flecks = new Float32Array(260 * 3);
  for (let i = 0; i < 260; i++) {
    const turn = i * 2.39996, up = 1 - (i / 259) * 1.7, r = 5.4;
    flecks.set([Math.cos(turn) * Math.sqrt(Math.max(0, 1 - up * up)) * r, up * r, Math.sin(turn) * Math.sqrt(Math.max(0, 1 - up * up)) * r], i * 3);
  }
  const disc = paint(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "#fff");
    g.addColorStop(0.35, "#ffffff88");
    g.addColorStop(1, "#ffffff00");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const cloud = (positions, size, opacity) => {
    const geometry = new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(positions, 3));
    const points = new T.Points(geometry, new T.PointsMaterial({ map: disc, size, opacity, ...add }));
    points.frustumCulled = false;
    scene.add(points);
    return points;
  };
  const stars = cloud(flecks, 0.2, 0);
  stars.position.copy(ball.position);
  const dust = cloud(Float32Array.from({ length: 240 * 3 }, (_, i) => (Math.random() - 0.5) * [15, 5.5, 12][i % 3] + [0, 3, 2][i % 3]), 0.02, 0.35);

  // Haze, in a few slow sheets.
  const fog = Array.from({ length: 6 }, (_, i) => put(scene, new T.PlaneGeometry(9, 4.5), new T.MeshBasicMaterial({ map: disc, color: light[i % 2], opacity: 0.05, ...add }), [-5 + i * 2, 1.1 + (i % 3) * 0.9, -2.6 + i * 0.9]));

  // Rain comes through the lights as thin lines.
  const drops = 260, wet = new Float32Array(drops * 6);
  for (let i = 0; i < drops; i++) {
    const x = (Math.random() - 0.5) * 15, y = Math.random() * 6.5, z = Math.random() * 9 - 1;
    wet.set([x, y, z, x + 0.01, y + 0.22, z], i * 6);
  }
  const rain = new T.LineSegments(new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(wet, 3)), new T.LineBasicMaterial({ color: 0xbfe4ff, ...add }));
  rain.frustumCulled = false;
  scene.add(rain);
  // The night train is a row of lit windows along the back.
  const train = new T.Group();
  for (let i = 0; i < 26; i++) box(train, [0.5, 0.2, 0.02], lit[2], [i * 0.68, 0, 0]);
  train.position.set(-30, 0.82, -5.7);
  scene.add(train);

  // The crowd, and one person behind the decks.
  const people = [];
  const crowds = [0, 1, 2, 3].map((pose) => {
    const mesh = new T.InstancedMesh(new T.PlaneGeometry(0.95, 1.9), new T.MeshBasicMaterial({ map: person(pose), side: 2, alphaTest: 0.5 }), 24);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  });
  for (let i = 0; i < 96; i++) {
    const row = Math.floor(i / 12);
    people.push({ mesh: crowds[(i * 7 + row) % 4], at: 0, x: -6.2 + (i % 12) * 1.13 + (Math.random() - 0.5) * 0.7, z: 0.7 + row * 0.78 + Math.random() * 0.6, tall: 0.86 + Math.random() * 0.18, off: Math.random(), hop: Math.random() });
  }
  for (const mesh of crowds) people.filter((p) => p.mesh === mesh).forEach((p, n) => mesh.setColorAt((p.at = n), tint.setScalar(0.09 / (p.z + 0.4)))); // the light is on the stage, so the back rows are darkest
  const jockey = put(scene, new T.PlaneGeometry(1, 2), new T.MeshBasicMaterial({ map: person(0), color: 0x8a97a4, alphaTest: 0.5 }), [0.1, 1.35, -2.05]);

  const target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 4 });
  const composer = new T.EffectComposer(renderer, target);
  const bloom = new T.UnrealBloomPass(new T.Vector2(1, 1), 0.34, 0.45, 0.5);
  composer.addPass(new T.RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new T.OutputPass());

  function dial(names, on) {
    const c = dialArt.getContext("2d");
    c.fillStyle = "#040608";
    c.fillRect(0, 0, 1536, 384);
    c.fillStyle = on ? "#ffb52e" : "#6f8794";
    for (let i = 0; i <= 100; i++) c.fillRect(18 + i * 15, 16, 3, i % 5 ? 16 : 40);
    c.font = "800 46px Shoulders, sans-serif";
    names.slice(0, 16).forEach((name, i) => c.fillText(name.slice(0, 14).toUpperCase(), 18 + ((i + 0.5) / names.length) * 1270, 118 + (i % 4) * 76));
    dialMap.needsUpdate = true;
    dialFace.material.color.setScalar(on ? 0.9 : 0.75);
    wake();
  }

  const eye = new T.Vector3(...VIEWS.room[0]), aim = new T.Vector3(...VIEWS.room[1]), wantEye = eye.clone(), wantAim = aim.clone();
  const look = { x: 0, y: 0, z: 1, yaw: 0, pitch: 0, zoom: 1 }, lean = new T.Vector2();
  function fit() {
    renderer.setPixelRatio(sharp);
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    composer.setPixelRatio(sharp);
    composer.setSize(canvas.clientWidth, canvas.clientHeight);
  }
  let placed = false;
  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    fit();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    go(now.view);
    if (!placed) {
      eye.copy(wantEye);
      aim.copy(wantAim);
      placed = true;
    }
  }
  function go(name) {
    now.view = VIEWS[name] ? name : "room";
    const [from, to] = VIEWS[now.view];
    wantAim.set(...to);
    // Step back on narrow screens until the whole subject fits.
    const back = Math.max(1, (now.view === "room" ? 0.8 : 1.05) / camera.aspect);
    Object.assign(look, { yaw: 0, pitch: 0, zoom: 1 });
    wantEye.set(...from).sub(wantAim).multiplyScalar(back ** 0.92).add(wantAim);
    wake();
  }
  function wake() {
    awake = performance.now() + 1600;
    if (!last) {
      last = performance.now();
      requestAnimationFrame(tick);
    }
  }

  const at = new T.Vector3(), side = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
  let spin = 0, beat = 0, punch = 0, blink = 0, run = 0, odd = false;
  function tick(time) {
    const step = Math.min(0.05, (time - last) / 1000 || 0.016);
    // Between songs the club idles, at half the frames.
    odd = !odd;
    if (odd && !now.playing && time > awake) return requestAnimationFrame(tick);
    // A weak graphics chip gets fewer pixels first, then no bloom.
    slow = step > 0.036 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 30) {
      if (sharp > 0.9) sharp = Math.max(0.9, sharp * 0.8);
      else bloom.enabled = false;
      slow = 0;
      fit();
    }
    last = time;
    const ease = calm ? 1 : 1 - Math.exp(-step * 3.4);
    eye.lerp(wantEye, ease);
    aim.lerp(wantAim, ease);
    look.x += (look.yaw - look.x) * ease * 1.6;
    look.y += (look.pitch - look.y) * ease * 1.6;
    look.z += (look.zoom - look.z) * ease * 1.6;

    // The beat: measured when the browser can hear the record, kept at the music's usual pace when it cannot.
    const heard = calm ? null : bands(), live = now.playing && !calm ? 1 : 0;
    beat += step * (now.tempo / 60) * live;
    const pulse = heard ? Math.max(0, heard[0] - 0.35) * 1.5 : live * Math.exp(-(beat % 1) * 4.5);
    const high = heard ? heard[1] : live * 0.5 * Math.exp(-((beat * 2 + 0.5) % 1) * 5);
    punch += (pulse - punch) * (pulse > punch ? 0.7 : 1 - Math.exp(-step * 9));
    blink += (punch - blink) * (1 - Math.exp(-step * 7)); // the lights follow slower than the cones, so nothing strobes
    u.level.value += (live - u.level.value) * ease * 0.6;
    const level = u.level.value, on = bright ? 1 : 0;
    if (!calm) run += step * (0.22 + level * 0.9 + punch * 1.1);
    u.time.value = run * 1.6;
    u.run.value = run;
    u.kick.value = blink;
    u.high.value = high;

    at.copy(eye).sub(aim).multiplyScalar(look.z).applyAxisAngle(UP, look.x);
    at.applyAxisAngle(side.set(at.z, 0, -at.x).normalize(), -look.y);
    camera.position.copy(aim).add(at);
    if (!calm) {
      const far = eye.distanceTo(aim) * 0.05;
      camera.position.x += lean.x * far * 2 + (now.view === "room" ? Math.sin(run * 0.35) * 0.55 : 0);
      camera.position.y += -lean.y * far * 0.6 + punch * 0.025;
      camera.position.z -= now.view === "room" ? punch * 0.1 : 0;
    }
    camera.lookAt(aim);

    wash.forEach((lamp, n) => (lamp.intensity = (12 + blink * 16) * (0.45 + level * 0.55) * (n < 2 ? on * 0.8 + 0.2 : 1)));
    for (let i = 0; i < 20; i++) {
      const chase = 0.5 + 0.5 * Math.cos((i >> 1) * 0.7 - run * 3);
      tubes.setColorAt(i, tint.copy(light[(i >> 1) % 3 === 2 ? 2 : i % 2]).multiplyScalar(on * (0.05 + chase ** 6 * (0.3 + level * 0.9) + blink * 0.2) + 0.015));
    }
    tubes.instanceColor.needsUpdate = true;
    beams.forEach(({ head, beam }, i) => {
      const n = i % 6, turn = run * (i < 6 ? 0.8 : 0.62);
      head.rotation.set((i < 6 ? -0.5 : 0.35) + Math.sin(turn + n * 0.6) * 0.42, 0, Math.sin(turn * 0.8 + n * 1.05) * 0.62 - (n - 2.5) * 0.09);
      beam.material.uniforms.power.value = on * haze * (0.16 + level * 0.1 + blink * (n % 2 === Math.floor(beat) % 2 ? 0.45 : 0.08));
    });
    const close = now.view === "library" || now.view === "stamps";
    lasers.visible = bright;
    if (bright) {
      FANS.forEach(([x, y, z], f) => {
        const high = f < 2, way = f % 2 ? -1 : 1, open = 0.05 + (0.07 + 0.045 * Math.sin(run * 0.7 + f)) * (0.55 + level * 0.6);
        for (let i = 0; i < EACH; i++) {
          const n = i - (EACH - 1) / 2, k = f * EACH + i;
          spare.position.set(x, y, z);
          spare.rotation.set((high ? 0.2 : -0.3) + Math.sin(run * 0.9 + f * 1.7) * (high ? 0.12 : 0.16) + n * open * 0.35 * Math.sin(run * 0.5 + f), (high ? way * 0.42 : way * -0.05) + n * open * 1.7 + Math.sin(run * 0.6 + f * 2) * 0.16, 0, "YXZ");
          spare.scale.setScalar(high || !close ? 1 : 0); // none through the lens up at the decks
          spare.updateMatrix();
          lasers.setMatrixAt(k, spare.matrix);
          lasers.setColorAt(k, tint.copy(light[high ? 0 : 1]).multiplyScalar(0.2 + level * 0.2 + blink * 0.45));
        }
      });
      spare.rotation.set(0, 0, 0, "XYZ");
      lasers.instanceMatrix.needsUpdate = lasers.instanceColor.needsUpdate = true;
    }

    const inFront = now.view === "room" || now.view === "window" || close;
    for (const mesh of crowds) mesh.visible = inFront;
    const deep = camera.aspect < 1 ? 1.6 : 1;
    for (const p of people) {
      const jump = live * Math.abs(Math.sin((beat + p.off * 0.12) * Math.PI)) * (0.05 + p.hop * 0.13);
      spare.position.set(p.x + Math.sin(run * 0.8 + p.off * 6) * 0.05, p.tall * 0.95 - 0.12 + (heard ? punch * 0.12 * (0.5 + p.hop) : jump), p.z * deep);
      spare.rotation.z = Math.sin(run * 1.3 + p.off * 6) * 0.05;
      spare.scale.set(p.off > 0.5 ? p.tall : -p.tall, p.tall, 1).multiplyScalar(close || p.z * deep < camera.position.z - 2.8 ? 1 : 0);
      spare.updateMatrix();
      p.mesh.setMatrixAt(p.at, spare.matrix);
    }
    spare.rotation.z = 0;
    for (const mesh of crowds) mesh.instanceMatrix.needsUpdate = true;
    jockey.visible = !close;
    jockey.position.y = 1.35 + punch * 0.05;
    jockey.rotation.z = Math.sin(run * 1.2) * 0.03;

    spin += ((live && !now.radio ? 3.49 : 0) - spin) * ease; // 33 turns a minute
    platters.forEach(({ platter, arm }, n) => {
      platter.rotation.y -= spin * step * (n ? 0.98 : 1);
      arm.rotation.y += ((now.playing && !now.radio ? 0.62 : 0.02) - arm.rotation.y) * ease;
    });
    needle.position.x += (-1.6 + (now.needle / 100) * 3.2 - needle.position.x) * ease;
    knobs.forEach((knob, i) => (knob.rotation.y = -((now.volume - 50) / 50) * 2.2 + i * 0.4));
    slides.forEach((slide, i) => (slide.position.z = -0.34 + (now.volume / 100) * 0.18 - (i === 1 ? high * 0.03 : 0)));
    cones.forEach(([cone, cap]) => {
      cone.position.z = 0.48 + punch * 0.09;
      cap.position.z = 0.32 + punch * 0.12;
    });
    rings.forEach((ring) => ring.scale.setScalar(1 + punch * 0.05));
    lit.forEach((material, n) => material.color.copy(light[n]).multiplyScalar(0.55 + blink * 0.9));
    pads.forEach((pad, i) => i < padsLit && pad.material.color.copy(light[i % 3]).multiplyScalar(0.6 + 0.4 * Math.sin(run * 4 + i) + blink * 0.5));

    ballSpin = Math.max(0, ballSpin - step);
    facets.rotation.y += step * (calm ? 0 : 0.35 + Math.min(1, ballSpin) * 2);
    stars.rotation.y = facets.rotation.y * 0.5;
    stars.material.opacity += ((ballSpin > 0 ? 0.95 : 0.13 + level * 0.1) - stars.material.opacity) * ease;
    dust.position.set(Math.sin(run * 0.3) * 0.5, Math.sin(run * 0.23) * 0.3, Math.cos(run * 0.2) * 0.4);
    fog.forEach((sheet, i) => {
      sheet.position.x = -5 + i * 2 + Math.sin(run * 0.16 + i * 1.7) * 1.6;
      sheet.material.opacity = (0.014 + blink * 0.016) * haze;
    });
    rain.visible = now.rain > 0;
    if (rain.visible && !calm) {
      rain.material.opacity = 0.12 + now.rain * 0.4;
      for (let i = 0; i < drops; i++) {
        const fall = (6 + (i % 5) * 0.6) * step, reset = wet[i * 6 + 1] < fall ? 6.5 : 0;
        wet[i * 6 + 1] += reset - fall;
        wet[i * 6 + 4] += reset - fall;
      }
      rain.geometry.attributes.position.needsUpdate = true;
    }
    if (!calm && (now.train || train.position.x > -30)) train.position.x = train.position.x > 14 ? -30 : train.position.x + step * 9;

    if (bloom.enabled) composer.render(step);
    else renderer.render(scene, camera);
    if (now.view === "room") {
      const w = canvas.clientWidth, h = canvas.clientHeight, taken = [];
      for (const [name, spot] of Object.entries(SPOTS)) {
        at.set(...spot).project(camera);
        const wide = spots[name].offsetWidth, tall = spots[name].offsetHeight;
        const x = Math.min(w - wide / 2 - 8, Math.max(wide / 2 + 8, ((at.x + 1) / 2) * w));
        let y = Math.max(tall + 4, ((1 - at.y) / 2) * h);
        // A label that would cover another moves above or below it.
        for (const o of taken) if (Math.abs(o.x - x) < (o.wide + wide) / 2 + 4 && Math.abs(o.y - y) < tall + 4) y = o.y + (y < o.y ? -1 : 1) * (tall + 4);
        taken.push({ x, y, wide });
        spots[name].style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      }
    }
    if (!document.hidden && canvas.clientWidth && (time < awake || !calm)) requestAnimationFrame(tick);
    else last = 0;
  }

  const ray = new T.Raycaster(), spot = new T.Vector2();
  const under = (event) => {
    const area = canvas.getBoundingClientRect();
    spot.set(((event.clientX - area.left) / area.width) * 2 - 1, 1 - ((event.clientY - area.top) / area.height) * 2);
    ray.setFromCamera(spot, camera);
    for (let thing = ray.intersectObjects(touch, true)[0]?.object; thing; thing = thing.parent) if (thing.userData.pick) return thing.userData.pick;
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
    if (name === "cat") ballSpin = 9;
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
    go, dial,
    listen: (read) => (bands = read),
    sky(name) {
      haze = HAZE[name];
      wake();
    },
    set(next) {
      Object.assign(now, next);
      if ("lamp" in next) bright = next.lamp;
      wake();
    },
    paint(name) {
      LOOKS[name].forEach((hex, n) => light[n].set(hex));
      wash.forEach((lamp, n) => lamp.color.copy(light[n % 2]));
      fog.forEach((sheet, n) => sheet.material.color.copy(light[n % 2]));
      wake();
    },
    sleeve(url, title) {
      const c = coverArt.getContext("2d");
      const done = () => {
        coverMap.needsUpdate = true;
        wallLook.has.value = 1;
        wake();
      };
      c.fillStyle = "#0b0e12";
      c.fillRect(0, 0, 256, 256);
      c.fillStyle = "#f2f5f7";
      c.font = "900 58px Shoulders, sans-serif";
      title.toUpperCase().split(" ").slice(0, 4).forEach((word, i) => c.fillText(word.slice(0, 10), 16, 64 + i * 56));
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
      padsLit = count;
      wake();
    },
  };
}
