import { gsap } from 'gsap';
import { Rig } from './core/Rig';
import { Sound } from './core/audio';
import { Stage } from './core/Stage';
import { Director } from './story/Director';
import { showFallback } from './ui/fallback';
import { Ui } from './ui/Ui';
import { World } from './world/World';

export async function start(progress: (p: number) => void) {
  const app = document.getElementById('app')!;
  const canvas = document.getElementById('scene') as HTMLCanvasElement;
  const stage = new Stage(canvas);
  const rig = new Rig(stage, app);
  const world = new World(stage);
  progress(0.85);
  const ui = new Ui(stage, rig);
  const sound = new Sound();
  const director = new Director(stage, rig, world, ui, sound);

  // Biên dịch shader trước khi hạ màn, để cảnh đầu không khựng.
  await stage.renderer.compileAsync(stage.scene, stage.camera);
  stage.camera.position.set(0, 4, 26);
  stage.camera.lookAt(0, 4, 0);
  world.lightTree();
  stage.warmUp();
  progress(1);

  // Mất ngữ cảnh WebGL và không khôi phục được: chuyển sang bản đọc.
  let lost = 0;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    stage.stop();
    lost = window.setTimeout(() => { director.dispose(); showFallback(app); }, 4000);
  });
  // Môi trường phản chiếu được dựng trên GPU nên mất theo ngữ cảnh: tải lại là cách chắc chắn nhất.
  canvas.addEventListener('webglcontextrestored', () => { clearTimeout(lost); location.reload(); });
  document.addEventListener('visibilitychange', () => sound.suspend(document.hidden));

  ui.story.hidden = false;
  ui.controls.hidden = false;
  stage.start();
  director.begin();
  if (import.meta.env.DEV) Object.assign(window, { __letter: { stage, rig, world, ui, director, sound, gsap } });
}
