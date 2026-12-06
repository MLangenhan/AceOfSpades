import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as THREE from 'three';
import { BRAND, fontsReady, MODES, paintBack } from './modes';

// Entwurf 3 „Kartensturm“: Hunderte Karten wirbeln als Sturm. Fährt man über einen Modus,
// formt der Schwarm dessen Zeichen – ♣, 21, ♠ oder ? – und färbt sich in der Modusfarbe.

const COUNT = 700;

/** Punkte auf einem großen Zeichen (aus einem Canvas abgetastet) */
function glyphPoints(glyph: string, n: number): THREE.Vector3[] {
  const S = 220;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 ${glyph.length > 1 ? 150 : 200}px "Big Shoulders Display", Georgia, serif`;
  g.fillText(glyph, S / 2, S / 2 + 8);
  const data = g.getImageData(0, 0, S, S).data;
  const inside: [number, number][] = [];
  for (let y = 0; y < S; y += 3) for (let x = 0; x < S; x += 3) if (data[(y * S + x) * 4 + 3] > 128) inside.push([x, y]);
  return Array.from({ length: n }, (_, i) => {
    const [x, y] = inside[Math.floor((i / n) * inside.length + Math.random() * 2) % inside.length];
    return new THREE.Vector3((x / S - 0.5) * 9, -(y / S - 0.5) * 9, (Math.random() - 0.5) * 0.8);
  });
}

export function StormLab() {
  const host = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const hoverRef = useRef<number | null>(null);
  hoverRef.current = hover;
  const navigate = useNavigate();

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07060a);
    scene.fog = new THREE.Fog(0x07060a, 10, 30);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(0, 0, 13);

    const tex = new THREE.CanvasTexture(paintBack(256, '#ffffff'));
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.32, 0.48), mat, COUNT);
    scene.add(mesh);

    // Zustand je Karte
    const pos = Array.from({ length: COUNT }, () => new THREE.Vector3((Math.random() - 0.5) * 20, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 10));
    const seed = Array.from({ length: COUNT }, () => ({ r: 2.5 + Math.random() * 6, a: Math.random() * Math.PI * 2, h: (Math.random() - 0.5) * 7, s: 0.2 + Math.random() * 0.5, spin: Math.random() * 6 }));
    let shapes = MODES.map((m) => glyphPoints(m.glyph, COUNT));
    void fontsReady.then(() => (shapes = MODES.map((m) => glyphPoints(m.glyph, COUNT))));
    const colors = MODES.map((m) => new THREE.Color(m.color));
    const neutral = new THREE.Color(0xd9b45a);
    const col = new THREE.Color();
    const dummy = new THREE.Object3D();
    for (let i = 0; i < COUNT; i++) mesh.setColorAt(i, neutral);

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
      camera.position.z = camera.aspect < 1 ? 19 : 13;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);

    const target = new THREE.Vector3();
    let raf = 0;
    const clock = new THREE.Clock();
    const tick = () => {
      const t = clock.getElapsedTime();
      const h = hoverRef.current;
      for (let i = 0; i < COUNT; i++) {
        const sd = seed[i];
        if (h === null) {
          // Wirbel: jede Karte kreist auf ihrer Bahn um die Mitte
          const a = sd.a + t * sd.s;
          target.set(Math.cos(a) * sd.r, sd.h + Math.sin(t * 0.6 + sd.a) * 0.6, Math.sin(a) * sd.r * 0.6);
        } else {
          target.copy(shapes[h][i]);
          target.z += Math.sin(t * 2 + i) * 0.08;
        }
        pos[i].lerp(target, h === null ? 0.035 : 0.075);
        dummy.position.copy(pos[i]);
        dummy.rotation.set(h === null ? t * sd.s + sd.spin : 0, h === null ? t * sd.s * 1.3 + sd.spin : 0, h === null ? sd.spin : 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        mesh.getColorAt(i, col);
        col.lerp(h === null ? neutral : colors[h], 0.06);
        mesh.setColorAt(i, col);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      camera.position.x += (mx * 1.5 - camera.position.x) * 0.04;
      camera.position.y += (-my * 1 - camera.position.y) * 0.04;
      camera.lookAt(0, 0, 0);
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
      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between px-8 py-6">
        <span className="display text-3xl tracking-wide">{BRAND}</span>
        <span className="tag text-[11px] text-white/45">{m ? m.players : 'Wähl dein Spiel'}</span>
      </header>
      <div className="pointer-events-none absolute inset-x-0 top-[8%] px-6 text-center">
        <h1 className="display text-6xl leading-none sm:text-8xl" style={{ color: m?.color ?? '#fff', transition: 'color 0.4s' }}>
          {m ? m.title : 'Misch dich ein.'}
        </h1>
        <p className="mx-auto mt-3 max-w-md text-white/60">{m ? m.tagline : 'Doppelkopf, Blackjack, Poker und Quiz-Poker – mit Freunden, live und mit Kamera.'}</p>
      </div>
      {/* Modus-Leiste */}
      <nav className="absolute inset-x-0 bottom-8 flex flex-wrap justify-center gap-3 px-4">
        {MODES.map((mode, i) => (
          <button
            key={mode.key}
            onPointerEnter={() => setHover(i)}
            onPointerLeave={() => setHover(null)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            onClick={() => mode.live && navigate('/')}
            className="group flex min-w-40 flex-col items-start rounded-2xl bg-white/[0.04] px-5 py-3 text-left ring-1 ring-white/10 backdrop-blur transition hover:-translate-y-1"
            style={{ boxShadow: hover === i ? `0 0 0 1px ${mode.color}, 0 10px 50px ${mode.color}55` : undefined }}
          >
            <span className="display text-3xl" style={{ color: mode.color }}>
              {mode.glyph}
            </span>
            <span className="display text-2xl">{mode.title}</span>
            <span className="tag text-[10px] text-white/45">{mode.live ? 'Jetzt spielen' : 'Bald'}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
