import type { Card } from '@engine';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as THREE from 'three';
import { renderCardCanvas } from '../../lib/cardImages';
import { BRAND, fontsReady, MODES, type Mode, paintModeCard } from './modes';

// Entwurf 2 „Der Tisch“: ein Samttisch unter einem Spotlicht, an jeder Seite eine Station.
// Fährt man über eine Station, fährt die Kamera hin und die Karten fächern sich auf.

const FANS: Record<Mode['key'], (Card | 'mode')[]> = {
  doppelkopf: ['H-10-0', 'C-Q-0', 'S-Q-0', 'D-A-0', 'C-J-0'],
  blackjack: ['H-A-0', 'S-K-0', 'mode'],
  poker: ['H-10-0', 'H-J-0', 'H-Q-0', 'H-K-0', 'H-A-0'],
  quizpoker: ['mode', 'mode', 'mode'],
  kingscup: ['S-K-0', 'H-K-0', 'mode'],
};
// Stationen: unten, links, oben, rechts
const SPOTS = [
  new THREE.Vector3(0, 0, 2.6),
  new THREE.Vector3(-4.2, 0, 0),
  new THREE.Vector3(0, 0, -2.6),
  new THREE.Vector3(4.2, 0, 0),
];

export function TableLab() {
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<(HTMLButtonElement | null)[]>([]);
  const hoverRef = useRef<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const navigate = useNavigate();
  hoverRef.current = hover;

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x030403);
    scene.fog = new THREE.Fog(0x030403, 12, 26);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    const camHome = new THREE.Vector3(0, 8.5, 11.5);
    camera.position.copy(camHome);
    const look = new THREE.Vector3(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xfff2d6, 0.12));
    // Das Spotlicht über dem Tisch
    const spot = new THREE.SpotLight(0xfff0d0, 900, 30, Math.PI / 5.2, 0.45, 1.6);
    spot.position.set(0, 12, 0);
    spot.castShadow = true;
    spot.shadow.mapSize.set(2048, 2048);
    scene.add(spot, spot.target);

    // Lichtkegel (sichtbarer Staub im Licht)
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(6.5, 12, 48, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffe7b0, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    cone.position.y = 6;
    scene.add(cone);

    // Tisch: Filz und Holzrand, oval
    const felt = new THREE.Mesh(
      new THREE.CircleGeometry(1, 96),
      new THREE.MeshStandardMaterial({ color: 0x0f4a32, roughness: 0.95 }),
    );
    felt.scale.set(6.2, 3.9, 1);
    felt.rotation.x = -Math.PI / 2;
    felt.receiveShadow = true;
    scene.add(felt);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.06, 24, 128),
      new THREE.MeshStandardMaterial({ color: 0x3a1f10, roughness: 0.45, metalness: 0.2 }),
    );
    rim.scale.set(6.25, 3.95, 3);
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.05;
    rim.castShadow = true;
    scene.add(rim);
    // Goldene Zierlinie auf dem Filz
    const line = new THREE.Mesh(
      new THREE.RingGeometry(0.985, 0.992, 128),
      new THREE.MeshBasicMaterial({ color: 0xd9b45a, transparent: true, opacity: 0.35 }),
    );
    line.scale.set(5.4, 3.2, 1);
    line.rotation.x = -Math.PI / 2;
    line.position.y = 0.006;
    scene.add(line);

    // Chips (für Blackjack und Poker)
    const chipColors = [0xe2534a, 0x1e3a8a, 0xf5f5f5, 0x111111, 0xd9b45a];
    const chips = new THREE.Group();
    scene.add(chips);
    const chipGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.07, 40);
    [
      [SPOTS[1], 6],
      [SPOTS[3], 9],
    ].forEach(([p, n], k) => {
      for (let i = 0; i < (n as number); i++) {
        const chip = new THREE.Mesh(chipGeo, new THREE.MeshStandardMaterial({ color: chipColors[(i + k) % chipColors.length], roughness: 0.4, metalness: 0.1 }));
        const base = p as THREE.Vector3;
        chip.position.set(base.x * 0.82 + (k ? -0.9 : 0.9), 0.04 + i * 0.075, base.z + 1.0);
        chip.rotation.y = i * 0.7;
        chip.castShadow = true;
        chips.add(chip);
      }
    });

    // Fächer je Station
    const stations: { group: THREE.Group; cards: THREE.Mesh[] }[] = [];
    const cardGeo = new THREE.PlaneGeometry(1.0, 1.5);
    MODES.forEach((m, si) => {
      const group = new THREE.Group();
      group.position.copy(SPOTS[si]);
      // Zur Tischmitte drehen
      group.rotation.y = Math.atan2(SPOTS[si].x, SPOTS[si].z);
      scene.add(group);
      const list: THREE.Mesh[] = [];
      FANS[m.key].forEach((c, i) => {
        const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, side: THREE.DoubleSide, transparent: true });
        const mesh = new THREE.Mesh(cardGeo, mat);
        mesh.castShadow = true;
        mesh.userData = { i, n: FANS[m.key].length };
        group.add(mesh);
        list.push(mesh);
        const load = c === 'mode' ? fontsReady.then(() => paintModeCard(m, 384)) : renderCardCanvas(c, 384);
        void load.then((cv) => {
          const tex = new THREE.CanvasTexture(cv);
          tex.colorSpace = THREE.SRGBColorSpace;
          mat.map = tex;
          mat.needsUpdate = true;
        });
      });
      stations.push({ group, cards: list });
    });

    let mx = 0;
    let my = 0;
    const onMove = (e: PointerEvent) => {
      mx = (e.clientX / window.innerWidth) * 2 - 1;
      my = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onMove);
    const resize = () => {
      renderer.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.fov = camera.aspect < 1 ? 62 : 40;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);

    const v = new THREE.Vector3();
    const camTarget = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    let raf = 0;
    const clock = new THREE.Clock();
    const tick = () => {
      const t = clock.getElapsedTime();
      const h = hoverRef.current;
      // Kamera: über dem Tisch, bei Hover zur Station
      if (h === null) {
        camTarget.set(camHome.x + mx * 0.8, camHome.y - my * 0.4, camHome.z);
        lookTarget.set(0, 0, 0);
      } else {
        const s = SPOTS[h];
        camTarget.set(s.x * 1.5 + mx * 0.3, 4.2, s.z * 1.5 + (s.z === 0 ? 3.5 : Math.sign(s.z) * 2.6));
        lookTarget.set(s.x * 0.9, 0.4, s.z * 0.9);
      }
      camera.position.lerp(camTarget, 0.05);
      look.lerp(lookTarget, 0.06);
      camera.lookAt(look);
      spot.target.position.lerp(h === null ? v.set(0, 0, 0) : SPOTS[h], 0.06);
      // Fächer: liegen flach, stellen sich bei Hover auf und spreizen sich
      stations.forEach((st, si) => {
        const on = h === si;
        st.cards.forEach((c) => {
          const { i, n } = c.userData as { i: number; n: number };
          const k = i - (n - 1) / 2;
          const spread = on ? 0.42 : 0.12;
          const tx = k * (on ? 0.55 : 0.18);
          const ty = on ? 0.9 + Math.sin(t * 2 + i) * 0.03 : 0.012 + i * 0.004;
          const tz = on ? -Math.abs(k) * 0.08 : 0;
          c.position.x += (tx - c.position.x) * 0.12;
          c.position.y += (ty - c.position.y) * 0.12;
          c.position.z += (tz - c.position.z) * 0.12;
          const rx = on ? -0.25 : -Math.PI / 2;
          c.rotation.x += (rx - c.rotation.x) * 0.12;
          c.rotation.z += ((on ? -k * spread * 0.5 : -k * spread) - c.rotation.z) * 0.12;
        });
      });
      // Beschriftungen über den Stationen platzieren
      SPOTS.forEach((s, i) => {
        const b = labels.current[i];
        if (!b) return;
        v.copy(s).setY(1.9).project(camera);
        b.style.transform = `translate(-50%, -50%) translate(${((v.x + 1) / 2) * el.clientWidth}px, ${((1 - v.y) / 2) * el.clientHeight}px)`;
      });
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('resize', resize);
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, []);

  const m = hover === null ? null : MODES[hover];
  return (
    <div className="relative h-full w-full overflow-hidden bg-black text-white">
      <div ref={host} className="absolute inset-0" />
      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between px-8 py-6">
        <div>
          <span className="display block text-3xl tracking-wide">{BRAND}</span>
          <span className="tag text-[11px] text-white/45">Das Hinterzimmer für Kartenspiele</span>
        </div>
      </header>
      <div className={`pointer-events-none absolute inset-x-0 top-[5%] text-center transition-opacity duration-500 ${hover === null ? 'opacity-100' : 'opacity-0'}`}>
        <h1 className="display text-6xl text-white/90 drop-shadow-[0_4px_30px_rgba(0,0,0,0.9)] sm:text-7xl">Nimm Platz.</h1>
      </div>
      {/* Stationen */}
      {MODES.map((mode, i) => (
        <button
          key={mode.key}
          ref={(b) => {
            labels.current[i] = b;
          }}
          className="absolute top-0 left-0 rounded-full bg-black/55 px-4 py-2 backdrop-blur transition-[box-shadow,background-color]"
          style={{ boxShadow: hover === i ? `0 0 0 1px ${mode.color}, 0 0 40px ${mode.color}88` : `0 0 0 1px rgba(255,255,255,0.15)` }}
          onPointerEnter={() => setHover(i)}
          onPointerLeave={() => setHover(null)}
          onClick={() => mode.live && navigate('/')}
        >
          <span className="display text-2xl" style={{ color: mode.color }}>
            {mode.glyph}
          </span>{' '}
          <span className="display text-2xl">{mode.title}</span>
        </button>
      ))}
      {/* Infozeile unten */}
      <div className="pointer-events-none absolute inset-x-0 bottom-8 text-center">
        {m ? (
          <p className="text-lg text-white/80">
            <span style={{ color: m.color }}>{m.players}</span> · {m.tagline} {m.live ? '· Klicken zum Spielen' : '· Bald'}
          </p>
        ) : (
          <p className="tag text-[11px] text-white/45">Fahr über einen Platz am Tisch</p>
        )}
      </div>
    </div>
  );
}
