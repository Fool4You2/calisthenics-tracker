// The 3D figure: one WebGL renderer shared by every picture on the page. Each picture is drawn
// into the shared canvas, then copied onto its own 2D canvas, so any number can show at once.
import * as THREE from "three";
import type { Muscle } from "../form/muscles";
import type { FormAnim, Prop } from "../form/poses";
import type { Body } from "../form/skeleton";
import { loadBody } from "./bodyData";
import { GEAR, holdsFor } from "./holds";
import { BONES, HAND_Z, poseRig, skinWeights, toWorld } from "./rig";
import { colourBody, MUSCLES, NO_MUSCLE } from "./zones";

export type Box = [number, number, number, number];

export interface Shot {
  anim: FormAnim;
  body: Body;
  yaw: number;
  pitch: number;
  /** Area to frame, in the stick figure's side-view units (x right, y down). */
  box: Box;
  /** Muscles lit up as doing the work, and as helping. */
  lit: Muscle[];
  help: Muscle[];
  /** 0 to 1: the glow on worked muscles swells and fades. */
  pulse?: number;
  breath?: number;
  /** Cast a soft shadow on the floor (costs a second pass; worth it on big pictures). */
  shadows?: boolean;
}

const COL = {
  bg: 0x141414,
  floor: 0x1f1f1f,
  grid: 0x333333,
  prop: 0x858585,
  metal: 0xc2c2c2,
  wood: 0x8a6a4a,
  strap: 0x2e2e2e,
  amber: new THREE.Color(0xf0a93a),
  amberSoft: new THREE.Color(0xd9b07c),
};

/** Turns the stick figure's camera (yaw round the vertical, pitch looking down) into a three.js camera. */
export function placeCamera(cam: THREE.OrthographicCamera, yaw: number, pitch: number, box: Box, aspect: number) {
  const r = Math.PI / 180;
  const c = Math.cos(yaw * r), s = Math.sin(yaw * r), cp = Math.cos(pitch * r), sp = Math.sin(pitch * r);
  cam.position.set(-s * cp * 800, sp * 800, c * cp * 800);
  cam.up.set(s * sp, cp, -c * sp);
  cam.lookAt(0, 0, 0);
  let [x0, y0, w, h] = box;
  if (w / h < aspect) {
    const nw = h * aspect;
    x0 -= (nw - w) / 2;
    w = nw;
  } else {
    const nh = w / aspect;
    y0 -= (nh - h) / 2;
    h = nh;
  }
  cam.left = x0;
  cam.right = x0 + w;
  cam.top = -y0;
  cam.bottom = -(y0 + h);
  cam.near = 1;
  cam.far = 1600;
  cam.updateProjectionMatrix();
}

