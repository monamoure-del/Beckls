// ========= Copyright 2025-2026 @ Eigent.ai All Rights Reserved. =========
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
// ========= Copyright 2025-2026 @ Eigent.ai All Rights Reserved. =========

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { QUINTARY_COLORS } from '../branding/palette';
import { LESSON_SEED, countTopicSlots } from '../goldberg/curriculum';

/**
 * Graph3D — Goldberg curriculum spatial view.
 *  - 12 lesson nodes + {topicSlotCount} instanced topic spheres (97 today)
 *  - node color = module + state (todo vs confirmed)
 *  - orbit controls (hand-rolled: no three/examples dependency)
 *  - hover tooltip showing lesson / topic info
 *  - 2D fallback: `.q-fallback-2d` overlay when WebGL is unavailable
 *
 * The `three` package ships no type declarations here (see
 * src/types/three-shim.d.ts), so value positions type-check as any and the
 * few type annotations below use local structural types instead of THREE.*
 * namespace types (which the shorthand shim cannot provide).
 */

const STATE_COLORS = {
  todo: new THREE.Color(QUINTARY_COLORS.ember),
  confirmed: new THREE.Color(QUINTARY_COLORS.textMuted),
  lesson: new THREE.Color(QUINTARY_COLORS.text),
};

interface HoverInfo {
  x: number;
  y: number;
  title: string;
  detail: string;
}

