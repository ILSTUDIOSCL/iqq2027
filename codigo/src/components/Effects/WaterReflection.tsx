import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { SEA_DIR } from '../../world/geography';
import { U } from '../../world/uniforms';

/** Capa que ve la cámara del reflejo. Solo entra lo que de verdad se nota en el mar. */
export const MIRROR_LAYER = 1;

/** Marca todo lo que contiene para que aparezca reflejado. */
export function Reflected({ children, when = true }: { children: ReactNode; when?: boolean }) {
  const g = useRef<THREE.Group>(null);
  useEffect(() => { g.current?.traverse((o) => { if (when && !o.userData.sinReflejo) o.layers.enable(MIRROR_LAYER); else o.layers.disable(MIRROR_LAYER); }); });
  return <group ref={g}>{children}</group>;
}

const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const WIDE = 1.22; // el espejo ve un poco más que la pantalla, para que las olas no lean fuera del borde

/**
 * REFLEJO PLANAR
 * Dibuja cielo, horizonte, edificios y fuegos desde una cámara espejada bajo el nivel del mar, en una
 * textura pequeña. El océano la consulta con el rayo reflejado de cada ola, así el reflejo se mueve con ellas.
 */
export function WaterReflection({ quality }: { quality: number }) {
  const { gl, scene, size } = useThree(), frame = useRef(0);
  const { target, cam } = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
    const cam = new THREE.PerspectiveCamera(); cam.layers.set(MIRROR_LAYER); cam.matrixAutoUpdate = false; return { target, cam };
  }, []);
  useEffect(() => {
    const w = [224, 320, 768][quality], ar = Math.min(2.2, Math.max(0.5, size.width / size.height)); target.setSize(ar > 1 ? w : Math.round(w * 0.75), Math.round(ar > 1 ? w / ar : (w * 0.75) / ar)); frame.current = 0;
  }, [quality, size.width, size.height, target]);
  useEffect(() => { U.tMirror.value = target.texture; return () => { U.tMirror.value = null; U.uMirrorOn.value = 0; target.dispose(); }; }, [target]);
  const v = useMemo(() => ({ p: new THREE.Vector3(), l: new THREE.Vector3(), u: new THREE.Vector3(), m: new THREE.Matrix4(), size: new THREE.Vector2() }), []);
  useFrame(({ camera }) => {
    const main = camera as THREE.PerspectiveCamera, e = main.matrixWorld.elements;
    // mirando hacia la ciudad (media vuelta de la cámara en el abrazo) el mar no está en pantalla: no se gasta en él
    if (frame.current > 2 && (-e[8] * SEA_DIR[0] - e[10] * SEA_DIR[1]) / Math.hypot(e[8], e[10]) < -0.8) return;
    if (frame.current++ % (quality ? 1 : 2)) return;
    // cámara espejada respecto del plano y = 0
    v.p.set(e[12], -e[13], e[14]); v.l.set(-e[8], e[9], -e[10]).add(v.p); v.u.set(e[4], -e[5], e[6]);
    cam.position.copy(v.p); cam.up.copy(v.u); cam.matrix.compose(v.p, cam.quaternion.setFromRotationMatrix(v.m.lookAt(v.p, v.l, v.u)), cam.scale.set(1, 1, 1));
    cam.matrixWorld.copy(cam.matrix); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.matrixWorldAutoUpdate = false;
    cam.projectionMatrix.copy(main.projectionMatrix); const P = cam.projectionMatrix.elements; P[0] /= WIDE; P[5] /= WIDE; P[8] /= -WIDE; P[9] /= WIDE; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    U.uMirror.value.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);

    const old = gl.getRenderTarget(), auto = gl.shadowMap.autoUpdate, clear = gl.autoClear, fs = U.uPointScale.value; gl.getDrawingBufferSize(v.size);
    gl.shadowMap.autoUpdate = false; gl.autoClear = true; U.uPointScale.value = (fs * target.height) / Math.max(1, v.size.y) / WIDE * 2.4; // chispas algo mayores: en una textura chica se perderían
    gl.setRenderTarget(target); gl.render(scene, cam); gl.setRenderTarget(old);
    gl.shadowMap.autoUpdate = auto; gl.autoClear = clear; U.uPointScale.value = fs; U.uMirrorOn.value = 1;
  }, -0.5);
  return null;
}
