// private-quest-lounge: Christmas (Jay, 2026-12-03). Remove in January with
// lounge-assets/build-christmas.py.
//
// Twinkle: every bulb in the house uses one of two emissive materials,
// XmasBulbA and XmasBulbB (build-christmas.py alternates them along each string
// and round each tree). Their glow swells and fades against each other, with a
// quicker shimmer on top, so neighbouring bulbs never pulse together. Two
// material writes a frame, nothing per bulb.
//
// Dimming: while your head is in a decorated room (or within FADE metres of
// one) the house lights drop to the cosy-evening level, so the bulbs, which glow
// without any light, stand out. view-switcher.js applies it through
// getXmasNear() / onXmasNear(); it is per viewer, like the dimmer.

import * as THREE from "three";

// Decorated rooms on the ground storey: Blender x1, x2, y1, y2 (head below 3.3 m).
const ROOMS = [
  [-11.0, -5.4, 3.2, 9.8], // TV room
  [-4.0, 7.0, -16.85, -9.8], // Rovers
  [6.1, 11.4, 4.2, 9.9], // dining room
  [-5.35, 5.95, 4.0, 9.84], // cocktail patio
  [-11.5, -7.5, -9.8, -4.4] // hot tub terrace
];
const FADE = 2;
const HEAD_MAX_Z = 3.3;
const CHECK_MS = 250;
const PERIOD = 2.8; // seconds for one swell A -> B -> A
const LOW = 0.55; // dimmest a bulb gets (1 = full glow)

let near = 0;
const listeners = new Set();

export function getXmasNear() {
  return near;
}

export function onXmasNear(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function roomNear(x, y, z) {
  if (z > HEAD_MAX_Z) return 0;
  let best = 0;
  for (const [x1, x2, y1, y2] of ROOMS) {
    const dx = Math.max(x1 - x, 0, x - x2);
    const dy = Math.max(y1 - y, 0, y - y2);
    best = Math.max(best, 1 - Math.hypot(dx, dy) / FADE);
  }
  return Math.min(1, Math.max(0, best));
}

AFRAME.registerSystem("lounge-christmas", {
  init() {
    this.bulbs = { A: [], B: [] };
    this.nextCheck = 0;
    this.pos = new THREE.Vector3();
    this.onLoaded = () => this.collect();
    this.el.addEventListener("environment-scene-loaded", this.onLoaded);
  },

  remove() {
    this.el.removeEventListener("environment-scene-loaded", this.onLoaded);
  },

  collect() {
    const env = document.querySelector("#environment-root")?.object3D;
    this.envRoot = env || null;
    this.bulbs = { A: [], B: [] };
    if (!env) return;
    const seen = new Set();
    env.traverse(o => {
      if (!o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m || seen.has(m) || !("emissiveIntensity" in m)) continue;
        const k = m.name === "XmasBulbA" ? "A" : m.name === "XmasBulbB" ? "B" : null;
        if (!k) continue;
        seen.add(m);
        this.bulbs[k].push(m);
      }
    });
  },

  tick(t) {
    const s = t / 1000;
    if (this.bulbs.A.length || this.bulbs.B.length) {
      const w = (2 * Math.PI * s) / PERIOD;
      const shimmer = 0.06 * Math.sin(s * 7.3) * Math.sin(s * 3.1);
      const a = LOW + (1 - LOW) * (0.5 + 0.5 * Math.sin(w)) + shimmer;
      const b = LOW + (1 - LOW) * (0.5 - 0.5 * Math.sin(w)) - shimmer;
      for (const m of this.bulbs.A) m.emissiveIntensity = a;
      for (const m of this.bulbs.B) m.emissiveIntensity = b;
    }
    if (t < this.nextCheck) return;
    this.nextCheck = t + CHECK_MS;
    const pov = document.getElementById("avatar-pov-node")?.object3D;
    if (!pov || !this.envRoot) return;
    const p = this.envRoot.worldToLocal(pov.getWorldPosition(this.pos));
    const n = Math.round(roomNear(p.x, -p.z, p.y) * 20) / 20; // Blender x, y, z
    if (n === near) return;
    near = n;
    listeners.forEach(fn => fn(near));
  }
});