function GraphInner() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const slotCount = countTopicSlots(LESSON_SEED);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let renderer: any;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglFailed(true);
      return;
    }
    if (!renderer.getContext()) {
      setWebglFailed(true);
      return;
    }

    const width = mount.clientWidth || 400;
    const height = mount.clientHeight || 320;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.domElement.style.display = 'block';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 100);

    // Lighting (PBR-lite: standard material needs a light to read depth)
    const ambient = new THREE.AmbientLight(0xffffff, 0.55);
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(4, 6, 5);
    scene.add(ambient, key);

    // ---- Layout: lessons on a ring, topic slots in inner shells ----------
    const lessonPositions: any[] = [];
    const lessonMeshes: any[] = [];
    const lessonGeo = new THREE.SphereGeometry(0.42, 24, 20);
    const lessonMat = new THREE.MeshStandardMaterial({
      color: STATE_COLORS.lesson,
      roughness: 0.6,
      metalness: 0.1,
    });

    LESSON_SEED.lessons.forEach((lesson, i) => {
      const angle = (i / LESSON_SEED.lessons.length) * Math.PI * 2;
      const pos = new THREE.Vector3(
        Math.cos(angle) * 4.2,
        Math.sin(i * 0.7) * 0.8,
        Math.sin(angle) * 4.2
      );
      lessonPositions.push(pos);
      const mesh = new THREE.Mesh(lessonGeo, lessonMat.clone());
      mesh.position.copy(pos);
      mesh.userData = {
        kind: 'lesson',
        title: `${String(lesson.index).padStart(2, '0')} · ${lesson.title}`,
        detail: `${lesson.slots.length} topic slots`,
      };
      scene.add(mesh);
      lessonMeshes.push(mesh);
    });

    // Topic slots as ONE InstancedMesh (97 spheres, one draw call).
    const slotGeo = new THREE.SphereGeometry(0.14, 12, 10);
    const slotMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.6,
      metalness: 0.1,
    });
    const slots = new THREE.InstancedMesh(slotGeo, slotMat, slotCount);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let s = 0;
    LESSON_SEED.lessons.forEach((lesson, li) => {
      const center = lessonPositions[li];
      lesson.slots.forEach((slot, si) => {
        const ring = 0.75 + (si % 4) * 0.28;
        const a = (si / lesson.slots.length) * Math.PI * 2 + li * 0.35;
        dummy.position.set(
          center.x + Math.cos(a) * ring,
          center.y + Math.sin(si * 1.3) * 0.35,
          center.z + Math.sin(a) * ring
        );
        dummy.updateMatrix();
        slots.setMatrixAt(s, dummy.matrix);
        const isTodo = slot.title === 'TODO_TITLE';
        color.copy(isTodo ? STATE_COLORS.todo : STATE_COLORS.confirmed);
        slots.setColorAt(s, color);
        s++;
      });
    });
    slots.instanceMatrix.needsUpdate = true;
    if (slots.instanceColor) slots.instanceColor.needsUpdate = true;
    slots.userData = {
      kind: 'slots',
      title: `${slotCount} topic slots`,
      detail: 'ember = TODO_TITLE · gray = confirmed (seed is all-ember today)',
    };
    scene.add(slots);

    // ---- Hand-rolled orbit controls -------------------------------------
    const target = new THREE.Vector3(0, 0, 0);
    let yaw = 0.6;
    let pitch = 0.35;
    let dist = 11;
    const applyCamera = () => {
      camera.position.set(
        target.x + dist * Math.cos(pitch) * Math.sin(yaw),
        target.y + dist * Math.sin(pitch),
        target.z + dist * Math.cos(pitch) * Math.cos(yaw)
      );
      camera.lookAt(target);
    };
    applyCamera();

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (dragging) {
        yaw -= (e.clientX - lastX) * 0.006;
        pitch += (e.clientY - lastY) * 0.005;
        pitch = Math.max(-1.2, Math.min(1.2, pitch));
        lastX = e.clientX;
        lastY = e.clientY;
        applyCamera();
      }
    };
    const onUp = (e: PointerEvent) => {
      dragging = false;
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // pointer already released — ignore
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      dist = Math.max(5, Math.min(24, dist + e.deltaY * 0.01));
      applyCamera();
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('pointerleave', onUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    // ---- Hover picking ---------------------------------------------------
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onHover = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([...lessonMeshes, slots], false);
      const first = hits[0];
      if (first) {
        const data = first.object.userData as {
          kind?: string;
          title?: string;
          detail?: string;
        };
        let title = data.title ?? '';
        let detail = data.detail ?? '';
        if (data.kind === 'slots' && first.instanceId !== undefined) {
          // Resolve which lesson/slot the instance belongs to.
          let idx = first.instanceId;
          let found: { title: string; detail: string } | null = null;
          for (const lesson of LESSON_SEED.lessons) {
            if (idx < lesson.slots.length) {
              const slot = lesson.slots[idx];
              found = {
                title: slot.title,
                detail: `${lesson.index} · ${lesson.title} · ${slot.id}`,
              };
              break;
            }
            idx -= lesson.slots.length;
          }
          if (found) {
            title = found.title;
            detail = found.detail;
          }
        }
        setHover({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          title,
          detail,
        });
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setHover(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };
    renderer.domElement.addEventListener('pointermove', onHover);

    // ---- Render loop ------------------------------------------------------
    let raf = 0;
    let stopped = false;
    const tick = () => {
      if (stopped) return;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

    const onResize = () => {
      const w = mount.clientWidth || 400;
      const h = mount.clientHeight || 320;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const observer = new ResizeObserver(onResize);
    observer.observe(mount);

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('pointerleave', onUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('pointermove', onHover);
      lessonGeo.dispose();
      lessonMat.dispose();
      slotGeo.dispose();
      slotMat.dispose();
      lessonMeshes.forEach((m) => {
        const mat = m.material as { dispose: () => void };
        mat.dispose();
      });
      slots.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [slotCount]);

  return (
    <div className="q-canvas-host" style={{ position: 'relative' }}>
      <div ref={mountRef} style={{ position: 'absolute', inset: 0 }} />
      {webglFailed ? (
        <div
          className="q-fallback-2d"
          style={{ position: 'absolute', inset: 0 }}
        >
          WebGL unavailable — 2D fallback.
          <br />
          12 lessons · {slotCount} topic slots · seedLock v
          {LESSON_SEED.seedVersion}
          <ul style={{ paddingLeft: 18, marginTop: 8 }}>
            {LESSON_SEED.lessons.map((l) => (
              <li key={l.index}>
                {String(l.index).padStart(2, '0')} {l.title} — {l.slots.length}{' '}
                slots
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {hover ? (
        <div
          ref={tooltipRef}
          className="q-tooltip"
          role="tooltip"
          style={{ left: hover.x + 14, top: hover.y + 14 }}
        >
          <strong>{hover.title}</strong>
          <br />
          {hover.detail}
        </div>
      ) : null}
      <p
        className="q-muted-note"
        style={{ position: 'absolute', left: 10, bottom: 6 }}
      >
        drag = orbit · wheel = zoom · hover = info · ember = TODO_TITLE
      </p>
    </div>
  );
}

export default function Graph3D() {
  return (
    <ErrorBoundary
      fallback={
        <div className="q-fallback-2d">
          Graph3D failed — showing flat fallback. Love chat is unaffected.
        </div>
      }
    >
      <GraphInner />
    </ErrorBoundary>
  );
}