/** Marks the material so worked muscles glow and the rest stays muscle red. */
function litMaterial(base: THREE.MeshStandardMaterial, uniforms: Record<string, THREE.IUniform>, xray = false) {
  base.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute float muscle;
attribute float amount;
uniform float uLit[${MUSCLES.length}];
uniform float uHelp[${MUSCLES.length}];
uniform float uNear;
varying vec3 vHi;
varying float vMus;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
int mi = int(muscle + 0.5);
vMus = muscle + amount * 0.0;
vHi = vec3(0.0, 0.0, step(-0.03, position.x * uNear));
if (mi < ${MUSCLES.length}) vHi.xy = vec2(uLit[mi], uHelp[mi]) * amount;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform vec3 uAmber;
uniform vec3 uAmberSoft;
uniform float uPulse;
uniform float uDebug;
varying vec3 vHi;
varying float vMus;`,
      )
      .replace(
        "#include <color_fragment>",
        xray
          ? `#include <color_fragment>
if (vHi.x < 0.35 || vHi.z < 0.5) discard;
diffuseColor.rgb = uAmber;
diffuseColor.a *= smoothstep(0.35, 0.8, vHi.x);`
          : `#include <color_fragment>
diffuseColor.rgb = mix(diffuseColor.rgb, uAmberSoft * 0.82, clamp(vHi.y, 0.0, 1.0) * 0.8);
diffuseColor.rgb = mix(diffuseColor.rgb, uAmber, clamp(vHi.x, 0.0, 1.0) * 0.9);
if (uDebug > 0.5 && vMus < 100.0) diffuseColor.rgb = 0.5 + 0.5 * cos(6.2831 * (fract(vMus * 0.618) + vec3(0.0, 0.33, 0.67)));`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        xray
          ? "#include <emissivemap_fragment>"
          : `#include <emissivemap_fragment>
totalEmissiveRadiance += uAmber * clamp(vHi.x, 0.0, 1.0) * (0.14 + 0.16 * uPulse);`,
      );
  };
  base.customProgramCacheKey = () => (xray ? "body-xray" : "body-lit");
  return base;
}

class Engine {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  cam = new THREE.OrthographicCamera();
  bones: THREE.Bone[];
  body: THREE.SkinnedMesh;
  xray: THREE.SkinnedMesh;
  uniforms = {
    uLit: { value: new Array(MUSCLES.length).fill(0) as number[] },
    uHelp: { value: new Array(MUSCLES.length).fill(0) as number[] },
    uNear: { value: -1 },
    uPulse: { value: 0 },
    uDebug: { value: 0 },
    uAmber: { value: COL.amber },
    uAmberSoft: { value: COL.amberSoft },
  };
  key = new THREE.DirectionalLight(0xfff4ec, 2.3);
  rim = new THREE.DirectionalLight(0xe6ebf0, 1.1);
  top = new THREE.DirectionalLight(0xffffff, 0.9);
  sets = new Map<FormAnim, PropSet>();
  current?: PropSet;
  mats = new Float32Array(BONES.length * 16);

  constructor(data: Awaited<ReturnType<typeof loadBody>>) {
    const canvas = document.createElement("canvas");
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "low-power" });
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(COL.bg);
    this.scene.background = new THREE.Color(COL.bg);

    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(data.positions, 3));
    g.setIndex(new THREE.BufferAttribute(data.index, 1));
    g.computeVertexNormals();
    const { index, weight } = skinWeights(data.positions);
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(index, 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(weight, 4));
    const zones = colourBody(data.positions, data.index, g.getAttribute("normal").array as Float32Array);
    g.setAttribute("muscle", new THREE.BufferAttribute(zones.muscle, 1));
    g.setAttribute("amount", new THREE.BufferAttribute(zones.amount, 1));
    g.setAttribute("color", new THREE.BufferAttribute(zones.color, 3));

    this.bones = BONES.map(() => {
      const b = new THREE.Bone();
      b.matrixAutoUpdate = false;
      return b;
    });
    const skeleton = new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4()));
    const mat = litMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.0 }), this.uniforms);
    this.body = new THREE.SkinnedMesh(g, mat);
    this.body.bind(skeleton, new THREE.Matrix4());
    this.body.frustumCulled = false;
    this.body.castShadow = true;
    this.scene.add(this.body);
    // Worked muscles show faintly through a limb in front of them.
    const xm = litMaterial(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3, depthWrite: false, depthFunc: THREE.GreaterDepth }) as unknown as THREE.MeshStandardMaterial, this.uniforms, true);
    this.xray = new THREE.SkinnedMesh(g, xm);
    this.xray.bind(skeleton, new THREE.Matrix4());
    this.xray.frustumCulled = false;
    this.xray.renderOrder = 5;
    this.scene.add(this.xray);

    this.scene.add(new THREE.HemisphereLight(0xdfe6f0, 0x3a2422, 1.15));
    this.scene.add(this.key, this.rim, this.top, this.key.target, this.rim.target, this.top.target);
    this.top.castShadow = true;
    this.top.shadow.mapSize.set(1024, 1024);
    this.top.shadow.bias = -0.0015;
    this.top.shadow.normalBias = 0.6;
    this.top.shadow.radius = 5;
  }

  propsFor(anim: FormAnim) {
    let set = this.sets.get(anim);
    if (!set) {
      set = buildProps(anim.props);
      this.sets.set(anim, set);
    }
    if (this.current !== set) {
      if (this.current) this.scene.remove(this.current.group);
      this.scene.add(set.group);
      this.current = set;
    }
    return set;
  }

  /** Pose the body and set the scene for one picture. */
  stage(shot: Shot) {
    const { anim, body } = shot;
    const wide = anim.view === "front";
    const holds = holdsFor(body, anim.props);
    const hands: { at: THREE.Vector3; palm: THREE.Vector3; dir: THREE.Vector3 }[] = [];
    poseRig(body, { wide, hold: holds.hold, grips: holds.grips, sure: holds.sure, breath: shot.breath, hands }, this.mats);
    this.bones.forEach((b, i) => b.matrixWorld.fromArray(this.mats, i * 16));
    const lit = new Set(shot.lit);
    const help = new Set(shot.help);
    MUSCLES.forEach((m, i) => {
      this.uniforms.uLit.value[i] = lit.has(m) ? 1 : 0;
      this.uniforms.uHelp.value[i] = help.has(m) && !lit.has(m) ? 1 : 0;
    });
    this.uniforms.uNear.value = wide ? 1 : -1;
    this.uniforms.uPulse.value = shot.pulse ?? 0.5;
    const set = this.propsFor(anim);
    set.update(body, hands, holds.grips);
    return set;
  }

  aim(shot: Shot, aspect: number) {
    placeCamera(this.cam, shot.yaw, shot.pitch, shot.box, aspect);
    // Light from the camera's upper left, a cool rim from behind, and a soft top light for the floor shadow.
    const r = Math.PI / 180;
    const yaw = shot.yaw * r;
    const at = new THREE.Vector3((shot.box[0] + shot.box[2] / 2), -(shot.box[1] + shot.box[3] / 2), 0);
    const toward = (ang: number, up: number, d = 500) => new THREE.Vector3(-Math.sin(yaw + ang) * d, up, Math.cos(yaw + ang) * d).add(at);
    this.key.position.copy(toward(-0.75, 420));
    this.key.target.position.copy(at);
    this.rim.position.copy(toward(Math.PI * 0.8, 260));
    this.rim.target.position.copy(at);
    this.top.position.set(at.x + 60, 600, at.z + 140);
    this.top.target.position.copy(at).setY(0);
    const span = Math.max(shot.box[2], shot.box[3]) * 0.75;
    const sc = this.top.shadow.camera;
    sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 100; sc.far = 1200;
    sc.updateProjectionMatrix();
  }

  /** Draw a picture onto a 2D canvas of w x h device pixels. */
  draw(ctx: CanvasRenderingContext2D, w: number, h: number, shot: Shot) {
    const r = this.renderer;
    const size = r.getSize(new THREE.Vector2());
    if (size.x < w || size.y < h) r.setSize(Math.max(size.x, w), Math.max(size.y, h), false);
    const full = r.getSize(new THREE.Vector2());
    const set = this.stage(shot);
    if (set.grid) set.grid.visible = shot.pitch >= 0;
    this.aim(shot, w / h);
    r.shadowMap.enabled = !!shot.shadows;
    r.setViewport(0, 0, w, h);
    r.setScissor(0, 0, w, h);
    r.setScissorTest(true);
    r.render(this.scene, this.cam);
    ctx.drawImage(r.domElement, 0, full.y - h, w, h, 0, 0, w, h);
  }

  /** The model as it was made (for checking the muscle map). */
  drawRest(ctx: CanvasRenderingContext2D, w: number, h: number, yaw: number) {
    const m = new THREE.Matrix4().makeScale(95, 95, 95);
    this.bones.forEach((b) => b.matrixWorld.copy(m));
    if (this.current) this.current.group.visible = false;
    this.aim({ yaw, pitch: 0, box: [-60, -95, 120, 190] } as Shot, w / h);
    const r = this.renderer;
    const size = r.getSize(new THREE.Vector2());
    if (size.x < w || size.y < h) r.setSize(Math.max(size.x, w), Math.max(size.y, h), false);
    const full = r.getSize(new THREE.Vector2());
    r.setViewport(0, 0, w, h);
    r.setScissor(0, 0, w, h);
    r.setScissorTest(true);
    r.render(this.scene, this.cam);
    ctx.drawImage(r.domElement, 0, full.y - h, w, h, 0, 0, w, h);
    if (this.current) this.current.group.visible = true;
  }

  /** How much of one muscle shows from a camera angle (for turning the body to show it). */
  visible(shot: Shot, muscle: Muscle): number {
    const r = this.renderer;
    const W = 96, H = 96;
    const rt = (this.maskTarget ??= new THREE.WebGLRenderTarget(W, H));
    this.stage({ ...shot, lit: [muscle], help: [] });
    this.aim(shot, shot.box[2] / shot.box[3]);
    r.shadowMap.enabled = false;
    const keep = { bg: this.scene.background, xray: this.xray.visible, props: this.current?.group.visible };
    this.scene.background = new THREE.Color(0);
    this.xray.visible = false;
    if (this.current) this.current.group.visible = false;
    this.scene.overrideMaterial = null;
    this.uniforms.uPulse.value = 0;
    r.setRenderTarget(rt);
    r.setScissorTest(false);
    r.setViewport(0, 0, W, H);
    r.render(this.scene, this.cam);
    const px = new Uint8Array(W * H * 4);
    r.readRenderTargetPixels(rt, 0, 0, W, H, px);
    r.setRenderTarget(null);
    this.scene.background = keep.bg;
    this.xray.visible = keep.xray;
    if (this.current) this.current.group.visible = keep.props ?? true;
    let n = 0;
    // Amber pixels: strongly red and green, little blue.
    for (let i = 0; i < px.length; i += 4) if (px[i] > 120 && px[i + 1] > 70 && px[i + 2] < px[i + 1] * 0.75) n++;
    return n;
  }
  maskTarget?: THREE.WebGLRenderTarget;
}

// ---------- props ----------
interface PropSet {
  group: THREE.Group;
  /** The floor's lines, which would draw over the body when seen from underneath. */
  grid?: THREE.Object3D;
  update: (body: Body, hands: { at: THREE.Vector3; palm: THREE.Vector3; dir: THREE.Vector3 }[], grips: ReturnType<typeof holdsFor>["grips"]) => void;
}

const std = (color: number, opts: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.05, ...opts });

function buildProps(props: Prop[]): PropSet {
  const group = new THREE.Group();
  let lines: THREE.Object3D | undefined;
  const updates: PropSet["update"][] = [];
  const metal = std(COL.metal, { roughness: 0.32, metalness: 0.7 });
  const prop = std(COL.prop);
  const add = (m: THREE.Object3D) => {
    m.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    group.add(m);
    return m;
  };
  const rod = (r: number, len: number, mat: THREE.Material, seg = 20) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
  for (const p of props) {
    switch (p.kind) {
      case "floor": {
        const floor = new THREE.Mesh(new THREE.CircleGeometry(420, 64), std(COL.floor, { roughness: 0.95 }));
        floor.rotation.x = -Math.PI / 2;
        floor.receiveShadow = true;
        group.add(floor);
        const grid = new THREE.GridHelper(840, 35, COL.grid, COL.grid);
        grid.position.y = 0.05;
        const gm = grid.material as THREE.Material;
        gm.transparent = true;
        gm.opacity = 0.45;
        group.add(grid);
        lines = grid;
        break;
      }
      case "wall": {
        // A slab, so it shows edge-on from the side too.
        const wall = new THREE.Mesh(new THREE.BoxGeometry(5, 420, 320), std(0x2e2e2e, { roughness: 0.9 }));
        wall.position.set(p.x + (p.room === "right" ? -2.5 : 2.5), 210, 0);
        wall.receiveShadow = true;
        group.add(wall);
        break;
      }
      case "wallBehind": {
        const wall = new THREE.Mesh(new THREE.PlaneGeometry(p.x2 - p.x1 + 200, -p.top + 60), std(0x1c1c1c, { roughness: 0.95 }));
        wall.position.set((p.x1 + p.x2) / 2, (-p.top + 60) / 2, -36);
        wall.receiveShadow = true;
        group.add(wall);
        break;
      }
      case "bar":
      case "barFront": {
        const len = 120;
        const bar = rod(GEAR.barR, len, metal);
        const y = -p.y;
        if (p.kind === "bar") {
          bar.rotation.x = Math.PI / 2;
          bar.position.set(p.x, y, 0);
        } else {
          bar.rotation.z = Math.PI / 2;
          bar.position.set(0, y, 0);
        }
        add(bar);
        break;
      }
      case "parallettes": {
        // Two low bars, one under each hand, running front to back; each stands on a splayed foot at both ends.
        for (const z of [-HAND_Z, HAND_Z]) {
          const g = new THREE.Group();
          const top = rod(GEAR.parR, 34, metal);
          top.rotation.z = Math.PI / 2;
          top.position.set(0, GEAR.parTop, 0);
          g.add(top);
          for (const dx of [-14, 14]) {
            for (const dz of [-1, 1]) {
              const leg = rod(1.3, Math.hypot(GEAR.parTop, 7), prop, 10);
              leg.position.set(dx, GEAR.parTop / 2, dz * 3.5);
              leg.rotation.x = -Math.atan2(7, GEAR.parTop) * dz;
              g.add(leg);
            }
            const foot = rod(1.2, 16, prop, 8);
            foot.rotation.x = Math.PI / 2;
            foot.position.set(dx, 1.2, 0);
            g.add(foot);
          }
          g.position.set(p.x, 0, z);
          add(g);
        }
        break;
      }
      case "box": {
        const box = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(p.w), p.h, 70), std(COL.wood, { roughness: 0.8 }));
        box.position.set(p.x + p.w / 2, p.h / 2, 0);
        add(box);
        break;
      }
      case "mats":
        for (let i = 0; i < p.n; i++) {
          const mat = new THREE.Mesh(new THREE.BoxGeometry(p.w, GEAR.matH - 0.4, 70), std(i % 2 ? 0x3a3a3a : 0x323232, { roughness: 0.9 }));
          mat.position.set(p.x + p.w / 2, GEAR.matH * i + GEAR.matH / 2, 0);
          add(mat);
        }
        break;
      case "pole": {
        const pole = rod(GEAR.poleR, 520, metal);
        pole.position.set(p.x, 200, 0);
        add(pole);
        break;
      }
      case "rings": {
        // Rings hang free on their straps and go where the hands put them.
        const strapMat = std(COL.strap, { roughness: 0.9 });
        const ringMat = std(COL.wood, { roughness: 0.55 });
        const parts = [0, 1].map(() => {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(GEAR.ringR, GEAR.ringTube, 12, 40), ringMat);
          const strap = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1, 0.8), strapMat);
          add(ring);
          add(strap);
          return { ring, strap };
        });
        const top = -p.y + 260;
        updates.push((_b, hands) => {
          parts.forEach(({ ring, strap }, i) => {
            const h = hands[i];
            if (!h) return;
            // The hand holds the bottom of the ring.
            const c = h.at.clone().addScaledVector(h.palm, GEAR.ringTube).add(new THREE.Vector3(0, GEAR.ringR, 0));
            ring.position.copy(c);
            ring.rotation.set(0, 0, 0);
            const from = c.clone().add(new THREE.Vector3(0, GEAR.ringR, 0));
            const to = new THREE.Vector3(c.x, top, c.z);
            strap.position.copy(from).add(to).multiplyScalar(0.5);
            strap.scale.set(1, Math.max(1, to.y - from.y), 1);
          });
        });
        break;
      }
      case "towel": {
        const towel = new THREE.Mesh(new THREE.BoxGeometry(9, 1, 1.2), std(0xc9c2b0, { roughness: 1 }));
        add(towel);
        updates.push((_b, hands, grips) => {
          const i = grips[0]?.axis.y === 1 && !grips[0].at ? 0 : 1;
          const h = hands[i];
          if (!h) return;
          const from = new THREE.Vector3(p.x, -p.y1, h.at.z); // straight up from the hand
          const to = h.at.clone().addScaledVector(new THREE.Vector3(0, -1, 0), 12);
          towel.position.copy(from).add(to).multiplyScalar(0.5);
          towel.scale.set(1, from.distanceTo(to), 1);
          towel.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), from.clone().sub(to).normalize());
        });
        break;
      }
      case "weight": {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 3, 32), std(0x6b737e, { roughness: 0.45, metalness: 0.5 }));
        plate.rotation.x = Math.PI / 2;
        const chain = rod(0.6, 1, metal, 6);
        add(plate);
        add(chain);
        updates.push((b) => {
          // On a belt round the hips, hanging in front of the thighs where you can see it.
          const r = ((b.angles.torso + 90) * Math.PI) / 180;
          const front = new THREE.Vector3(Math.sin(r), Math.cos(r), 0);
          const hip = toWorld(b.hip, 0).addScaledVector(front, 9);
          const at = hip.clone().addScaledVector(front, 8).add(new THREE.Vector3(0, -30, 0));
          plate.position.copy(at);
          chain.position.copy(hip).add(at).multiplyScalar(0.5);
          chain.scale.set(1, hip.distanceTo(at) - 11, 1);
        });
        break;
      }
    }
  }
  return { group, grid: lines, update: (b, h, g) => updates.forEach((u) => u(b, h, g)) };
}

let engine: Promise<Engine> | undefined;
/** The shared renderer, made the first time a picture asks for it. */
export function getEngine(): Promise<Engine> {
  engine ??= loadBody().then((d) => new Engine(d));
  return engine;
}
export type { Engine };
export { NO_MUSCLE };
