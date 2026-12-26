/** Guion de la escena final, en segundos desde que se pulsa «DESCUBRIR MI SORPRESA». */
export const SHOW = {
  night: [0.5, 13] as const,      // el cielo pasa de atardecer a noche
  closer: [2, 5.5] as const,      // se acercan, lado a lado, frente al mar
  first: 8,                       // primeras luces en el horizonte
  main: 12.5,                     // comienza el espectáculo sobre el mar
  hug: [15, 18] as const,         // se giran y se abrazan
  orbit: [15.5, 33] as const,     // la cámara rodea a la pareja
  climax: 21,                     // punto más emotivo de la música
  side: [32, 35.5] as const,      // quedan abrazados mirando el océano
  title: 34.5,
  lines: [38.5, 43.5, 48.5, 53.5] as const,
  buttons: 58,
  hearts: [18.2, 28, 34.6, 53, 66] as const,
};
