import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { U } from '../../world/uniforms';

/** Resplandor moderado; solo se monta en calidad alta. */
export function PostFX() {
  const { gl, scene, camera, size } = useThree(), dpr = useThree((s) => s.viewport.dpr);
  const { composer, bloom } = useMemo(() => {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), composer = new EffectComposer(gl, rt), bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.6, 0.9);
    composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass()); return { composer, bloom };
  }, [gl, scene, camera]);
  useEffect(() => { composer.setPixelRatio(dpr); composer.setSize(size.width, size.height); }, [composer, dpr, size.width, size.height]);
  useEffect(() => () => { bloom.dispose(); composer.dispose(); }, [composer, bloom]);
  useFrame(() => { bloom.strength = 0.2 + 0.32 * U.uNight.value; composer.render(); }, 1);
  return null;
}
