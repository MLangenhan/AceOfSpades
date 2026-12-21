import { ArrowLeft, ArrowRight } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as THREE from 'three';
import { BRAND, fontsReady, MODES, paintModeCard } from './modes';

// Entwurf 1 „Orbit“: Vier riesige Modus-Karten kreisen im dunklen Raum. Die vordere neigt sich zur Maus
// und schimmert wie eine Holo-Sammelkarte. Ziehen, Mausrad oder Pfeiltasten drehen das Karussell.

export function OrbitLab() {
  const host = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const target = useRef(0);
  const navigate = useNavigate();
  const mode = MODES[((active % MODES.length) + MODES.length) % MODES.length];

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05060a);
    scene.fog = new THREE.FogExp2(0x05060a, 0.045);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, 0.6, 11);

    // Licht: weiches Grundlicht, farbiges Kantenlicht und ein Spot, der der Maus folgt
    scene.add(new THREE.AmbientLight(0xffffff, 0.35));
    const rim = new THREE.DirectionalLight(0x88aaff, 1.2);
    rim.position.set(-6, 4, -4);
    scene.add(rim);
    const spot = new THREE.PointLight(0xffffff, 18, 30);
    spot.position.set(0, 2, 6);
    scene.add(spot);

    // Sternenstaub
    const dust = new THREE.BufferGeometry();
    const N = 1600;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 60;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 30;
      pos[i * 3 + 2] = -Math.random() * 40;
    }
    dust.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dustPts = new THREE.Points(dust, new THREE.PointsMaterial({ color: 0xc9b37a, size: 0.05, transparent: true, opacity: 0.7 }));
    scene.add(dustPts);

    // Boden-Spiegelung: dunkle, glänzende Fläche
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(30, 64),
      new THREE.MeshStandardMaterial({ color: 0x07080b, metalness: 0.9, roughness: 0.35 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -3.4;
    scene.add(floor);

    // Die vier Karten im Ring
    const ring = new THREE.Group();
    scene.add(ring);
    const R = 4.6;
    const cards = MODES.map((m, i) => {
      const tex = new THREE.CanvasTexture(paintModeCard(m, 768, false));
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      const mat = new THREE.MeshPhysicalMaterial({
        map: tex,
        transparent: true,
        metalness: 0.35,
        roughness: 0.28,
        clearcoat: 1,
        clearcoatRoughness: 0.15,
        iridescence: 1,
        iridescenceIOR: 1.6,
        iridescenceThicknessRange: [180, 650],
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.8, 1, 1), mat);
      const a = (i / MODES.length) * Math.PI * 2;
      mesh.userData = { a };
      ring.add(mesh);
      return mesh;
    });

    // Nach dem Laden der Schrift neu malen
    void fontsReady.then(() =>
      cards.forEach((c, i) => {
        const mat = c.material as THREE.MeshPhysicalMaterial;
        const tex = new THREE.CanvasTexture(paintModeCard(MODES[i], 768, false));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        mat.map = tex;
        mat.needsUpdate = true;
      }),
    );

    let mx = 0;
    let my = 0;
    const onMove = (e: PointerEvent) => {
      mx = (e.clientX / window.innerWidth) * 2 - 1;
      my = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onMove);

    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.fov = w < 700 ? 52 : 38;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);

    let rot = 0;
    let raf = 0;
    const clock = new THREE.Clock();
    const tick = () => {
      const t = clock.getElapsedTime();
      // Karussell weich zur Zielposition drehen
      rot += (-target.current * (Math.PI / 2) - rot) * 0.08;
      cards.forEach((m, i) => {
        const a = m.userData.a + rot;
        m.position.set(Math.sin(a) * R, 0.75 + Math.sin(t * 0.8 + i) * 0.15, Math.cos(a) * R - R);
        const front = Math.cos(a); // 1 = ganz vorn
        m.rotation.set(0, a, 0);
        if (front > 0.95) {
          // Vordere Karte neigt sich zur Maus
          m.rotation.y += mx * 0.35;
          m.rotation.x = my * 0.25;
        }
        const s = 0.7 + Math.max(0, front) * 0.3;
        m.scale.setScalar(s);
        (m.material as THREE.MeshPhysicalMaterial).opacity = 0.35 + Math.max(0, front) * 0.65;
      });
      spot.position.set(mx * 6, -my * 4 + 1, 6);
      camera.position.x += (mx * 0.6 - camera.position.x) * 0.05;
      camera.position.y += (0.6 - my * 0.4 - camera.position.y) * 0.05;
      camera.lookAt(0, 0, -1.5);
      dustPts.rotation.y = t * 0.01;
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

  // Drehen: Pfeiltasten, Mausrad, Ziehen
  const go = (d: number) => {
    target.current += d;
    setActive(target.current);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    let wheelLock = 0;
    const onWheel = (e: WheelEvent) => {
      if (Date.now() < wheelLock) return;
      wheelLock = Date.now() + 500;
      go(e.deltaY > 0 || e.deltaX > 0 ? 1 : -1);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('wheel', onWheel);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('wheel', onWheel);
    };
  }, []);
  const drag = useRef<number | null>(null);

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-black text-white select-none"
      onPointerDown={(e) => (drag.current = e.clientX)}
      onPointerUp={(e) => {
        if (drag.current !== null && Math.abs(e.clientX - drag.current) > 60) go(e.clientX < drag.current ? 1 : -1);
        drag.current = null;
      }}
    >
      <div ref={host} className="absolute inset-0" />
      {/* Kopf */}
      <header className="absolute inset-x-0 top-0 flex items-center justify-between px-8 py-6">
        <span className="display text-3xl tracking-wide">{BRAND}</span>
        <span className="tag text-[11px] text-white/50">Vier Spiele · ein Tisch</span>
      </header>
      {/* Riesige Marke hinter allem */}
      <div className="pointer-events-none absolute inset-x-0 top-[12%] text-center">
        <span className="display block text-[18vw] leading-none text-white/[0.035]">KARTEN</span>
      </div>
      {/* Info zur vorderen Karte */}
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-4 px-6 pb-10 text-center">
        <AnimatePresence mode="wait">
          <motion.div key={mode.key} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="flex flex-col items-center gap-2">
            <span className="tag text-[11px]" style={{ color: mode.color }}>
              {mode.players} · {mode.live ? 'Live' : 'Bald'}
            </span>
            <h1 className="display text-6xl sm:text-8xl">{mode.title}</h1>
            <p className="max-w-md text-white/65">{mode.tagline}</p>
          </motion.div>
        </AnimatePresence>
        <div className="flex items-center gap-4">
          <button className="grid size-11 place-items-center rounded-full ring-1 ring-white/20 hover:bg-white/10" onClick={() => go(-1)} aria-label="Zurück">
            <ArrowLeft className="size-5" />
          </button>
          <button
            className="rounded-full px-8 py-3 font-semibold text-black transition hover:scale-105"
            style={{ background: mode.color, boxShadow: `0 0 40px ${mode.color}66` }}
            onClick={() => mode.live && navigate('/')}
          >
            {mode.live ? 'Spielen' : 'Bald verfügbar'}
          </button>
          <button className="grid size-11 place-items-center rounded-full ring-1 ring-white/20 hover:bg-white/10" onClick={() => go(1)} aria-label="Weiter">
            <ArrowRight className="size-5" />
          </button>
        </div>
        <div className="flex gap-2">
          {MODES.map((m, i) => (
            <span key={m.key} className="h-1 w-8 rounded-full transition-colors" style={{ background: m.key === mode.key ? m.color : 'rgba(255,255,255,0.15)' }} aria-hidden data-i={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
