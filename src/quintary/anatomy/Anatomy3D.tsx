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
import { QUINTARY_PALETTE, hexToRgba } from '../branding/palette';

/**
 * Anatomy3D — sports-science teaching mannequin built ONLY from primitives
 * (capsules, spheres, boxes): no photos, no human faces (§4).
 * Joints (elbow, knee) are labeled with CanvasTexture labels (no CSS3D
 * dependency). Poses: neutral, lunge, squat, stretch — driven by joint
 * rotations on the mannequin rig.
 */

type PoseId = 'neutral' | 'lunge' | 'squat' | 'stretch';

const POSES: { id: PoseId; label: string }[] = [
  { id: 'neutral', label: 'neutral' },
  { id: 'lunge', label: 'lunge' },
  { id: 'squat', label: 'squat' },
  { id: 'stretch', label: 'stretch' },
];

/** Joint angles per pose (degrees): [shoulderL, shoulderR, hipL, hipR, kneeL, kneeR, elbowL, elbowR]. */
const POSE_ANGLES: Record<PoseId, number[]> = {
  neutral: [0, 0, 0, 0, 0, 0, 0, 0],
  lunge: [10, -10, 45, -25, 70, 15, 25, 25],
  squat: [30, 30, 60, 60, 95, 95, 40, 40],
  stretch: [140, 140, 8, 8, 0, 0, 10, 10],
};

const JOINT_NAMES = [
  'shoulderL',
  'shoulderR',
  'hipL',
  'hipR',
  'kneeL',
  'kneeR',
  'elbowL',
  'elbowR',
] as const;

