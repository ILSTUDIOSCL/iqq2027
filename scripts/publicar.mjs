// Copia dist/ a la raíz del repositorio y comprueba que no falte nada.
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';

const fallar = (m) => { console.error(`\nERROR: ${m}\n`); process.exit(1); };
const html = readFileSync('dist/index.html', 'utf8');
if (html.includes('main.tsx')) fallar('dist/index.html apunta al código sin compilar.');
const rutas = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);
if (!rutas.some((r) => r.endsWith('.js')) || !rutas.some((r) => r.endsWith('.css'))) fallar('faltan el JavaScript o los estilos.');
if (/(?:src|href)="\/(?!\/)/.test(html)) fallar('hay rutas absolutas: no servirían dentro de un repositorio de GitHub Pages.');
for (const r of rutas) if (!existsSync(`dist/${r}`)) fallar(`falta ${r}`);

const archivos = readdirSync('dist/assets'), js = archivos.filter((a) => a.endsWith('.js')).map((a) => readFileSync(`dist/assets/${a}`, 'utf8')).join('');
for (const quien of ['el', 'ella']) {
  const glb = archivos.find((a) => a.startsWith(`${quien}-`) && a.endsWith('.glb'));
  if (!glb) fallar(`falta el modelo ${quien}.glb`);
  if (readFileSync(`dist/assets/${glb}`).subarray(0, 4).toString() !== 'glTF') fallar(`${glb} está dañado`);
  if (!js.includes(glb)) fallar(`el juego no hace referencia a ${glb}`);
}
const fotos = archivos.filter((a) => a.endsWith('.webp'));
if (fotos.length !== readdirSync('codigo/src/assets/texturas').length) fallar('faltan texturas del escenario.');
for (const f of fotos) if (!js.includes(f)) fallar(`el juego no hace referencia a ${f}`);
rmSync('assets', { recursive: true, force: true });
cpSync('dist', '.', { recursive: true });
writeFileSync('.nojekyll', '');
console.log('\nTodo en orden. Listo para subir: index.html y assets/');
for (const a of archivos) console.log(`  assets/${a}  ${(statSync(`assets/${a}`).size / 1024).toFixed(0)} KB`);
