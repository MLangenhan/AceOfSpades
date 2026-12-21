import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as THREE from 'three';
import { BRAND, fontsReady, JEWEL, MODES, paintBack, paintLuxCard, paintSmoke, paintSoftDot } from './modes';

// Entwurf 4 „Salon“: das Licht vom Tisch, die schwebenden Karten vom Orbit – und ein Raum, der lebt.
// Ein warmer Spot fällt auf einen Smaragd-Tisch, darüber kreisen die vier Modus-Karten in schwarzem Lack
// mit Goldfolie. Im Hintergrund fallen ferne Karten, Rauch zieht durch den Lichtkegel, Staub tanzt im Licht.

const GOLD = '#e3c27a';

export function SalonLab() {
  const host = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const target = useRef(0);
  const navigate = useNavigate();
  const mode = MODES[((active % MODES.length) + MODES.length) % MODES.length];
  const jewel = JEWEL[mode.key];

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x040605);
    scene.fog = new THREE.FogExp2(0x040605, 0.034);
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 120);
    camera.position.set(0, 2.2, 12.5);

    // ---- Licht: warmer Spot von oben, ein kühles Kantenlicht, kaum Grundlicht ----
    scene.add(new THREE.AmbientLight(0xffeed8, 0.08));
    scene.add(new THREE.HemisphereLight(0x2a3a33, 0x000000, 0.25));
    const spot = new THREE.SpotLight(0xffe2b0, 1400, 40, Math.PI / 6.5, 0.55, 1.5);
    spot.position.set(0, 14, 0);
    spot.castShadow = true;
    spot.shadow.mapSize.set(2048, 2048);
    spot.shadow.bias = -0.0004;
    spot.shadow.radius = 6;
    spot.shadow.intensity = 0.55;
    scene.add(spot, spot.target);
    const rim = new THREE.DirectionalLight(0x6f8fbf, 0.6);
    rim.position.set(-8, 3, -6);
    scene.add(rim);
    const glint = new THREE.PointLight(0xfff0d0, 1.6, 12);
    scene.add(glint);

    // Sichtbarer Lichtkegel: oben hell, unten auslaufend
    const coneTex = (() => {
      const c = document.createElement('canvas');
      c.width = 4;
      c.height = 256;
      const g = c.getContext('2d')!;
      const gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, 'rgba(255,226,176,0.0)');
      gr.addColorStop(0.15, 'rgba(255,226,176,0.16)');
      gr.addColorStop(1, 'rgba(255,226,176,0.0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 4, 256);
      return new THREE.CanvasTexture(c);
    })();
    const cone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 6, 15, 64, 1, true),
      new THREE.MeshBasicMaterial({ map: coneTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
    );
    cone.position.y = 6.6;
    scene.add(cone);

    // ---- Tisch: runder Smaragd-Samt mit Goldkante ----
    const table = new THREE.Mesh(
      new THREE.CylinderGeometry(5.2, 5.2, 0.25, 96),
      new THREE.MeshStandardMaterial({ color: 0x0c3a29, roughness: 0.95 }),
    );
    table.position.y = -3.1;
    table.receiveShadow = true;
    scene.add(table);
    const edge = new THREE.Mesh(
      new THREE.TorusGeometry(5.2, 0.09, 24, 160),
      new THREE.MeshStandardMaterial({ color: 0xc9a24f, metalness: 1, roughness: 0.25 }),
    );
    edge.rotation.x = Math.PI / 2;
    edge.position.y = -2.97;
    scene.add(edge);
    const inlay = new THREE.Mesh(
      new THREE.RingGeometry(4.3, 4.32, 128),
      new THREE.MeshBasicMaterial({ color: 0xc9a24f, transparent: true, opacity: 0.35 }),
    );
    inlay.rotation.x = -Math.PI / 2;
    inlay.position.y = -2.97;
    scene.add(inlay);
    // Ein paar Chips auf dem Tisch
    const chipMats = [0x8e1f33, 0x0d0d0d, 0xe8dcc0, 0x1f3f73].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.15 }));
    const chipGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.07, 40);
    [
      [-3.1, 1.6, 7],
      [3.3, 1.2, 5],
      [2.4, -2.6, 9],
    ].forEach(([x, z, n], k) => {
      for (let i = 0; i < n; i++) {
        const chip = new THREE.Mesh(chipGeo, chipMats[(i + k) % chipMats.length]);
        chip.position.set(x + Math.sin(i) * 0.03, -2.93 + i * 0.075, z);
        chip.castShadow = true;
        scene.add(chip);
      }
    });

    // ---- Die vier Modus-Karten im Kreis ----
    const ring = new THREE.Group();
    scene.add(ring);
    const R = 3.4;
    const makeMat = (i: number) => {
      const tex = new THREE.CanvasTexture(paintLuxCard(MODES[i], 768));
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      return new THREE.MeshPhysicalMaterial({
        map: tex,
        transparent: true,
        metalness: 0.55,
        roughness: 0.22,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        iridescence: 0.35,
        iridescenceIOR: 1.4,
        side: THREE.DoubleSide,
      });
    };
    const cards = MODES.map((_, i) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 3.0), makeMat(i));
      mesh.castShadow = true;
      mesh.userData = { a: (i / MODES.length) * Math.PI * 2 };
      ring.add(mesh);
      return mesh;
    });
    void fontsReady.then(() => cards.forEach((c, i) => ((c.material as THREE.MeshPhysicalMaterial).dispose(), (c.material = makeMat(i)))));

    // ---- Leben im Hintergrund ----
    // 1) Ferne Karten fallen langsam und drehen sich (wie Schnee in der Tiefe)
    const backTex = new THREE.CanvasTexture(paintBack(128, GOLD));
    backTex.colorSpace = THREE.SRGBColorSpace;
    const FALL = 140;
    const falling = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.5, 0.75),
      new THREE.MeshBasicMaterial({ map: backTex, transparent: true, opacity: 0.75, side: THREE.DoubleSide }),
      FALL,
    );
    scene.add(falling);
    const fallData = Array.from({ length: FALL }, () => ({
      x: (Math.random() - 0.5) * 34,
      y: Math.random() * 22 - 8,
      z: -5 - Math.random() * 20,
      v: 0.25 + Math.random() * 0.45,
      rx: Math.random() * 6,
      ry: Math.random() * 6,
      sp: 0.3 + Math.random() * 0.9,
      sway: Math.random() * 6,
    }));

    // 2) Warme Lichtpunkte (Bokeh), die langsam steigen
    const dot = new THREE.CanvasTexture(paintSoftDot(64));
    const BOKEH = 140;
    const bokehPos = new Float32Array(BOKEH * 3);
    const bokehSpeed = new Float32Array(BOKEH);
    for (let i = 0; i < BOKEH; i++) {
      bokehPos[i * 3] = (Math.random() - 0.5) * 40;
      bokehPos[i * 3 + 1] = Math.random() * 20 - 8;
      bokehPos[i * 3 + 2] = -6 - Math.random() * 26;
      bokehSpeed[i] = 0.1 + Math.random() * 0.3;
    }
    const bokehGeo = new THREE.BufferGeometry();
    bokehGeo.setAttribute('position', new THREE.BufferAttribute(bokehPos, 3));
    const bokeh = new THREE.Points(
      bokehGeo,
      new THREE.PointsMaterial({ map: dot, color: 0xe8c37e, size: 1.1, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    scene.add(bokeh);

    // 3) Staub im Lichtkegel
    const DUST = 500;
    const dustPos = new Float32Array(DUST * 3);
    const dustSeed = Array.from({ length: DUST }, () => ({ r: Math.sqrt(Math.random()) * 4.5, a: Math.random() * Math.PI * 2, y: Math.random() * 12 - 2.5, s: 0.05 + Math.random() * 0.15 }));
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({ map: dot, color: 0xfff0d0, size: 0.07, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    scene.add(dust);

    // 4) Rauchschwaden, die durch den Raum ziehen
    const smokeTex = new THREE.CanvasTexture(paintSmoke(256));
    const smokes = Array.from({ length: 9 }, (_, i) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 7),
        new THREE.MeshBasicMaterial({ map: smokeTex, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, color: i % 3 ? 0xd9c7a0 : 0x7a9a8c }),
      );
      m.position.set((Math.random() - 0.5) * 20, Math.random() * 6 - 2, -3 - Math.random() * 12);
      m.userData = { v: (Math.random() < 0.5 ? -1 : 1) * (0.15 + Math.random() * 0.25), rot: (Math.random() - 0.5) * 0.04 };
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
    const resize = () => {
      renderer.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.fov = camera.aspect < 1 ? 55 : 36;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);

    const dummy = new THREE.Object3D();
    let rot = 0;
    let raf = 0;
    let last = performance.now();
    const clock = new THREE.Clock();
    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = clock.getElapsedTime();

      // Karussell
      rot += (-target.current * (Math.PI / 2) - rot) * 0.07;
      cards.forEach((m, i) => {
        const a = m.userData.a + rot;
        const front = Math.cos(a);
        m.position.set(Math.sin(a) * R, 0.9 + Math.sin(t * 0.9 + i * 1.7) * 0.12, Math.cos(a) * R - 1.6);
        m.rotation.set(0, a + Math.sin(t * 0.5 + i) * 0.04, Math.sin(t * 0.7 + i) * 0.02);
        if (front > 0.95) {
          m.rotation.y += mx * 0.3;
          m.rotation.x = my * 0.2;
        }
        m.scale.setScalar(0.7 + Math.max(0, front) * 0.3);
        (m.material as THREE.MeshPhysicalMaterial).opacity = 0.4 + Math.max(0, front) * 0.6;
      });
      // Glanzlicht folgt der Maus über die vordere Karte
      glint.position.set(mx * 3, 1.5 - my * 2, 4.5);

      // Fallende Karten
      fallData.forEach((d, i) => {
        d.y -= d.v * dt;
        if (d.y < -9) d.y = 13;
        dummy.position.set(d.x + Math.sin(t * 0.4 + d.sway) * 0.8, d.y, d.z);
        dummy.rotation.set(d.rx + t * d.sp, d.ry + t * d.sp * 0.7, Math.sin(t + d.sway) * 0.5);
        dummy.updateMatrix();
        falling.setMatrixAt(i, dummy.matrix);
      });
      falling.instanceMatrix.needsUpdate = true;

      // Bokeh steigt
      for (let i = 0; i < BOKEH; i++) {
        bokehPos[i * 3 + 1] += bokehSpeed[i] * dt;
        bokehPos[i * 3] += Math.sin(t * 0.2 + i) * 0.002;
        if (bokehPos[i * 3 + 1] > 12) bokehPos[i * 3 + 1] = -8;
      }
      bokehGeo.attributes.position.needsUpdate = true;

      // Staub kreist langsam im Kegel und steigt
      dustSeed.forEach((d, i) => {
        d.y += d.s * dt;
        if (d.y > 10) d.y = -2.4;
        const a = d.a + t * 0.05;
        const rr = d.r * (0.35 + (10 - d.y) / 14);
        dustPos[i * 3] = Math.cos(a) * rr;
        dustPos[i * 3 + 1] = d.y;
        dustPos[i * 3 + 2] = Math.sin(a) * rr;
      });
      dustGeo.attributes.position.needsUpdate = true;

      // Rauch zieht
      smokes.forEach((m) => {
        m.position.x += m.userData.v * dt;
        if (m.position.x > 16) m.position.x = -16;
        if (m.position.x < -16) m.position.x = 16;
        m.rotation.z += m.userData.rot * dt;
        m.lookAt(camera.position);
      });

      // Kamera atmet mit der Maus
      camera.position.x += (mx * 0.9 - camera.position.x) * 0.04;
      camera.position.y += (2.2 - my * 0.6 - camera.position.y) * 0.04;
      camera.lookAt(0, 0.3, -1.6);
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

  const go = (d: number) => {
    target.current += d;
    setActive(target.current);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    let lock = 0;
    const onWheel = (e: WheelEvent) => {
      if (Date.now() < lock) return;
      lock = Date.now() + 550;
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
      className="relative h-full w-full overflow-hidden bg-black text-[#f3ead6] select-none"
      onPointerDown={(e) => (drag.current = e.clientX)}
      onPointerUp={(e) => {
        if (drag.current !== null && Math.abs(e.clientX - drag.current) > 60) go(e.clientX < drag.current ? 1 : -1);
        drag.current = null;
      }}
    >
      <div ref={host} className="absolute inset-0" />
      {/* Vignette für Tiefe */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(0,0,0,0.75)_100%)]" />

      <header className="absolute inset-x-0 top-0 flex items-center justify-between px-10 py-7">
        <span className="text-3xl tracking-[0.08em]" style={{ fontFamily: '"Cormorant Garamond", serif', fontWeight: 600 }}>
          {BRAND}
        </span>
        <nav className="tag hidden gap-8 text-[10px] tracking-[0.3em] text-[#e3c27a]/70 sm:flex">
          {MODES.map((m, i) => (
            <button key={m.key} onClick={() => go(i - (((active % MODES.length) + MODES.length) % MODES.length))} className={m.key === mode.key ? 'text-[#f3dfa2]' : 'hover:text-[#f3dfa2]'}>
              {m.title.toUpperCase()}
            </button>
          ))}
        </nav>
      </header>

      {/* Unten: Name des Spiels, Beschreibung, Knöpfe */}
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 px-6 pb-10 text-center">
        <AnimatePresence mode="wait">
          <motion.div key={mode.key} initial={{ opacity: 0, y: 16, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -10, filter: 'blur(6px)' }} transition={{ duration: 0.5 }} className="flex flex-col items-center gap-2">
            <span className="tag flex items-center gap-3 text-[10px] tracking-[0.35em]" style={{ color: jewel }}>
              <span className="h-px w-10" style={{ background: `linear-gradient(90deg, transparent, ${GOLD})` }} />
              {mode.players.toUpperCase()} · {mode.live ? 'LIVE' : 'BALD'}
              <span className="h-px w-10" style={{ background: `linear-gradient(90deg, ${GOLD}, transparent)` }} />
            </span>
            <h1
              className="bg-clip-text text-7xl leading-none text-transparent sm:text-[7.5rem]"
              style={{
                fontFamily: '"Cormorant Garamond", serif',
                fontWeight: 500,
                fontStyle: 'italic',
                backgroundImage: 'linear-gradient(180deg, #fbf1d3 0%, #e3c27a 45%, #9c7a35 100%)',
              }}
            >
              {mode.title}
            </h1>
            <p className="max-w-md text-[15px] text-[#f3ead6]/65">{mode.tagline}</p>
          </motion.div>
        </AnimatePresence>
        <div className="mt-2 flex items-center gap-5">
          <button className="grid size-11 place-items-center rounded-full text-[#e3c27a] ring-1 ring-[#e3c27a]/40 transition hover:bg-[#e3c27a]/10" onClick={() => go(-1)} aria-label="Zurück">
            <ArrowLeft className="size-4" />
          </button>
          <button
            className="tag rounded-full px-9 py-3.5 text-[11px] tracking-[0.3em] text-[#1a1408] transition hover:scale-[1.03]"
            style={{ background: 'linear-gradient(180deg, #f6e3a8, #c9a24f)', boxShadow: '0 0 0 1px rgba(255,240,200,0.5) inset, 0 10px 40px rgba(201,162,79,0.35)' }}
            onClick={() => mode.live && navigate('/')}
          >
            {mode.live ? 'PLATZ NEHMEN' : 'BALD VERFÜGBAR'}
          </button>
          <button className="grid size-11 place-items-center rounded-full text-[#e3c27a] ring-1 ring-[#e3c27a]/40 transition hover:bg-[#e3c27a]/10" onClick={() => go(1)} aria-label="Weiter">
            <ArrowRight className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
