import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { BRAND, fontsReady, JEWEL, MODES, paintSmoke, paintSoftDot } from './modes';

// Entwurf 5 „Saloon-Fahrt“ (Kompositions-Skizze, alles prozedural): vier Tische in einem dunklen Raum,
// jeder unter seiner eigenen Hängelampe, auf jedem liegt eine kleine Szene des Spiels.
// Die Kamera fliegt von Tisch zu Tisch. Später echte Assets (Holz, Lampen, Bar) statt Platzhalter.

const GOLD = '#e3c27a';
const CARD_W = 0.62;
const CARD_H = 0.87;
const BASE = `${import.meta.env.BASE_URL}cards/`;
const LAB = `${import.meta.env.BASE_URL}lab/`;
/** Poly-Haven-Modelle (glTF, 1K): liegen sie unter public/lab/models/<name>/<name>_1k.gltf, ersetzen sie die Platzhalter */
const MODEL = (name: string) => `${LAB}models/${name}/${name}_1k.gltf`;

/** Skaliert ein Objekt so, dass seine Höhe `h` beträgt und es auf y=0 steht */
function fitHeight(o: THREE.Object3D, h: number) {
  const box = new THREE.Box3().setFromObject(o);
  const size = box.getSize(new THREE.Vector3());
  const k = h / (size.y || 1);
  o.scale.multiplyScalar(k);
  const b2 = new THREE.Box3().setFromObject(o);
  o.position.y -= b2.min.y;
  return o;
}

/** Tischpositionen im Raum (leicht versetzt, damit die Fahrt Kurven fliegt) */
const TABLE_R = 3.6;
/** Ovale Tische: so viel breiter als tief */
const OVAL = 1.5;
const TABLES = [
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(16, 0, -4),
  new THREE.Vector3(32, 0, 0.5),
  new THREE.Vector3(48, 0, -3.5),
];

function canvasTex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Lädt ein Kartenbild (SVG oder JPG) scharf auf ein Canvas */
function cardTex(file: string) {
  const c = document.createElement('canvas');
  c.width = 480;
  c.height = 672;
  const tex = canvasTex(c);
  const img = new Image();
  img.onload = () => {
    const g = c.getContext('2d')!;
    g.beginPath();
    g.roundRect(0, 0, 480, 672, 26);
    g.clip();
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 480, 672);
    g.drawImage(img, 0, 0, 480, 672);
    tex.needsUpdate = true;
  };
  img.src = BASE + file;
  return tex;
}

/** Fragekarte für Quiz-Poker: cremefarbenes Papier, Frage in Serifenschrift */
function paintQuestion(q: string, n: number) {
  const c = document.createElement('canvas');
  c.width = 480;
  c.height = 672;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.roundRect(0, 0, 480, 672, 26);
  g.clip();
  g.fillStyle = '#efe4c8';
  g.fillRect(0, 0, 480, 672);
  g.strokeStyle = '#7a4fa3';
  g.lineWidth = 10;
  g.strokeRect(24, 24, 432, 624);
  g.fillStyle = '#7a4fa3';
  g.textAlign = 'center';
  g.font = '600 150px "Cormorant Garamond", Georgia, serif';
  g.fillText('?', 240, 190);
  g.font = '500 22px "IBM Plex Mono", monospace';
  g.fillText(`FRAGE ${n}`, 240, 250);
  g.fillStyle = '#2a2118';
  g.font = 'italic 500 40px "Cormorant Garamond", Georgia, serif';
  const words = q.split(' ');
  let line = '';
  let y = 340;
  for (const w of words) {
    if (g.measureText(line + w).width > 360) {
      g.fillText(line.trim(), 240, y);
      line = '';
      y += 48;
    }
    line += w + ' ';
  }
  g.fillText(line.trim(), 240, y);
  return c;
}

function paintButton() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f4efe2';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#1a1a1a';
  g.lineWidth = 8;
  g.beginPath();
  g.arc(128, 128, 100, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#1a1a1a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '600 120px "Cormorant Garamond", Georgia, serif';
  g.fillText('D', 128, 136);
  return c;
}

function paintNotepad() {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f6f1e3';
  g.fillRect(0, 0, 384, 512);
  g.strokeStyle = 'rgba(70,110,170,0.45)';
  g.lineWidth = 2;
  for (let y = 80; y < 512; y += 34) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(384, y);
    g.stroke();
  }
  g.strokeStyle = 'rgba(200,60,60,0.5)';
  g.beginPath();
  g.moveTo(60, 0);
  g.lineTo(60, 512);
  g.stroke();
  g.fillStyle = '#2b3a5a';
  g.font = 'italic 500 34px "Cormorant Garamond", Georgia, serif';
  ['157 m ?', 'eher 160', 'Anna: 142', 'Ich: 157 ✓'].forEach((s, i) => g.fillText(s, 80, 108 + i * 68));
  return c;
}

/** Rückseite im Salon-Look: dunkles Bordeaux mit Goldraute */
function paintCardBack() {
  const c = document.createElement('canvas');
  c.width = 480;
  c.height = 672;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.roundRect(0, 0, 480, 672, 26);
  g.clip();
  g.fillStyle = '#f4efe2';
  g.fillRect(0, 0, 480, 672);
  g.fillStyle = '#5a1420';
  g.fillRect(22, 22, 436, 628);
  g.strokeStyle = 'rgba(227,194,122,0.55)';
  g.lineWidth = 2;
  for (let i = -672; i < 480 + 672; i += 28) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 672, 672);
    g.moveTo(i, 672);
    g.lineTo(i + 672, 0);
    g.stroke();
  }
  g.strokeStyle = GOLD;
  g.lineWidth = 6;
  g.strokeRect(40, 40, 400, 592);
  return c;
}

/** Miniatur-Unschärfe: oben und unten verschwommen, in der Mitte scharf (Tilt-Shift) */
const TiltShift = {
  uniforms: { tDiffuse: { value: null }, delta: { value: new THREE.Vector2(1, 0) }, focus: { value: 0.6 }, amount: { value: 2.4 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 delta; uniform float focus; uniform float amount; varying vec2 vUv;
    void main(){
      float d = smoothstep(0.1, 0.5, abs(vUv.y - focus));
      vec2 st = delta * d * amount;
      vec4 c = texture2D(tDiffuse, vUv) * 0.2270;
      c += (texture2D(tDiffuse, vUv + st * 1.3846) + texture2D(tDiffuse, vUv - st * 1.3846)) * 0.3162;
      c += (texture2D(tDiffuse, vUv + st * 3.2308) + texture2D(tDiffuse, vUv - st * 3.2308)) * 0.0703;
      gl_FragColor = c;
    }`,
};

function paintAnswer(a: string) {
  const c = paintQuestion('', 0);
  const g = c.getContext('2d')!;
  g.fillStyle = '#efe4c8';
  g.fillRect(30, 30, 420, 612);
  g.fillStyle = '#7a4fa3';
  g.textAlign = 'center';
  g.font = '500 22px "IBM Plex Mono", monospace';
  g.fillText('ANTWORT', 240, 220);
  g.fillStyle = '#2a2118';
  g.font = '600 110px "Cormorant Garamond", Georgia, serif';
  g.fillText(a, 240, 370);
  return c;
}

/** Saloon-Kleidung auf die nackten Grundfiguren „malen“: Bereiche nach Ruhepose (T-Pose, y nach oben) */
const OUTFITS = [
  { shirt: 0xd9cdb4, vest: 0x3a2418, pants: 0x2e2a26, boots: 0x24160c },
  { shirt: 0x8a2a2a, vest: 0x1c1c1e, pants: 0x3a3226, boots: 0x1a120c },
  { shirt: 0xeae4d6, vest: 0x2b3550, pants: 0x4a3e30, boots: 0x2a1a0e },
  { shirt: 0x5a6a4a, vest: 0x5a3a20, pants: 0x2a2420, boots: 0x1a120c },
  { shirt: 0xc8b48c, vest: 0x6b1f24, pants: 0x1f1f22, boots: 0x3a2616 },
  { shirt: 0x2a2a2e, vest: 0x8a6a3a, pants: 0x3a3a3a, boots: 0x140e08 },
];
function dress(mat: THREE.MeshStandardMaterial, height: number, halfSpan: number, k: number) {
  const o = OUTFITS[k % OUTFITS.length];
  const m = mat.clone();
  m.normalScale = new THREE.Vector2(0.35, 0.35);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uShirt: { value: new THREE.Color(o.shirt) },
      uVest: { value: new THREE.Color(o.vest) },
      uPants: { value: new THREE.Color(o.pants) },
      uBoots: { value: new THREE.Color(o.boots) },
      uH: { value: height },
      uSpan: { value: halfSpan },
    });
    sh.vertexShader = 'varying vec3 vBind;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
    sh.fragmentShader =
      'varying vec3 vBind;\nuniform vec3 uShirt, uVest, uPants, uBoots;\nuniform float uH, uSpan;\n' +
      sh.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float hy = vBind.y / uH;
        float ax = abs(vBind.x);
        float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        float detail = 0.85 + 0.3 * lum;
        bool hand = ax > uSpan * 0.78;
        if (!hand && hy < 0.86) {
          vec3 c;
          if (hy < 0.17) c = uBoots;
          else if (hy < 0.515) c = uPants;
          else if (hy < 0.545) c = vec3(0.12, 0.08, 0.05);
          else if (ax < uH * 0.125 && hy < 0.79) c = uVest;
          else c = uShirt;
          diffuseColor.rgb = c * detail;
        }`,
      );
  };
  m.customProgramCacheKey = () => 'saloon-dress';
  return m;
}

