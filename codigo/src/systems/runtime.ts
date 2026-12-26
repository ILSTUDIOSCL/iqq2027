import * as THREE from 'three';

/** Estado por cuadro (no provoca renders de React). La lógica escribe aquí y la escena lee. */
export type Who = 'ella' | 'el';
export type Pose = 'free' | 'hands' | 'gaze' | 'hug' | 'kiss' | 'side';

export interface Actor {
  pos: THREE.Vector3;
  yaw: number;
  /** velocidad real en m/s, usada para mezclar reposo/caminar/correr */
  speed: number;
  /** punto que mira con la cabeza */
  look: THREE.Vector3;
  lookWeight: number;
}
const actor = (): Actor => ({ pos: new THREE.Vector3(), yaw: 0, speed: 0, look: new THREE.Vector3(), lookWeight: 0 });

export const runtime = {
  actors: { ella: actor(), el: actor() } as Record<Who, Actor>,
  /** centro de atención para sombras y luces */
  focus: new THREE.Vector3(),
  camYaw: 0,
  camPitch: 0.2,
  camDist: 5.4,
  /** segundos desde la última vez que la persona giró la cámara */
  camIdle: 99,
  input: { x: 0, y: 0, run: false },
  /** 0..1 de cada pose conjunta, interpoladas suavemente */
  hands: 0, hug: 0, side: 0, kiss: 0,
  /** avance del beso, de 0 a 1; reparte soltarse, girar, abrazar y besar */
  kissFlow: 0,
  /** duración suavizada del cuadro actual, en segundos */
  dt: 1 / 60,
  finalTime: 0,
  nightTarget: 0,
  fade: 0,
  /** los dos esqueletos, solo para pruebas */
  rigs: {} as Record<string, unknown>,
};