/** CanvasTexture label for a joint — crisp text in 3D without CSS3DRenderer. */
function makeLabel(text: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = hexToRgba(QUINTARY_PALETTE.void, 0.85);
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = QUINTARY_PALETTE.ember;
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 252, 60);
    ctx.fillStyle = QUINTARY_PALETTE.text;
    ctx.font = 'bold 30px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 34);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function AnatomyInner() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [pose, setPose] = useState<PoseId>('neutral');
  const [webglFailed, setWebglFailed] = useState(false);
  const poseRef = useRef<PoseId>(pose);
  const jointsRef = useRef<Record<string, any> | null>(null);

  // Live pose switching without rebuilding the scene.
  useEffect(() => {
    poseRef.current = pose;
    const joints = jointsRef.current;
    if (!joints) return;
    const angles = POSE_ANGLES[pose];
    JOINT_NAMES.forEach((name, i) => {
      const obj = joints[name];
      if (!obj) return;
      const rad = THREE.MathUtils.degToRad(angles[i]);
      // Rotate around the joint's local X axis (flexion/extension).
      obj.rotation.x = rad;
    });
  }, [pose]);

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
    const height = mount.clientHeight || 340;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 1.4, 6.5);
    camera.lookAt(0, 1.1, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.2);
    key.position.set(3, 5, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xff6a45, 0.5);
    rim.position.set(-3, 2, -4);
    scene.add(rim);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(QUINTARY_PALETTE.text),
      roughness: 0.6,
      metalness: 0.1,
    });
    const jointMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(QUINTARY_PALETTE.ember),
      roughness: 0.6,
      metalness: 0.1,
    });

    const mannequin = new THREE.Group();
    const joints: Record<string, any> = {};

    const addJoint = (
      name: string,
      parent: any,
      pos: [number, number, number]
    ) => {
      const pivot = new THREE.Object3D();
      pivot.position.set(...pos);
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 16, 12),
        jointMat
      );
      pivot.add(ball);
      parent.add(pivot);
      joints[name] = pivot;
      return pivot;
    };

    // Torso (box), head (sphere — deliberately featureless, no face).
    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.32, 0.7, 6, 14),
      bodyMat
    );
    torso.position.y = 1.35;
    mannequin.add(torso);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 20, 16),
      bodyMat
    );
    head.position.y = 2.15;
    mannequin.add(head);

    // Shoulders → arms; hips → legs; elbows/knees as labeled joints.
    const shoulderL = addJoint('shoulderL', mannequin, [-0.42, 1.72, 0]);
    const shoulderR = addJoint('shoulderR', mannequin, [0.42, 1.72, 0]);
    const upperArmGeo = new THREE.CapsuleGeometry(0.08, 0.42, 4, 10);
    const foreArmGeo = new THREE.CapsuleGeometry(0.07, 0.4, 4, 10);
    const thighGeo = new THREE.CapsuleGeometry(0.11, 0.5, 4, 10);
    const shinGeo = new THREE.CapsuleGeometry(0.09, 0.5, 4, 10);

    for (const [side, shoulder] of [
      ['L', shoulderL],
      ['R', shoulderR],
    ] as const) {
      const upper = new THREE.Mesh(upperArmGeo, bodyMat);
      upper.position.y = -0.3;
      shoulder.add(upper);
      const elbow = addJoint(`elbow${side}`, shoulder, [0, -0.6, 0]);
      const fore = new THREE.Mesh(foreArmGeo, bodyMat);
      fore.position.y = -0.28;
      elbow.add(fore);
      const hand = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 12, 10),
        bodyMat
      );
      hand.position.y = -0.55;
      elbow.add(hand);
    }

    const hipL = addJoint('hipL', mannequin, [-0.18, 0.95, 0]);
    const hipR = addJoint('hipR', mannequin, [0.18, 0.95, 0]);
    for (const [side, hip] of [
      ['L', hipL],
      ['R', hipR],
    ] as const) {
      const thigh = new THREE.Mesh(thighGeo, bodyMat);
      thigh.position.y = -0.33;
      hip.add(thigh);
      const knee = addJoint(`knee${side}`, hip, [0, -0.66, 0]);
      const shin = new THREE.Mesh(shinGeo, bodyMat);
      shin.position.y = -0.33;
      knee.add(shin);
      const foot = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.08, 0.3),
        bodyMat
      );
      foot.position.set(0, -0.62, 0.07);
      knee.add(foot);
    }

    // Labeled joints: elbow + knee sprites (CanvasTexture labels).
    const labelData: {
      joint: string;
      text: string;
      offset: [number, number, number];
    }[] = [
      { joint: 'elbowL', text: 'elbow', offset: [-0.35, 0, 0] },
      { joint: 'elbowR', text: 'elbow', offset: [0.35, 0, 0] },
      { joint: 'kneeL', text: 'knee', offset: [-0.3, 0, 0] },
      { joint: 'kneeR', text: 'knee', offset: [0.3, 0, 0] },
    ];
    const labelSprites: any[] = [];
    for (const { joint, text, offset } of labelData) {
      const pivot = joints[joint];
      if (!pivot) continue;
      const mat = new THREE.SpriteMaterial({
        map: makeLabel(text),
        depthTest: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(0.7, 0.18, 1);
      sprite.position.set(...offset);
      pivot.add(sprite);
      labelSprites.push(sprite);
    }

    scene.add(mannequin);
    jointsRef.current = joints;

    // Hand-rolled orbit (same contract as Graph3D).
    const target = new THREE.Vector3(0, 1.2, 0);
    let yaw = 0.4;
    let pitch = 0.15;
    let dist = 6.5;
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
      if (!dragging) return;
      yaw -= (e.clientX - lastX) * 0.006;
      pitch += (e.clientY - lastY) * 0.005;
      pitch = Math.max(-0.9, Math.min(1.1, pitch));
      lastX = e.clientX;
      lastY = e.clientY;
      applyCamera();
    };
    const onUp = () => {
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      dist = Math.max(3.5, Math.min(12, dist + e.deltaY * 0.008));
      applyCamera();
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    let raf = 0;
    let stopped = false;
    const tick = () => {
      if (stopped) return;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

    const observer = new ResizeObserver(() => {
      const w = mount.clientWidth || 400;
      const h = mount.clientHeight || 340;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    observer.observe(mount);

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      scene.traverse((obj: any) => {
        if (obj.geometry) obj.geometry.dispose();
        const mat = obj.material;
        if (Array.isArray(mat)) {
          mat.forEach((m: any) => m.dispose());
        } else if (mat && typeof mat.dispose === 'function') {
          mat.dispose();
        }
      });
      labelSprites.forEach((s) => {
        const m = s.material;
        m?.map?.dispose();
        m?.dispose();
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      jointsRef.current = null;
    };
  }, []);

  return (
    <div className="q-canvas-host" style={{ position: 'relative' }}>
      <div ref={mountRef} style={{ position: 'absolute', inset: 0 }} />
      {webglFailed ? (
        <div
          className="q-fallback-2d"
          style={{ position: 'absolute', inset: 0 }}
        >
          WebGL unavailable — showing 2D pose cards.
          <ul style={{ paddingLeft: 18, marginTop: 8 }}>
            {POSES.map((p) => (
              <li key={p.id}>
                {p.label}: {POSE_ANGLES[p.id].join('°, ')}° (shoulderL/R,
                hipL/R, kneeL/R, elbowL/R)
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div
        style={{
          position: 'absolute',
          left: 10,
          top: 10,
          display: 'flex',
          gap: 6,
          flexWrap: 'wrap',
        }}
      >
        {POSES.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`q-btn ${pose === p.id ? 'q-btn-primary' : ''}`}
            aria-pressed={pose === p.id}
            onClick={() => setPose(p.id)}
          >
            {p.label}
          </button>
        ))}
      </div>
      <p
        className="q-muted-note"
        style={{ position: 'absolute', left: 10, bottom: 6 }}
      >
        primitive mannequin · no photos · no faces · labeled elbow/knee · drag =
        orbit
      </p>
    </div>
  );
}

export default function Anatomy3D() {
  return (
    <ErrorBoundary
      fallback={
        <div className="q-fallback-2d">
          Anatomy3D failed — showing flat fallback. Love chat is unaffected.
        </div>
      }
    >
      <AnatomyInner />
    </ErrorBoundary>
  );
}