export function SaloonLab() {
  const host = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  activeRef.current = active;
  const navigate = useNavigate();
  const mode = MODES[active];
  const jewel = JEWEL[mode.key];

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x2a1c10);
    scene.fog = new THREE.FogExp2(0x2a1c10, 0.017);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120);

    scene.add(new THREE.AmbientLight(0xffe2c0, 0.22));
    scene.add(new THREE.HemisphereLight(0xffd8a8, 0x2a1a10, 0.45));
    // Tageslicht durch die Fenster: schräg von hinten links
    const sun = new THREE.DirectionalLight(0xffd7a0, 1.4);
    sun.position.set(-10, 14, -18);
    sun.target.position.set(12, 0, 0);
    scene.add(sun, sun.target);

    // ---- Raum: Dielenboden, ferne warme Lichter (Bar, Fenster) ----
    const floorTex = (() => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const g = c.getContext('2d')!;
      for (let i = 0; i < 8; i++) {
        const v = 52 + Math.random() * 18;
        g.fillStyle = `rgb(${v + 14},${v + 4},${v - 6})`;
        g.fillRect(0, i * 64, 512, 64);
        g.fillStyle = 'rgba(0,0,0,0.6)';
        g.fillRect(0, i * 64, 512, 3);
        for (let k = 0; k < 40; k++) {
          g.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`;
          g.fillRect(Math.random() * 512, i * 64 + Math.random() * 60, 60 + Math.random() * 160, 1.5);
        }
      }
      const t = canvasTex(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(10, 10);
      return t;
    })();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.7 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(24, -2.6, 0);
    floor.receiveShadow = true;
    scene.add(floor);

    // Rückwand mit hohen Fenstern, Lichtstrahlen fallen schräg in den Raum
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(90, 16), new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.9 }));
    wall.position.set(24, 5, -16);
    scene.add(wall);
    const wainscot = new THREE.Mesh(new THREE.BoxGeometry(90, 2.6, 0.3), new THREE.MeshStandardMaterial({ color: 0x3a2312, roughness: 0.6 }));
    wainscot.position.set(24, -1.3, -15.8);
    scene.add(wainscot);
    const rayTex = (() => {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 256;
      const g = c.getContext('2d')!;
      const gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, 'rgba(255,225,170,0.16)');
      gr.addColorStop(1, 'rgba(255,225,170,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 256);
      return new THREE.CanvasTexture(c);
    })();
    const rays: THREE.Mesh[] = [];
    for (let i = 0; i < 11; i++) {
      const x = -10 + i * 6.5;
      const win = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.3, 1.8) }));
      win.position.set(x, 4.5, -15.9);
      scene.add(win);
      // Fensterkreuz
      const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 5, 0.1), new THREE.MeshStandardMaterial({ color: 0x2a1a0e }));
      bar1.position.set(x, 4.5, -15.85);
      const bar2 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.1), bar1.material);
      bar2.position.set(x, 5.2, -15.85);
      scene.add(bar1, bar2);
      const ray = new THREE.Mesh(
        new THREE.PlaneGeometry(2.4, 16),
        new THREE.MeshBasicMaterial({ map: rayTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }),
      );
      ray.position.set(x + 3, 1, -13);
      ray.rotation.set(-0.9, 0, -0.35);
      scene.add(ray);
      rays.push(ray);
    }
    // Bar an der Rückwand mit Flaschen
    const bar = new THREE.Mesh(new THREE.BoxGeometry(14, 2.2, 1.4), new THREE.MeshStandardMaterial({ color: 0x4a2a14, roughness: 0.45 }));
    bar.position.set(40, -1.5, -13);
    bar.scale.x = 1.6;
    scene.add(bar);
    const bottleCols = [0x2f5a2a, 0x6a3a12, 0x8a6a2a, 0x3a2a4a, 0xa0c0b0];
    for (let i = 0; i < 26; i++) {
      const b = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.11, 0.6, 10),
        new THREE.MeshStandardMaterial({ color: bottleCols[i % 5], roughness: 0.15, metalness: 0.2, emissive: bottleCols[i % 5], emissiveIntensity: 0.25 }),
      );
      b.position.set(31 + i * 0.7, 1.0 + (i % 2) * 1.1, -15.6);
      scene.add(b);
    }

    const dot = new THREE.CanvasTexture(paintSoftDot(64));
    // Ferne Lichter: Petroleumlampen an der Wand, Barlicht
    const farCount = 60;
    const farPos = new Float32Array(farCount * 3);
    for (let i = 0; i < farCount; i++) {
      farPos[i * 3] = -14 + Math.random() * 76;
      farPos[i * 3 + 1] = -0.5 + Math.random() * 4;
      farPos[i * 3 + 2] = -16 - Math.random() * 10;
    }
    const farGeo = new THREE.BufferGeometry();
    farGeo.setAttribute('position', new THREE.BufferAttribute(farPos, 3));
    scene.add(new THREE.Points(farGeo, new THREE.PointsMaterial({ map: dot, color: 0xffb060, size: 1.4, transparent: true, opacity: 0.55, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })));

    // ---- Gemeinsame Bausteine ----
    const backTex = canvasTex(paintCardBack());
    const cardGeo = new THREE.BoxGeometry(CARD_W, 0.006, CARD_H);
    const edgeMat = new THREE.MeshStandardMaterial({ color: 0xf2ece0, roughness: 0.6 });
    const backMat = new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.45 });
    const faceCache = new Map<string, THREE.Material>();
    const faceMat = (file: string) => {
      if (!faceCache.has(file)) faceCache.set(file, new THREE.MeshStandardMaterial({ map: cardTex(file), roughness: 0.4 }));
      return faceCache.get(file)!;
    };
    /** Karte flach auf den Tisch: up = Vorderseite oben */
    const card = (front: THREE.Material | null, x: number, z: number, rotY = 0, lift = 0, tiltX = 0) => {
      const m = new THREE.Mesh(cardGeo, [edgeMat, edgeMat, front ?? backMat, backMat, edgeMat, edgeMat]);
      m.position.set(x, 0.01 + lift, z);
      m.rotation.set(tiltX, rotY, 0);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    };

    const chipGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.05, 40);
    const chipCols = { red: 0x8e1f33, black: 0x141414, white: 0xe8dcc0, blue: 0x1f3f73, green: 0x1d5a3a };
    const chipMat = Object.fromEntries(Object.entries(chipCols).map(([k, c]) => [k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.1 })])) as unknown as Record<keyof typeof chipCols, THREE.Material>;
    const stack = (g: THREE.Group, x: number, z: number, n: number, cols: (keyof typeof chipCols)[]) => {
      for (let i = 0; i < n; i++) {
        const c = new THREE.Mesh(chipGeo, chipMat[cols[i % cols.length]]);
        c.position.set(x + Math.sin(i * 2.1) * 0.015, 0.03 + i * 0.052, z + Math.cos(i * 1.7) * 0.015);
        c.castShadow = true;
        g.add(c);
      }
    };

    // ---- Ein Tisch mit Lampe ----
    const feltMat = new THREE.MeshStandardMaterial({ color: 0x0a3423, roughness: 0.95 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x3a1f10, roughness: 0.45, metalness: 0.05 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xb08a3e, metalness: 1, roughness: 0.3 });
    const shadeMat = new THREE.MeshStandardMaterial({ color: 0x1c3a2a, roughness: 0.5, side: THREE.DoubleSide, emissive: 0x000000 });
    const coneTex = (() => {
      const c = document.createElement('canvas');
      c.width = 4;
      c.height = 256;
      const g = c.getContext('2d')!;
      const gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, 'rgba(255,214,150,0.06)');
      gr.addColorStop(1, 'rgba(255,214,150,0.0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 4, 256);
      return new THREE.CanvasTexture(c);
    })();

    const chairMat = new THREE.MeshStandardMaterial({ color: 0x4a2814, roughness: 0.55 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.28, clearcoat: 1, side: THREE.DoubleSide });
    const whiskyMat = new THREE.MeshStandardMaterial({ color: 0xb8651a, roughness: 0.1, transparent: true, opacity: 0.85, emissive: 0x3a1a04 });
    const ashMat = new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.4, metalness: 0.6 });
    const cigarMat = new THREE.MeshStandardMaterial({ color: 0x5a3418, roughness: 0.8 });
    const emberMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 2.5, 0.6) });
    /** Rauchquellen (Weltkoordinaten) für aufsteigende Schwaden */
    const smokeSources: THREE.Vector3[] = [];
    const embers: THREE.Mesh[] = [];
    const glass = (g: THREE.Group, x: number, z: number) => {
      const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.36, 24, 1, true), glassMat);
      gl.position.set(x, 0.18, z);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 24), glassMat);
      base.position.set(x, 0.02, z);
      const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.14, 24), whiskyMat);
      liquid.position.set(x, 0.11, z);
      liquid.castShadow = true;
      g.add(gl, base, liquid);
    };
    const ashtray = (g: THREE.Group, x: number, z: number) => {
      const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.08, 32), ashMat);
      tray.position.set(x, 0.04, z);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.035, 10, 32), ashMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(x, 0.09, z);
      const cigar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.7, 12), cigarMat);
      cigar.rotation.set(0, 0, Math.PI / 2 - 0.15);
      cigar.position.set(x + 0.32, 0.12, z);
      const ember = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), emberMat);
      ember.position.set(x + 0.66, 0.17, z);
      tray.castShadow = cigar.castShadow = true;
      g.add(tray, rim, cigar, ember);
      embers.push(ember);
      smokeSources.push(new THREE.Vector3(x + 0.68, 0.2, z).add(g.position));
    };
    const coins = (g: THREE.Group, x: number, z: number, n: number) => {
      for (let i = 0; i < n; i++) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 20), brassMat);
        c.position.set(x + Math.sin(i * 2.4) * 0.25 * (i % 3 ? 1 : 0), 0.013 + (i % 3 === 0 ? i * 0.026 : 0), z + Math.cos(i * 2.4) * 0.2 * (i % 3 ? 1 : 0));
        c.castShadow = true;
        g.add(c);
      }
    };

    // ---- Gäste (Platzhalter-Figuren mit Idle-Bewegung, bis echte animierte Figuren da sind) ----
    const skinTones = [0xe0b48f, 0xc8946b, 0x9a6a48, 0xf0c9a5, 0x6e4a32].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
    const clothCols = [0x6b1f24, 0x2b3550, 0x4a4a2a, 0xd9cdb4, 0x3a2a1e, 0x1f1f22, 0x5a4632, 0x7a6a50];
    const clothMats = clothCols.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));
    const hatMat = new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.9 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.9 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.5 });
    interface Person {
      root: THREE.Group;
      upper: THREE.Group;
      head: THREE.Group;
      armR: THREE.Group;
      elbowR: THREE.Group;
      armL: THREE.Group;
      ph: number;
      seated: boolean;
      walk?: { from: THREE.Vector3; to: THREE.Vector3; speed: number };
      /** echte animierte Figur geladen: eigene Idle-Bewegung aus */
      real?: boolean;
    }
    const people: Person[] = [];
    const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(x, y, z);
      b.castShadow = true;
      return b;
    };
    const capsule = (r: number, len: number, m: THREE.Material) => {
      const c = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), m);
      c.castShadow = true;
      return c;
    };
    /** Figur mit Blick nach -z; Ursprung = Sitzfläche-Mitte (sitzend) bzw. Fußpunkt-Höhe des Tisches (stehend) */
    const makePerson = (seated: boolean, seed: number) => {
      const rnd = (k: number) => ((Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
      const skin = skinTones[Math.floor(rnd(1) * skinTones.length)];
      const shirt = clothMats[Math.floor(rnd(2) * clothMats.length)];
      const vest = clothMats[Math.floor(rnd(3) * clothMats.length)];
      const root = new THREE.Group();
      if (seated) {
        root.add(box(1.15, 0.4, 1.2, pantsMat, 0, -0.8, -0.3));
        for (const sx of [-0.3, 0.3]) {
          root.add(box(0.36, 1.6, 0.4, pantsMat, sx, -1.75, -0.8));
          root.add(box(0.38, 0.22, 0.62, bootMat, sx, -2.5, -0.95));
        }
      } else {
        for (const sx of [-0.3, 0.3]) {
          root.add(box(0.38, 2.3, 0.42, pantsMat, sx, -1.4, 0));
          root.add(box(0.4, 0.22, 0.65, bootMat, sx, -2.5, -0.1));
        }
      }
      const upper = new THREE.Group();
      upper.position.set(0, seated ? -0.75 : -0.3, seated ? 0.1 : 0);
      root.add(upper);
      const torso = capsule(0.55, 0.9, shirt);
      torso.scale.set(1.2, 1, 0.72);
      torso.position.y = 1.0;
      const vestM = capsule(0.57, 0.6, vest);
      vestM.scale.set(1.22, 1, 0.75);
      vestM.position.y = 0.95;
      upper.add(torso, vestM);
      const head = new THREE.Group();
      head.position.y = 2.3;
      upper.add(head);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.3, 10), skin);
      neck.position.y = -0.3;
      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 16), skin);
      skull.scale.set(0.9, 1.08, 0.95);
      skull.castShadow = true;
      head.add(neck, skull);
      if (rnd(4) < 0.7) {
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.05, 28), hatMat);
        brim.position.y = 0.22;
        brim.scale.z = 0.85;
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.45, 20), hatMat);
        crown.position.y = 0.45;
        brim.castShadow = crown.castShadow = true;
        head.add(brim, crown);
      } else {
        const hair = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), hatMat);
        hair.position.y = 0.05;
        head.add(hair);
      }
      const arm = (side: number) => {
        const sh = new THREE.Group();
        sh.position.set(side * 0.72, 1.7, 0);
        const ua = capsule(0.16, 0.8, shirt);
        ua.position.y = -0.5;
        const elbow = new THREE.Group();
        elbow.position.y = -1.0;
        const fa = capsule(0.14, 0.75, shirt);
        fa.position.y = -0.45;
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), skin);
        hand.position.y = -0.95;
        elbow.add(fa, hand);
        sh.add(ua, elbow);
        upper.add(sh);
        return { sh, elbow };
      };
      const r = arm(1);
      const l = arm(-1);
      if (seated) {
        r.sh.rotation.x = 0.55;
        r.elbow.rotation.x = 1.0;
        l.sh.rotation.x = 0.5;
        l.elbow.rotation.x = 1.05;
      } else {
        r.sh.rotation.z = 0.1;
        l.sh.rotation.z = -0.1;
      }
      const p: Person = { root, upper, head, armR: r.sh, elbowR: r.elbow, armL: l.sh, ph: rnd(5) * 20, seated };
      people.push(p);
      return p;
    };

    const makeTable = (pos: THREE.Vector3, ti: number) => {
      const g = new THREE.Group();
      g.position.copy(pos);
      scene.add(g);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(TABLE_R, TABLE_R, 0.12, 128), feltMat);
      top.scale.x = OVAL;
      top.position.y = -0.06;
      top.receiveShadow = true;
      g.add(top);
      const rail = new THREE.Mesh(new THREE.TorusGeometry(TABLE_R + 0.1, 0.2, 20, 180), woodMat);
      rail.rotation.x = Math.PI / 2;
      rail.scale.set((OVAL * TABLE_R + 0.1) / (TABLE_R + 0.1), 1, 1);
      rail.receiveShadow = true;
      rail.castShadow = true;
      g.add(rail);
      const apron = new THREE.Mesh(new THREE.CylinderGeometry(TABLE_R, TABLE_R - 0.2, 0.5, 128, 1, true), woodMat);
      apron.scale.x = OVAL;
      apron.position.y = -0.33;
      g.add(apron);
      const leg = new THREE.Group();
      const foot = new THREE.Group();
      for (const lx of [-TABLE_R * 0.7, TABLE_R * 0.7]) {
        const l = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.7, 2.5, 24), woodMat);
        l.position.set(lx, -1.35, 0);
        l.castShadow = true;
        leg.add(l);
        const f = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.15, 32), woodMat);
        f.position.set(lx, -2.53, 0);
        foot.add(f);
      }
      g.add(leg, foot);
      // Zwei Hängelampen über der Längsachse, beide pendeln leicht
      const lampY = 4.4;
      const pivots: THREE.Group[] = [];
      let shade!: THREE.Mesh;
      for (const lx of [-TABLE_R * 0.65, TABLE_R * 0.65]) {
        const pivot = new THREE.Group();
        pivot.position.set(lx, 10, 0);
        g.add(pivot);
        pivots.push(pivot);
        const lamp = new THREE.Group();
        lamp.position.y = lampY - 10;
        pivot.add(lamp);
        shade = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.6, 48, 1, true), shadeMat);
        lamp.add(shade);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(24, 19, 12) }));
        bulb.position.y = -0.2;
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.14, 16), brassMat);
        cap.position.y = 0.34;
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 10 - lampY, 6), brassMat);
        cord.position.y = 0.4 + (10 - lampY) / 2;
        lamp.add(bulb, cap, cord);
        const spot = new THREE.SpotLight(0xffd9a0, 60, 16, Math.PI / 3.6, 0.65, 1.6);
        spot.position.set(0, -0.2, 0);
        spot.target.position.set(0, -6, 0);
        spot.castShadow = true;
        spot.shadow.mapSize.set(1024, 1024);
        spot.shadow.bias = -0.0005;
        spot.shadow.radius = 4;
        lamp.add(spot, spot.target);
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.8, 3.4, lampY - 0.2, 48, 1, true),
          new THREE.MeshBasicMaterial({ map: coneTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
        );
        beam.position.y = -(lampY - 0.2) / 2 - 0.2;
        lamp.add(beam);
      }
      // Sechs Plätze rund um das Oval; die beiden vorderen sieht man von hinten
      const chairs: THREE.Group[] = [];
      const seatsA = [Math.PI / 2, (3 * Math.PI) / 2, Math.PI - 0.5, Math.PI + 0.5, Math.PI / 2 - 0.75, (3 * Math.PI) / 2 + 0.75];
      seatsA.forEach((a, si) => {
        const ch = new THREE.Group();
        const seat = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.12, 1.0), chairMat);
        seat.position.y = -1.0;
        const back = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.32, 0.1), chairMat);
        back.position.set(0, 0.2, 0.47);
        for (let r = 0; r < 3; r++) {
          const slat = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.1, 0.06), woodMat);
          slat.position.set(-0.3 + r * 0.3, -0.4, 0.47);
          ch.add(slat);
        }
        ch.add(seat, back);
        for (const [lx, lz] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) {
          const l = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 1.55, 8), chairMat);
          l.position.set(lx, -1.8, lz);
          ch.add(l);
        }
        ch.scale.set(1.4, 1, 1.4);
        const ex = Math.sin(a) * (TABLE_R * OVAL + 1.1);
        const ez = Math.cos(a) * (TABLE_R + 1.1);
        // Blickrichtung zur Ellipsen-Normalen
        const rot = Math.atan2(Math.sin(a) / OVAL, Math.cos(a));
        ch.position.set(ex, 0, ez);
        ch.rotation.y = rot + (Math.random() - 0.5) * 0.2;
        ch.traverse((o) => (o.castShadow = true));
        g.add(ch);
        chairs.push(ch);
        // Ein Platz bleibt frei (deiner)
        if ((si + ti) % 6 !== 5) {
          const p = makePerson(true, ti * 10 + si);
          p.root.position.copy(ch.position);
          p.root.rotation.y = ch.rotation.y;
          g.add(p.root);
        }
      });
      return { g, shade, pivots, chairs, leg, foot };
    };

    const tables = TABLES.map((p, i) => makeTable(p, i));
    // Weitere Tische im Hintergrund – nur angedeutet, aber mit warmem Lampenlicht
    const glowMat = new THREE.SpriteMaterial({ map: dot, color: 0xffc070, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
    [[-7, -10], [8, -11.5], [24, -10], [40, -6.5], [56, -9], [-12, -1], [62, 0]].forEach(([x, z], bi) => {
      const tg = new THREE.Group();
      tg.position.set(x, 0, z);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.12, 40), feltMat);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.5, 2.5, 16), woodMat);
      leg.position.y = -1.35;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(24, 19, 12) }));
      bulb.position.y = 3.2;
      const glow = new THREE.Sprite(glowMat);
      glow.position.y = 3.2;
      glow.scale.setScalar(2.2);
      const pl = new THREE.PointLight(0xffc888, 18, 7, 1.6);
      pl.position.y = 2.8;
      tg.add(top, leg, bulb, glow, pl);
      scene.add(tg);
      // Zwei Gäste an jedem Hintergrundtisch
      for (let k = 0; k < 2; k++) {
        const a = k * Math.PI + 0.6 + bi;
        const p = makePerson(true, 100 + bi * 3 + k);
        p.root.position.set(Math.sin(a) * 2.6, 0, Math.cos(a) * 2.6);
        p.root.rotation.y = a;
        tg.add(p.root);
      }
    });
    // Stehende Gäste an der Bar und ein paar, die durch den Raum gehen
    for (let i = 0; i < 6; i++) {
      const p = makePerson(false, 200 + i);
      p.root.scale.setScalar(1.12);
      p.root.position.set(33 + i * 2.4 + Math.sin(i) * 0.4, 0, -11.2 + (i % 2) * 0.5);
      p.root.rotation.y = Math.PI + (i % 2 ? 0.6 : -0.5);
      scene.add(p.root);
    }
    [
      [new THREE.Vector3(-12, 0, -7.5), new THREE.Vector3(12, 0, -8.5)],
      [new THREE.Vector3(20, 0, -8), new THREE.Vector3(44, 0, -7.5)],
      [new THREE.Vector3(60, 0, -6.5), new THREE.Vector3(36, 0, -8)],
    ].forEach(([from, to], i) => {
      const p = makePerson(false, 300 + i);
      p.root.scale.setScalar(1.12);
      p.walk = { from, to, speed: 1.3 + i * 0.2 };
      scene.add(p.root);
    });
    // Schatten vorbeigehender Gäste auf dem Boden
    const shadowMat = new THREE.MeshBasicMaterial({ map: dot, color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false });
    const walkers = Array.from({ length: 6 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 3.2), shadowMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(-12 + Math.random() * 72, -2.58, -6 + Math.random() * 12);
      m.userData = { v: (i % 2 ? 1 : -1) * (0.8 + Math.random() * 0.6), ph: Math.random() * 6 };
      scene.add(m);
      return m;
    });

    // ---- Szene 1: Doppelkopf – Fächer mit Kreuz-Damen, Dulle, Fuchs, Karlchen + Stiche ----
    {
      const g = tables[0].g;
      const fan = ['QC.jpg', 'QC.jpg', 'TH.svg', 'AD.svg', 'JC.jpg'];
      fan.forEach((f, i) => {
        const a = (i - 2) * 0.22;
        const c = card(faceMat(f), Math.sin(a) * 1.1, 2.1 - Math.cos(a) * 1.1, -a, 0.012 * i);
        g.add(c);
      });
      // Gewonnene Stiche als versetzter Stapel, verdeckte Hände der anderen
      for (let i = 0; i < 4; i++) g.add(card(null, -1.35 + i * 0.03, -0.55 + i * 0.02, 0.3 + i * 0.15, 0.007 * i));
      [
        [0, -2.2, 0],
        [2.3, -0.2, Math.PI / 2],
        [-2.3, 0.35, -Math.PI / 2],
      ].forEach(([x, z, r]) => {
        for (let i = 0; i < 3; i++) g.add(card(null, x + Math.cos(r) * (i - 1) * 0.12, z - Math.sin(r) * (i - 1) * 0.12, r + (i - 1) * 0.12, 0.007 * i));
      });
      // Tischleben: Gläser, Aschenbecher mit Zigarre, Münzen, Block mit Punkteliste
      glass(g, 2.3, -1.3);
      glass(g, -2.4, -0.8);
      glass(g, 1.0, -2.4);
      ashtray(g, -1.9, 1.5);
      coins(g, 2.0, 1.2, 7);
      for (let i = 0; i < 10; i++) g.add(card(null, 1.2, -1.2, -0.6, i * 0.007));
    }
    // Lebendiger Stich: vier Karten fliegen nacheinander von den Plätzen in die Mitte, dann zum Gewinner
    const trickSets = [
      ['KS.jpg', 'AS.svg', '9S.svg', 'TS.svg'],
      ['QH.jpg', 'TH.svg', 'JD.jpg', 'QC.jpg'],
      ['AC.svg', '9C.svg', 'KC.jpg', 'TC.svg'],
    ];
    const seats = [new THREE.Vector3(0, 0, 1.9), new THREE.Vector3(-2.2, 0, 0.35), new THREE.Vector3(0, 0, -2.1), new THREE.Vector3(2.2, 0, -0.2)];
    const trick = seats.map((_, k) => {
      const c = card(faceMat(trickSets[0][k]), 0, 0, 0);
      tables[0].g.add(c);
      return c;
    });
    let trickRound = -1;
    const animTrick = (t: number) => {
      const T = 6.5;
      const round = Math.floor(t / T);
      const lt = t % T;
      if (round !== trickRound) {
        trickRound = round;
        trick.forEach((c, k) => ((c.material as THREE.Material[])[2] = faceMat(trickSets[round % trickSets.length][k])));
      }
      const winner = seats[round % 4];
      trick.forEach((c, k) => {
        const start = 0.3 + k * 0.75;
        const slot = new THREE.Vector3(0.25 * Math.sin(k * 1.9), 0, -0.2 + 0.2 * Math.cos(k * 1.3));
        if (lt < start) {
          c.visible = false;
          return;
        }
        c.visible = true;
        const fly = Math.min(1, (lt - start) / 0.45);
        const e = 1 - Math.pow(1 - fly, 3);
        const pos = seats[k].clone().lerp(slot, e);
        pos.y = 0.01 + k * 0.008 + Math.sin(fly * Math.PI) * 0.5;
        let rot = (k - 1.5) * 0.45 + (1 - e) * 1.5;
        if (lt > 4.6) {
          const sw = Math.min(1, (lt - 4.6) / 0.6);
          const se = sw * sw * (3 - 2 * sw);
          pos.lerp(winner.clone().multiplyScalar(0.75), se);
          pos.y = 0.01 + k * 0.008 + Math.sin(sw * Math.PI) * 0.15;
          rot *= 1 - se;
          if (sw >= 1) c.visible = false;
        }
        c.position.copy(pos);
        c.rotation.set(0, rot, 0);
      });
    };

    let holeCard!: THREE.Mesh;
    // ---- Szene 2: Blackjack – Geber zeigt König, eine verdeckt; Spieler hat Ass + König ----
    {
      const g = tables[1].g;
      g.add(card(faceMat('KS.jpg'), -0.36, -1.0, 0.05));
      holeCard = card(faceMat('9C.svg'), 0.3, -1.0, -0.08);
      holeCard.rotation.z = Math.PI;
      g.add(holeCard);
      g.add(card(faceMat('AH.svg'), -0.2, 0.6, -0.12));
      g.add(card(faceMat('KH.jpg'), 0.12, 0.72, 0.1, 0.01));
      g.add(card(faceMat('9D.svg'), 1.3, 0.25, 0.4));
      g.add(card(faceMat('TC.svg'), 1.55, 0.3, 0.55, 0.01));
      stack(g, -0.2, 1.4, 6, ['red', 'red', 'white']);
      stack(g, 0.3, 1.45, 4, ['black']);
      stack(g, 1.6, 0.95, 5, ['blue', 'white']);
      // Kartenschuh des Gebers
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.45, 1.0), woodMat);
      shoe.position.set(1.35, 0.22, -1.1);
      shoe.rotation.y = -0.4;
      shoe.castShadow = true;
      g.add(shoe);
      // Weitere Spieler am Halbkreis, Chip-Ablage des Gebers, Getränke
      g.add(card(faceMat('QD.jpg'), -1.9, 0.9, 0.5));
      g.add(card(faceMat('9H.svg'), -1.7, 1.05, 0.65, 0.01));
      stack(g, -2.1, 1.7, 7, ['green', 'white']);
      g.add(card(faceMat('JS.jpg'), 2.2, -0.2, -0.8));
      g.add(card(faceMat('AD.svg'), 2.4, 0.0, -0.65, 0.01));
      stack(g, 2.6, 0.9, 3, ['red']);
      for (let k = 0; k < 5; k++) stack(g, -1.3 + k * 0.45, -2.2, 12 - k, [(['red', 'black', 'white', 'blue', 'green'] as const)[k]]);
      glass(g, -2.6, -0.4);
      glass(g, 1.2, 2.1);
      ashtray(g, 2.3, -1.9);
    }

    const flyingChips: THREE.Mesh[] = [];
    let spinChip!: THREE.Mesh;
    // ---- Szene 3: Poker – Royal Flush in der Mitte, Chips, Dealer-Button ----
    {
      const g = tables[2].g;
      ['TS.svg', 'JS.jpg', 'QS.jpg', 'KS.jpg', 'AS.svg'].forEach((f, i) => g.add(card(faceMat(f), (i - 2) * 0.7, -0.15, 0)));
      // Zwei verdeckte Karten vor jedem Platz
      [
        [0, 1.4],
        [-1.6, 0.9],
        [1.6, 0.9],
        [0, -1.6],
      ].forEach(([x, z]) => {
        const r = Math.atan2(x, z);
        g.add(card(null, x - 0.12, z, r + 0.1));
        g.add(card(null, x + 0.12, z, r - 0.1, 0.007));
      });
      // Pot in der Mitte vorne, Stapel bei den Spielern
      stack(g, -0.5, 0.75, 7, ['black', 'red']);
      stack(g, -0.1, 0.85, 5, ['blue']);
      stack(g, 0.35, 0.7, 9, ['green', 'white']);
      stack(g, -1.8, 0.2, 10, ['red']);
      stack(g, 1.9, 0.1, 8, ['black', 'blue']);
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 40), [
        new THREE.MeshStandardMaterial({ color: 0xf4efe2 }),
        new THREE.MeshStandardMaterial({ map: canvasTex(paintButton()), roughness: 0.4 }),
        new THREE.MeshStandardMaterial({ color: 0xf4efe2 }),
      ]);
      btn.position.set(0.75, 0.03, 1.25);
      // Chips, die in den Pot geworfen werden
      for (let i = 0; i < 3; i++) {
        const c = new THREE.Mesh(chipGeo, chipMat[(['red', 'black', 'blue'] as const)[i]]);
        c.castShadow = true;
        g.add(c);
        flyingChips.push(c);
      }
      btn.castShadow = true;
      g.add(btn);
      glass(g, -2.5, 1.3);
      glass(g, 2.6, -0.9);
      glass(g, -1.0, -2.5);
      ashtray(g, 2.2, 1.9);
      coins(g, -2.3, -1.6, 6);
      stack(g, 0.9, -2.3, 11, ['white', 'red']);
      stack(g, 1.35, -2.25, 6, ['green']);
      // Ein Chip, der auf der Kante kreiselt (Idle: jemand spielt nervös herum)
      spinChip = new THREE.Mesh(chipGeo, chipMat.red);
      spinChip.castShadow = true;
      g.add(spinChip);
    }

    // ---- Szene 4: Quiz-Poker – Fragekarten, Chips, Notizblock und Stift ----
    const questionMats: THREE.MeshStandardMaterial[] = [];
    let quizCard!: THREE.Mesh;
    let hourglass!: { g: THREE.Group; sand: THREE.Mesh };
    let answerMat!: THREE.MeshStandardMaterial;
    {
      const g = tables[3].g;
      const qs = ['Wie hoch ist der Kölner Dom in Metern?', 'Wie viele Knochen hat ein Mensch?', 'In welchem Jahr fiel die Mauer?'];
      qs.forEach((q, i) => {
        const mat = new THREE.MeshStandardMaterial({ map: canvasTex(paintQuestion(q, i + 1)), roughness: 0.6 });
        questionMats.push(mat);
        const qc = card(mat, -0.75 + i * 0.75, -0.35 + Math.abs(i - 1) * 0.12, (i - 1) * 0.18, 0.006 * i);
        if (i === 0) {
          // Erste Frage wird aufgedeckt: Rückseite trägt die Antwort
          answerMat = new THREE.MeshStandardMaterial({ map: canvasTex(paintAnswer('157 m')), roughness: 0.6 });
          (qc.material as THREE.Material[])[3] = answerMat;
          quizCard = qc;
        }
        g.add(qc);
      });
      // Stapel weiterer Fragen
      for (let i = 0; i < 8; i++) g.add(card(null, -1.6, -1.05, 0.5, i * 0.007));
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 1.2), [
        edgeMat,
        edgeMat,
        new THREE.MeshStandardMaterial({ map: canvasTex(paintNotepad()), roughness: 0.8 }),
        edgeMat,
        edgeMat,
        edgeMat,
      ]);
      pad.position.set(1.3, 0.03, 0.75);
      pad.rotation.y = -0.35;
      pad.castShadow = true;
      g.add(pad);
      const pencil = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 6), new THREE.MeshStandardMaterial({ color: 0xd9a52a, roughness: 0.5 }));
      pencil.rotation.set(Math.PI / 2, 0, 0.9);
      pencil.position.set(1.0, 0.07, 1.25);
      pencil.castShadow = true;
      g.add(pencil);
      stack(g, -0.4, 1.0, 6, ['red', 'white']);
      stack(g, 0.1, 1.15, 4, ['blue']);
      stack(g, -1.7, 0.6, 7, ['black', 'green']);
      glass(g, -2.4, -0.3);
      glass(g, 2.5, -1.4);
      ashtray(g, -1.2, 2.0);
      // Eine Sanduhr für die Antwortzeit
      const hg = new THREE.Group();
      const capA = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 20), woodMat);
      const capB = capA.clone();
      capB.position.y = 0.9;
      const bulbA = new THREE.Mesh(new THREE.SphereGeometry(0.25, 20, 14), glassMat);
      bulbA.scale.y = 1.4;
      bulbA.position.y = 0.25;
      const bulbB = bulbA.clone();
      bulbB.position.y = 0.65;
      const sand = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.25, 20), new THREE.MeshStandardMaterial({ color: 0xd9b46a }));
      sand.position.y = 0.16;
      hg.add(capA, capB, bulbA, bulbB, sand);
      hg.position.set(1.9, 0.03, -1.9);
      hg.traverse((o) => (o.castShadow = true));
      g.add(hg);
      hourglass = { g: hg, sand };
    }
    // Schrift erst nach dem Laden in die Fragekarten malen
    void fontsReady.then(() => {
      const qs = ['Wie hoch ist der Kölner Dom in Metern?', 'Wie viele Knochen hat ein Mensch?', 'In welchem Jahr fiel die Mauer?'];
      questionMats.forEach((m, i) => {
        m.map?.dispose();
        m.map = canvasTex(paintQuestion(qs[i], i + 1));
        m.needsUpdate = true;
      });
      answerMat.map?.dispose();
      answerMat.map = canvasTex(paintAnswer('157 m'));
      answerMat.needsUpdate = true;
    });

    // ---- Atmosphäre: Staub in den Lichtkegeln, Rauch im Raum ----
    const DUST = 900;
    const dustPos = new Float32Array(DUST * 3);
    const dustSeed = Array.from({ length: DUST }, (_, i) => ({ t: i % 4, r: Math.sqrt(Math.random()) * 2.4, a: Math.random() * Math.PI * 2, y: Math.random() * 3.6, s: 0.04 + Math.random() * 0.12 }));
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    scene.add(new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: dot, color: 0xfff0d0, size: 0.05, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })));
    const smokeTex = new THREE.CanvasTexture(paintSmoke(256));
    const smokes = Array.from({ length: 14 }, () => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(12, 5),
        new THREE.MeshBasicMaterial({ map: smokeTex, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xc9b088 }),
      );
      m.position.set(-10 + Math.random() * 70, 0.5 + Math.random() * 3, -10 + Math.random() * 10);
      m.userData = { v: (Math.random() < 0.5 ? -1 : 1) * (0.1 + Math.random() * 0.2) };
      scene.add(m);
      return m;
    });

    let mx = 0;
    let my = 0;
    const onMove = (e: PointerEvent) => {
      mx = (e.clientX / window.innerWidth) * 2 - 1;
      my = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onMove);
    // ---- Idle-Leben: Zigarrenrauch, Deckenventilatoren ----
    const puffTex = new THREE.CanvasTexture(paintSoftDot(64));
    const puffs = smokeSources.flatMap((src, si) =>
      Array.from({ length: 18 }, (_, k) => {
        const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: 0xd8d0c4, transparent: true, opacity: 0, depthWrite: false }));
        m.userData = { src, off: k / 18, seed: si * 7 + k };
        scene.add(m);
        return m;
      }),
    );
    const fanMat = new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.5 });
    const fans = [8, 24, 40].map((x, i) => {
      const fan = new THREE.Group();
      fan.position.set(x, 8.2, -1.5 - (i % 2) * 1.5);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 16), brassMat);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2, 8), brassMat);
      rod.position.y = 1.1;
      fan.add(hub, rod);
      for (let b = 0; b < 4; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.04, 0.4), fanMat);
        blade.position.x = 1.25;
        const arm = new THREE.Group();
        arm.rotation.y = (b / 4) * Math.PI * 2;
        blade.rotation.x = 0.15;
        arm.add(blade);
        fan.add(arm);
      }
      fan.traverse((o) => (o.castShadow = true));
      scene.add(fan);
      return fan;
    });

    // ---- Echte Assets, falls vorhanden (sonst bleiben die Platzhalter) ----
    const gltf = new GLTFLoader();
    const tryModel = (name: string) => gltf.loadAsync(MODEL(name)).then((r) => r.scene).catch(() => null);
    void new HDRLoader()
      .loadAsync(`${LAB}env.hdr`)
      .then((tex) => {
        tex.mapping = THREE.EquirectangularReflectionMapping;
        scene.environment = tex;
        scene.environmentIntensity = 0.35;
      })
      .catch(() => undefined);
    void tryModel('WoodenChair_01').then(async (m) => {
      const chair = m ?? (await tryModel('painted_wooden_chair_02'));
      if (!chair) return;
      chair.traverse((o) => ((o.castShadow = true), (o.receiveShadow = true)));
      fitHeight(chair, 3.3);
      tables.forEach(({ chairs }) =>
        chairs.forEach((ch) => {
          const c = chair.clone();
          c.position.y -= 2.6;
          c.rotation.y = Math.PI;
          ch.clear();
          ch.add(c);
        }),
      );
    });
    void tryModel('lantern_chandelier_01').then((m) => {
      if (!m) return;
      fitHeight(m, 1.6);
      tables.forEach(({ pivots }) =>
        pivots.forEach((pv) => {
          const lamp = pv.children[0];
          const c = m.clone();
          c.position.y = -0.9;
          lamp.children.forEach((o) => o instanceof THREE.Mesh && o.geometry.type === 'ConeGeometry' && (o.visible = false));
          lamp.add(c);
        }),
      );
    });
    void tryModel('round_wooden_table_01').then((m) => {
      if (!m) return;
      // Nur der Fuß: die Tischplatte bleibt unser Filz
      fitHeight(m, 2.5);
      const box = new THREE.Box3().setFromObject(m);
      const w = box.getSize(new THREE.Vector3()).x;
      tables.forEach(({ g, leg, foot }) => {
        const c = m.clone();
        c.scale.multiplyScalar(Math.min(1, (TABLE_R * 1.6) / w));
        c.position.y = -2.6;
        leg.visible = foot.visible = false;
        g.add(c);
      });
    });
    void Promise.all([tryModel('wine_barrel_01'), tryModel('wooden_barrels_01'), tryModel('wine_bottles_01')]).then(([barrel, barrels, bottles]) => {
      if (barrel) {
        fitHeight(barrel, 2.6);
        [[30, -12.5], [31.8, -12.8], [52, -11], [-8, -13]].forEach(([x, z], i) => {
          const c = barrel.clone();
          c.position.set(x, c.position.y - 2.6, z);
          c.rotation.y = i * 1.3;
          scene.add(c);
        });
      }
      if (barrels) {
        fitHeight(barrels, 2.8);
        barrels.position.set(-10, barrels.position.y - 2.6, -6);
        scene.add(barrels);
      }
      if (bottles) {
        fitHeight(bottles, 1.0);
        [33, 36, 39, 42, 45, 48].forEach((x) => {
          const c = bottles.clone();
          c.position.set(x, c.position.y - 0.4, -13);
          scene.add(c);
        });
      }
    });
    // Animierte Gäste (Quaternius, CC0): zwei Figuren + Animationsbibliothek mit gleichem Skelett.
    // Sie ersetzen die Platzhalter-Figuren; die Platzhalter-Wurzel bleibt (für Position und Laufwege).
    const mixers: THREE.AnimationMixer[] = [];
    const Q = `${LAB}models/quaternius/`;
    void Promise.all([gltf.loadAsync(`${Q}Superhero_Male_FullBody.gltf`), gltf.loadAsync(`${Q}Superhero_Female_FullBody.gltf`), gltf.loadAsync(`${Q}animations.glb`)])
      .then(([male, female, anim]) => {
        const clip = (name: string) => anim.animations.find((c) => c.name === name)!;
        const bodies = [male.scene, female.scene];
        bodies.forEach((b) => fitHeight(b, 5.5));
        people.forEach((p, idx) => {
          const seed = Math.floor(p.ph * 1000);
          const guest = SkeletonUtils.clone(bodies[seed % 2]);
          guest.traverse((o) => {
            o.castShadow = true;
            o.frustumCulled = false;
          });
          // Kleidung anziehen (je Gast eigene Farben)
          const body = bodies[seed % 2];
          const bb = new THREE.Box3();
          guest.traverse((o) => {
            if (!(o instanceof THREE.SkinnedMesh)) return;
            const mt = o.material as THREE.MeshStandardMaterial;
            if (!/Superhero/i.test(mt.name)) return;
            o.geometry.computeBoundingBox();
            bb.copy(o.geometry.boundingBox!);
            o.material = dress(mt, bb.max.y, bb.max.x, seed + idx);
          });
          void body;
          // Modell schaut nach +z, unsere Figuren nach -z
          guest.rotation.y = Math.PI;
          guest.position.y = -2.6;
          p.root.children.forEach((c) => (c.visible = false));
          p.root.add(guest);
          // Hut auf den Kopf-Knochen (die meisten tragen einen)
          const headBone = guest.getObjectByName('Head');
          if (headBone && seed % 10 < 9) {
            guest.updateMatrixWorld(true);
            const ws = headBone.getWorldScale(new THREE.Vector3());
            const rs = p.root.getWorldScale(new THREE.Vector3());
            const hat = new THREE.Group();
            const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.04, 28), hatMat);
            brim.scale.z = 0.85;
            const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.33, 0.4, 20), hatMat);
            crown.position.y = 0.2;
            const band = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.08, 20), new THREE.MeshStandardMaterial({ color: 0x1a120c }));
            band.position.y = 0.05;
            brim.castShadow = crown.castShadow = true;
            hat.add(brim, crown, band);
            hat.scale.setScalar(rs.x / ws.x);
            hat.position.y = (0.42 * rs.x) / ws.y;
            headBone.add(hat);
          }
          const mixer = new THREE.AnimationMixer(guest);
          const c = p.walk ? clip('Walk_Loop') : p.seated ? clip(seed % 3 === 0 ? 'Sitting_Talking_Loop' : 'Sitting_Idle_Loop') : clip(seed % 2 ? 'Idle_Talking_Loop' : 'Idle_Loop');
          const a = mixer.clipAction(c);
          a.time = ((idx * 0.37) % 1) * c.duration;
          a.timeScale = 0.9 + (seed % 5) * 0.05;
          a.play();
          mixers.push(mixer);
          p.real = true;
        });
      })
      .catch((e) => console.warn('Figuren nicht geladen', e));

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.6, 6);
    composer.addPass(bloom);
    const tiltH = new ShaderPass(TiltShift);
    const tiltV = new ShaderPass(TiltShift);
    composer.addPass(tiltH);
    composer.addPass(tiltV);
    composer.addPass(new OutputPass());
    let portrait = false;
    const resize = () => {
      renderer.setSize(el.clientWidth, el.clientHeight);
      composer.setSize(el.clientWidth, el.clientHeight);
      tiltH.uniforms.delta.value.set(1 / el.clientWidth, 0);
      tiltV.uniforms.delta.value.set(0, 1 / el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      portrait = camera.aspect < 1;
      camera.fov = portrait ? 70 : 48;
      // Bildausschnitt nach oben schieben, damit der Tisch über dem Titel liegt
      camera.setViewOffset(el.clientWidth, el.clientHeight, 0, el.clientHeight * 0.14, el.clientWidth, el.clientHeight);
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);

    // Kamera: fliegt im Bogen zum nächsten Tisch, schaut leicht schräg von vorn auf die Szene
    const camPos = new THREE.Vector3(-4, 6, 12);
    const look = new THREE.Vector3(0, 0, 0);
    const want = new THREE.Vector3();
    const wantLook = new THREE.Vector3();
    let raf = 0;
    let last = performance.now();
    const clock = new THREE.Clock();
    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = clock.getElapsedTime();
      const tp = TABLES[activeRef.current];
      wantLook.set(tp.x, 0.6, tp.z - 2.2);
      want.set(tp.x + mx * 1.4 + Math.sin(t * 0.15) * 0.8, (portrait ? 10 : 7.2) - my * 0.6, tp.z + (portrait ? 17 : 13.5));
      const dist = camPos.distanceTo(want);
      // bildratenunabhängig weich hinterher, im Bogen etwas höher
      const k = 1 - Math.exp(-dt * 1.6);
      camPos.lerp(want, k);
      camPos.y += Math.min(dist, 8) * k * 0.35;
      look.lerp(wantLook, 1 - Math.exp(-dt * 2.2));
      camera.position.copy(camPos);
      camera.lookAt(look);

      // Lampen pendeln minimal
      tables.forEach(({ pivots }, i) =>
        pivots.forEach((pv, k) => {
          pv.rotation.z = Math.sin(t * 0.7 + i * 1.3 + k * 2) * 0.02;
          pv.rotation.x = Math.sin(t * 0.53 + i * 2.1 + k) * 0.013;
        }),
      );
      // Gäste: atmen, schauen sich um, trinken ab und zu, Stehende wippen oder gehen
      people.forEach((p) => {
        const tt = t + p.ph;
        if (p.real) {
          if (p.walk) {
            const w = p.walk;
            const f = ((tt * w.speed) / w.from.distanceTo(w.to)) % 2;
            const dir = f < 1 ? 1 : -1;
            p.root.position.lerpVectors(w.from, w.to, f < 1 ? f : 2 - f);
            p.root.rotation.y = Math.atan2(-(w.to.x - w.from.x) * dir, -(w.to.z - w.from.z) * dir);
          }
          return;
        }
        p.upper.scale.y = 1 + Math.sin(tt * 1.7) * 0.012;
        p.head.rotation.y = Math.sin(tt * 0.31) * 0.55 + Math.sin(tt * 0.83) * 0.12;
        p.head.rotation.x = Math.sin(tt * 0.47) * 0.08 + (p.seated ? 0.12 : 0);
        if (p.seated) {
          p.upper.rotation.x = -0.14 + Math.sin(tt * 0.4) * 0.05;
          p.upper.rotation.z = Math.sin(tt * 0.27) * 0.04;
          // Alle ~14 s ein Schluck: rechter Arm hebt sich zum Kopf
          const c = tt % 14;
          const up = c < 1 ? 0 : c < 1.8 ? (c - 1) / 0.8 : c < 3.2 ? 1 : c < 4 ? 1 - (c - 3.2) / 0.8 : 0;
          const e = up * up * (3 - 2 * up);
          p.armR.rotation.x = 0.55 + e * 0.9;
          p.elbowR.rotation.x = 1.0 + e * 1.3;
          p.head.rotation.x -= e * 0.25;
          p.armL.rotation.x = 0.5 + Math.sin(tt * 0.9) * 0.05;
        } else if (p.walk) {
          const w = p.walk;
          const len = w.from.distanceTo(w.to);
          const f = ((tt * w.speed) / len) % 2;
          const k = f < 1 ? f : 2 - f;
          p.root.position.lerpVectors(w.from, w.to, k);
          p.root.rotation.y = Math.atan2(-(w.to.x - w.from.x) * (f < 1 ? 1 : -1), -(w.to.z - w.from.z) * (f < 1 ? 1 : -1));
          p.root.position.y = w.from.y + Math.abs(Math.sin(tt * 5)) * 0.08;
          p.armR.rotation.x = Math.sin(tt * 5) * 0.4;
          p.armL.rotation.x = -Math.sin(tt * 5) * 0.4;
        } else {
          p.root.rotation.z = Math.sin(tt * 0.6) * 0.02;
          p.upper.rotation.x = Math.sin(tt * 0.35) * 0.04;
          const c = tt % 11;
          const up = c < 1 ? 0 : c < 1.7 ? (c - 1) / 0.7 : c < 3 ? 1 : c < 3.7 ? 1 - (c - 3) / 0.7 : 0;
          const e = up * up * (3 - 2 * up);
          p.armR.rotation.x = e * 1.4;
          p.elbowR.rotation.x = e * 1.6;
        }
      });

      dustSeed.forEach((d, i) => {
        d.y += d.s * dt;
        if (d.y > 3.5) d.y = 0;
        const a = d.a + t * 0.05;
        const rr = d.r * (0.3 + (3.5 - d.y) / 4.5);
        const p = TABLES[d.t];
        dustPos[i * 3] = p.x + Math.cos(a) * rr;
        dustPos[i * 3 + 1] = d.y;
        dustPos[i * 3 + 2] = p.z + Math.sin(a) * rr;
      });
      dustGeo.attributes.position.needsUpdate = true;
      smokes.forEach((m) => {
        m.position.x += m.userData.v * dt;
        if (m.position.x > 60) m.position.x = -10;
        if (m.position.x < -10) m.position.x = 60;
        m.lookAt(camera.position);
      });
      // Leben auf den Tischen
      animTrick(t);
      {
        // Geber deckt seine verdeckte Karte auf und wieder zu
        const lt = t % 7;
        const up = lt < 3 ? 0 : lt < 3.6 ? (lt - 3) / 0.6 : lt < 6.2 ? 1 : lt < 6.8 ? 1 - (lt - 6.2) / 0.6 : 0;
        const e = up * up * (3 - 2 * up);
        holeCard.rotation.z = Math.PI * (1 - e);
        holeCard.position.y = 0.01 + Math.sin(e * Math.PI) * 0.35;
      }
      flyingChips.forEach((c, i) => {
        const from = [new THREE.Vector3(-1.8, 0.55, 0.2), new THREE.Vector3(1.9, 0.45, 0.1), new THREE.Vector3(0, 0.3, 1.6)][i];
        const to = new THREE.Vector3(-0.1 + i * 0.12, 0.3 + i * 0.05, 0.6);
        const lt = (t + i * 1.4) % 4.2;
        const f = Math.min(1, lt / 0.7);
        c.visible = lt < 1.4;
        c.position.copy(from).lerp(to, f);
        c.position.y += Math.sin(f * Math.PI) * 0.6;
        c.rotation.set(f * 9, 0, f * 4);
      });
      {
        const lt = t % 8;
        const up = lt < 2 ? 0 : lt < 2.7 ? (lt - 2) / 0.7 : lt < 6 ? 1 : lt < 6.7 ? 1 - (lt - 6) / 0.7 : 0;
        const e = up * up * (3 - 2 * up);
        quizCard.rotation.z = Math.PI * e;
        quizCard.position.y = 0.01 + Math.sin(e * Math.PI) * 0.4;
      }
      walkers.forEach((m) => {
        m.position.x += m.userData.v * dt;
        if (m.position.x > 62) m.position.x = -12;
        if (m.position.x < -12) m.position.x = 62;
        m.rotation.z = Math.sin(t * 2 + m.userData.ph) * 0.05;
      });
      rays.forEach((r, i) => ((r.material as THREE.MeshBasicMaterial).opacity = 0.75 + Math.sin(t * 0.3 + i) * 0.25));
      // Zigarrenrauch steigt in Schwaden auf
      puffs.forEach((p) => {
        const { src, off, seed } = p.userData as { src: THREE.Vector3; off: number; seed: number };
        const life = (t * 0.18 + off) % 1;
        const m = p.material as THREE.SpriteMaterial;
        p.position.set(src.x + Math.sin(life * 6 + seed) * 0.25 * life + life * 0.6, src.y + life * 3.2, src.z + Math.cos(life * 5 + seed) * 0.2 * life);
        p.scale.setScalar(0.15 + life * 1.3);
        m.opacity = Math.sin(life * Math.PI) * 0.22;
      });
      embers.forEach((e, i) => ((e.material as THREE.MeshBasicMaterial).color.setRGB(7 + Math.sin(t * 3 + i) * 3, 2 + Math.sin(t * 3 + i), 0.5)));
      fans.forEach((f, i) => (f.rotation.y = t * (0.9 + i * 0.15)));
      // Kreiselnder Chip: rollt auf der Kante aus, liegt kurz, startet neu
      {
        const lt = t % 6;
        const spin = Math.max(0, 1 - lt / 4.5);
        spinChip.position.set(-1.9, 0.2 * spin + 0.025, -0.6);
        spinChip.rotation.order = 'YXZ';
        spinChip.rotation.set((Math.PI / 2) * Math.min(1, spin * 1.6), t * 12 * spin, 0);
      }
      // Sanduhr: Sand rinnt, alle 9 s wird sie umgedreht
      {
        const lt = t % 9;
        const flip = lt > 8.2 ? (lt - 8.2) / 0.8 : 0;
        hourglass.g.rotation.z = flip * Math.PI;
        hourglass.g.position.y = 0.03 + Math.sin(flip * Math.PI) * 0.6;
        const k = Math.min(1, lt / 8);
        hourglass.sand.scale.set(0.4 + k * 0.6, 0.4 + k * 0.6, 0.4 + k * 0.6);
      }
      mixers.forEach((m) => m.update(dt));
      composer.render();
      raf = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('resize', resize);
      composer.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, []);

  const go = (d: number) => setActive((a) => (a + d + 4) % 4);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    let lock = 0;
    const onWheel = (e: WheelEvent) => {
      if (Date.now() < lock) return;
      lock = Date.now() + 900;
      go(e.deltaY > 0 || e.deltaX > 0 ? 1 : -1);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('wheel', onWheel);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('wheel', onWheel);
    };
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-black text-[#f3ead6] select-none">
      <div ref={host} className="absolute inset-0" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(0,0,0,0.8)_100%)]" />

      <header className="absolute inset-x-0 top-0 flex items-center justify-between px-10 py-7">
        <span className="text-3xl tracking-[0.08em]" style={{ fontFamily: '"Cormorant Garamond", serif', fontWeight: 600 }}>
          {BRAND}
        </span>
        <nav className="tag hidden gap-8 text-[10px] tracking-[0.3em] text-[#e3c27a]/70 sm:flex">
          {MODES.map((m, i) => (
            <button key={m.key} onClick={() => setActive(i)} className={i === active ? 'text-[#f3dfa2]' : 'hover:text-[#f3dfa2]'}>
              {m.title.toUpperCase()}
            </button>
          ))}
        </nav>
      </header>

      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 px-6 pb-10 text-center">
        <AnimatePresence mode="wait">
          <motion.div key={mode.key} initial={{ opacity: 0, y: 16, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -10, filter: 'blur(6px)' }} transition={{ duration: 0.5 }} className="flex flex-col items-center gap-2">
            <span className="tag flex items-center gap-3 text-[10px] tracking-[0.35em]" style={{ color: jewel }}>
              <span className="h-px w-10" style={{ background: `linear-gradient(90deg, transparent, ${GOLD})` }} />
              TISCH {active + 1} · {mode.players.toUpperCase()}
              <span className="h-px w-10" style={{ background: `linear-gradient(90deg, ${GOLD}, transparent)` }} />
            </span>
            <h1
              className="bg-clip-text text-6xl leading-none text-transparent sm:text-8xl"
              style={{ fontFamily: '"Cormorant Garamond", serif', fontWeight: 500, fontStyle: 'italic', backgroundImage: 'linear-gradient(180deg, #fbf1d3 0%, #e3c27a 45%, #9c7a35 100%)' }}
            >
              {mode.title}
            </h1>
          </motion.div>
        </AnimatePresence>
        <div className="mt-2 flex items-center gap-5">
          <button className="grid size-11 place-items-center rounded-full text-[#e3c27a] ring-1 ring-[#e3c27a]/40 transition hover:bg-[#e3c27a]/10" onClick={() => go(-1)} aria-label="Vorheriger Tisch">
            <ArrowLeft className="size-4" />
          </button>
          <button
            className="tag rounded-full px-9 py-3.5 text-[11px] tracking-[0.3em] text-[#1a1408] transition hover:scale-[1.03]"
            style={{ background: 'linear-gradient(180deg, #f6e3a8, #c9a24f)', boxShadow: '0 0 0 1px rgba(255,240,200,0.5) inset, 0 10px 40px rgba(201,162,79,0.35)' }}
            onClick={() => mode.live && navigate('/')}
          >
            {mode.live ? 'PLATZ NEHMEN' : 'BALD VERFÜGBAR'}
          </button>
          <button className="grid size-11 place-items-center rounded-full text-[#e3c27a] ring-1 ring-[#e3c27a]/40 transition hover:bg-[#e3c27a]/10" onClick={() => go(1)} aria-label="Nächster Tisch">
            <ArrowRight className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
