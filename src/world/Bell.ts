import { Group, LatheGeometry, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector2, DoubleSide } from 'three';
import type { Stage } from '../core/Stage';
import { makeBow } from './Gifts';

/** Chuông đồng treo trên cành. Dao động như con lắc tắt dần, mỗi lần chạm cộng thêm đà. */
export class Bell extends Group {
  private body = new Group();
  private clapper = new Group();
  private angle = 0;
  private speed = 0;

  constructor(stage: Stage) {
    super();
    const brass = new MeshStandardMaterial({ color: '#dca950', metalness: 0.92, roughness: 0.24, side: DoubleSide, envMapIntensity: 1.7 });
    const profile = ([
      [0, 0], [0.07, -0.005], [0.12, -0.03], [0.15, -0.08], [0.165, -0.16], [0.18, -0.26], [0.205, -0.34],
      [0.245, -0.405], [0.285, -0.44], [0.292, -0.462], [0.278, -0.47], [0.262, -0.462], [0.225, -0.41],
      [0.185, -0.34], [0.16, -0.25], [0.145, -0.1], [0, -0.03],
    ] as const).map(([x, y]) => new Vector2(x, y));
    const shell = new Mesh(new LatheGeometry(profile, 48), brass);
    const ring = new Mesh(new TorusGeometry(0.04, 0.012, 10, 24), brass);
    ring.position.y = 0.035;
    const groove = new Mesh(new TorusGeometry(0.19, 0.0055, 8, 48), brass);
    groove.rotation.x = Math.PI / 2;
    groove.position.y = -0.27;
    const ball = new Mesh(new SphereGeometry(0.052, 20, 14), brass);
    ball.position.y = -0.47;
    this.clapper.add(ball);
    this.body.add(shell, ring, groove, this.clapper);
    const velvet = new MeshStandardMaterial({ color: '#7a1628', roughness: 0.6, metalness: 0.05, side: DoubleSide, envMapIntensity: 0.9 });
    const bow = makeBow(velvet, 0.3, false);
    bow.rotation.x = 0.9;
    bow.position.set(0, 0.06, 0.06);
    this.add(this.body, bow);
    this.scale.setScalar(1.25);

    stage.onUpdate((dt) => {
      // Tích phân hai bước nhỏ cho ổn định khi khung hình chậm.
      for (let i = 0; i < 2; i++) {
        const h = dt / 2;
        this.speed += (-31 * Math.sin(this.angle) - this.speed * 0.85) * h;
        this.angle += this.speed * h;
      }
      this.body.rotation.z = this.angle;
      this.clapper.rotation.z = -this.angle * 1.5;
    });
  }

  strike() { this.speed += this.speed >= 0 ? 3.1 : -3.1; }
  reset() { this.angle = this.speed = 0; }
}
