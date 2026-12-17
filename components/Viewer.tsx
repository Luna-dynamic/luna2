"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

interface Ctx { scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: OrbitControls }

export default function Viewer({ triangles, colour }: { triangles: Float32Array | null; colour: string }) {
  const host = useRef<HTMLDivElement>(null);
  const ctx = useRef<Ctx | null>(null);
  const mesh = useRef<THREE.Mesh | null>(null);

  // scene, lights, orbit controls (rotate / zoom / pan)
  useEffect(() => {
    const el = host.current!;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#f5f5f3");
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 10000);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x888888, 1.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.3);
    sun.position.set(1, 2, 3);
    scene.add(sun);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    let raf = 0;
    const loop = () => {
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    loop();
    ctx.current = { scene, camera, controls };

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      ctx.current = null;
    };
  }, []);

  // geometry
  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    if (mesh.current) {
      c.scene.remove(mesh.current);
      mesh.current.geometry.dispose();
      (mesh.current.material as THREE.Material).dispose();
      mesh.current = null;
    }
    if (!triangles) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(triangles, 3));
    geo.computeVertexNormals();
    geo.center();
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: colour, roughness: 0.55, metalness: 0.05 }));
    m.rotation.x = -Math.PI / 2; // STL/OBJ are Z-up
    c.scene.add(m);
    mesh.current = m;
    const r = geo.boundingSphere?.radius ?? 50;
    c.camera.position.set(r * 2.2, r * 1.6, r * 2.6);
    c.controls.target.set(0, 0, 0);
    c.controls.update();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triangles]);

  // colour follows the swatch
  useEffect(() => {
    if (mesh.current) (mesh.current.material as THREE.MeshStandardMaterial).color.set(colour);
  }, [colour, triangles]);

  return <div ref={host} className="viewer" aria-label="3D model preview" />;
}
