/**
 * GEOGRAFÍA REAL DE LA ESQUINA DE CAVANCHA
 * ----------------------------------------
 * Los puntos se midieron sobre OpenStreetMap (zoom 19, 0,25 m por píxel) en torno a
 * 20.2350° S, 70.1485° O. `P(px, py)` convierte un píxel de ese mapa a coordenadas del juego.
 *
 *   +X = este (ciudad y cerros)   −X = oeste (península)
 *   −Z = norte                    +Z = sur (rotonda, casino)
 *
 * Todo está a escala 0,72: se conservan rumbos y proporciones entre el casino, el Chiringuito,
 * el paseo, la arena y el mar, pero se camina un poco menos.
 *
 * © Colaboradores de OpenStreetMap (ODbL) por la geometría base.
 */
export type V2 = readonly [number, number];

const S = 0.18;
export const P = (px: number, py: number): V2 => [(px - 690) * S, (py - 470) * S];

/** Línea de costa, de Punta Cavancha (oeste) a la zona norte de la bahía. */
export const COAST: V2[] = [
  [-355, 128], [-355, 41], [-384, 12], [-417, -16], [-420, -42], [-362, -38], [-341, -16],
  [-319, 5], [-236, -5], [-218, -28], [-233, -57], [-218, -70], [-200, -60], [-208, -31],
  [-190, -9], [-139, 5],
  P(50, 414), P(65, 414), P(66, 495), P(75, 520), P(100, 542), P(127, 552), P(165, 605),
  P(185, 621), P(270, 604), P(370, 597), P(390, 588), P(432, 555),
  // aquí empieza la arena
  P(480, 503), P(560, 455), P(592, 428), P(615, 402), P(640, 352), P(650, 335), P(690, 295),
  P(728, 235), P(780, 188), P(800, 145), P(806, 112), P(835, 80), P(870, 62),
  [38, -90], [47, -111], [58, -133], [68, -156], [77, -190], [80, -247], [70, -391], [48, -491],
  [19, -578], [-24, -650], [-74, -700], [-146, -794], [-190, -843],
];

/** Polígono de tierra: la costa cerrada por el interior. */
export const LAND: V2[] = [...COAST, [-190, -1100], [900, -1100], [900, 420], [-247, 420], [-211, 214], [-247, 135]];

/** Eje del paseo costero y ciclovía (borde de la arena). */
export const PROMENADE: V2[] = [
  P(803, 790), P(803, 755), P(805, 680), P(808, 590), P(825, 555), P(850, 520), P(866, 475), P(880, 440), P(905, 415),
  P(960, 392), P(1060, 372), P(1090, 345), P(1170, 235), P(1211, 195), [112, -82], [124, -120], [128, -170], [130, -240],
];

/** Palmeras del Parque Cavancha (posiciones del mapa). */
export const PALMS: V2[] = [
  P(900, 460), P(921, 473), P(951, 453), P(883, 495), P(909, 495), P(873, 528), P(902, 540),
  P(860, 552), P(903, 568), P(843, 577), P(825, 600), P(878, 611), P(823, 640), P(855, 647), P(826, 682),
  P(868, 420), P(833, 464), P(842, 440),
  P(1100, 369), P(1138, 326), P(1162, 331), P(1163, 271), P(1200, 224),
  [94, -66], [103, -84], [108, -104], [114, -128], [116, -152], [119, -180], [121, -210],
];

/** Mástiles de iluminación sobre la arena. */
export const MASTS: V2[] = [P(990, 137), P(877, 281), P(803, 431), P(686, 584)];

/** Mirador octogonal que existe sobre la arena, unido al paseo por un sendero. */
export const OCTAGON = P(908, 230);
export const OCTAGON_R = 4.4;
export const OCTAGON_PATH: V2[] = [P(926, 246), P(1072, 366)];

/** Jardines sobre la arena. */
export const LAWNS: V2[][] = [
  [P(825, 430), P(845, 412), P(880, 408), P(898, 418), P(880, 455), P(862, 490), P(848, 503), P(826, 500), P(822, 470)],
  [P(626, 574), P(645, 565), P(656, 576), P(660, 592), P(706, 612), P(755, 600), P(760, 608), P(712, 648), P(668, 616), P(648, 580)],
  [P(752, 642), P(792, 612), P(792, 682)],
  [P(925, 256), P(1010, 328), P(1050, 370), P(960, 386), P(905, 412), P(906, 396), P(1000, 356), P(1002, 338), P(945, 290)],
  [P(954, 240), P(975, 242), P(1076, 334), P(1072, 345)],
];
/** Franja verde con palmeras entre el paseo y el casino. */
export const PARK: V2[] = [
  P(816, 716), P(816, 596), P(850, 540), P(878, 480), P(900, 446), P(925, 424), P(970, 408), P(1075, 387), P(1092, 408),
  P(1010, 420), P(975, 446), P(925, 505), P(915, 550), P(905, 610), P(820, 716),
];

export const CASINO = { a: P(937, 545), b: P(1118, 440) } as const;
export const CHIRINGUITO = P(262, 640);

/** Zona jugable: SOLO la arena de esta esquina. */
export const PLAY_AREA: V2[] = [
  P(505, 500), P(566, 462), P(600, 432), P(626, 402), P(650, 355), P(662, 338), P(700, 300), P(738, 240), P(788, 194),
  P(806, 160), P(1000, 120), P(1100, 260), P(1058, 360), P(955, 380), P(895, 402), P(868, 434), P(852, 474),
  P(836, 512), P(812, 548), P(794, 586), P(790, 690), P(760, 690), P(735, 632), P(700, 650), P(668, 610), P(600, 610), P(560, 565),
];

export const SPAWN: V2 = P(780, 540);
/** Punto especial: arena firme, vista libre al Pacífico y la península a la izquierda. */
export const SPECIAL: V2 = [-9.2, -9.4];
/** Rumbo de la vista final (mar abierto, oeste-noroeste). */
export const SEA_DIR: V2 = [-0.857, -0.515];
/** Dirección hacia el sol al atardecer (azimut ≈ 297°, el del invierno iquiqueño). */
export const SUN_AZ: V2 = [-0.891, -0.454];
