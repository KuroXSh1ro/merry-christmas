import './styles/main.css';
import { showFallback } from './ui/fallback';

const app = document.getElementById('app')!;
const loading = document.getElementById('loading')!;
const progress = (p: number) => loading.style.setProperty('--p', String(p));

function hasWebGL2(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

/** Canvas chỉ vẽ đúng chữ khi font đã sẵn sàng, gồm cả phần dấu tiếng Việt. */
async function loadFonts() {
  const sample = 'Giáng sinh ấm ạ đ ư 24';
  const faces = ["20px 'Charm'", "20px 'Old Standard TT'", "italic 20px 'Old Standard TT'"];
  const all = Promise.all(faces.map((f) => document.fonts.load(f, sample)));
  await Promise.race([all, new Promise((r) => setTimeout(r, 6000))]);
}

async function boot() {
  progress(0.15);
  if (!hasWebGL2()) return showFallback(app);
  try {
    const [{ start }] = await Promise.all([import('./experience'), loadFonts()]);
    progress(0.6);
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 40)));
    await start(progress);
    loading.classList.add('done');
    setTimeout(() => loading.remove(), 1300);
  } catch (err) {
    console.error('Không dựng được cảnh 3D, chuyển sang bản đọc.', err);
    showFallback(app);
  }
}

void boot();
