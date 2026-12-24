import {
  BackSide, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, PMREMGenerator, PointLight,
  Scene, SphereGeometry, SpotLight, Vector3,
} from 'three';
import { GIFTS } from '../content';
import { seeded } from '../core/shared';
import type { Stage } from '../core/Stage';
import { Bell } from './Bell';
import { Envelope } from './Envelope';
import { Cabin, Meteors, Train } from './Extras';
import { Forest } from './Forest';
import { Gift } from './Gifts';
import { Letter } from './Letter';
import { Sky } from './Sky';
import { Snow } from './Snow';
import { createTerrain } from './Terrain';
import { Tree, treeRadius } from './Tree';

/** Phòng phản chiếu tối giản: đêm xanh, vài mảng sáng ấm và chấm đèn, để kim loại có gì mà soi. */
function environment(stage: Stage) {
  const room = new Scene();
  room.add(new Mesh(new SphereGeometry(20, 24, 16), new MeshBasicMaterial({ color: '#0a1d18', side: BackSide })));
  const blob = (x: number, y: number, z: number, r: number, color: string, power: number) => {
    const m = new Mesh(new SphereGeometry(r, 12, 8), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }));
    m.position.set(x, y, z);
    room.add(m);
  };
  blob(-8, 9, 7, 3.2, '#ffdcae', 6);
  blob(10, 5, 6, 1.7, '#ffb872', 5);
  blob(-11, 3, -8, 3.2, '#8fc4b2', 1.6);
  blob(2, 14, -6, 3, '#a9d4c6', 1.4);
  blob(0, -13, 0, 8, '#6d7f77', 0.5);
  const rnd = seeded(66);
  for (let i = 0; i < 46; i++) {
    const a = rnd() * 6.28, y = -5 + rnd() * 13;
    blob(Math.cos(a) * 13, y, Math.sin(a) * 13, 0.2 + rnd() * 0.22, '#ffc583', 13);
  }
  const pmrem = new PMREMGenerator(stage.renderer);
  const map = pmrem.fromScene(room, 0.012).texture;
  pmrem.dispose();
  room.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshBasicMaterial).dispose(); } });
  return map;
}

export class World {
  readonly envelope = new Envelope();
  /** Nhịp trôi nhẹ của phong bì khi đang chờ, tách khỏi transform do timeline điều khiển. */
  readonly floater = new Group();
  readonly float = { amount: 0 };
  readonly letter = new Letter();
  readonly tree: Tree;
  readonly gifts: Gift[];
  readonly bell: Bell;
  readonly train: Train;
  readonly cabin: Cabin;
  readonly meteors: Meteors;
  readonly snow: Snow;
  readonly key = new SpotLight('#ffe2b8', 0, 0, 0.6, 1, 2);
  readonly starLight = new PointLight('#ffbe6b', 0, 16, 2);
  readonly treeLight = new PointLight('#ffad60', 0, 20, 2);
  readonly bellAt: Vector3;

  constructor(readonly stage: Stage) {
    const { scene } = stage;
    scene.environment = environment(stage);
    scene.environmentIntensity = 0.55;

    const h = 0.33, a = 0.5;
    const r = treeRadius(h) * 1.04 + 0.12;
    this.bellAt = new Vector3(Math.sin(a) * r, 3.02, Math.cos(a) * r);

    this.tree = new Tree(stage, this.bellAt);
    this.gifts = GIFTS.map((g) => new Gift(g.id, stage));
    this.bell = new Bell(stage);
    this.bell.position.copy(this.bellAt);
    this.bell.rotation.y = a;
    this.train = new Train(stage);
    this.cabin = new Cabin(stage);
    this.meteors = new Meteors(stage);
    this.snow = new Snow(stage);

    scene.add(new HemisphereLight('#8dbab4', '#16282a', 0.7));
    const moon = new DirectionalLight('#b4d6d8', 1.35);
    moon.position.set(-14, 17, -13);
    scene.add(moon);

    this.key.castShadow = true;
    this.key.shadow.mapSize.set(stage.lite ? 1024 : 2048, stage.lite ? 1024 : 2048);
    this.key.shadow.radius = 5;
    scene.add(this.key, this.key.target, this.starLight, this.treeLight);
    this.treeLight.position.set(0.4, 2.9, 5.6);

    this.floater.add(this.envelope);
    scene.add(
      new Sky(stage), createTerrain(), new Forest(stage), this.tree, this.tree.star, ...this.gifts, this.bell,
      this.train, this.cabin, this.meteors, this.snow, this.floater, this.letter,
    );
    stage.onUpdate((_dt, t) => {
      const k = this.float.amount;
      this.floater.position.set(Math.sin(t * 0.7) * 0.02 * k, Math.sin(t * 1.05) * 0.035 * k, 0);
      this.letter.deform();
    });
  }

  /** Đèn rọi lá thư: góc hẹp, gần, bóng đổ rõ từng lớp giấy. */
  lightLetter(z: number, y: number, cameraZ: number) {
    this.key.position.set(-4.2, y + 5.6, cameraZ + 5.5);
    this.key.target.position.set(0, y, z);
    this.key.angle = 0.3;
    this.key.color.set('#fff6ea');
    this.configureShadow(5, 24, -0.0006);
    this.castTree(false);
  }

  /** Cường độ cần thiết để một vật ở độ sâu z luôn nhận cùng một độ rọi, trên mọi cỡ màn hình. */
  keyFor(z: number, y: number, lux: number) {
    const p = this.key.position;
    return lux * (p.x * p.x + (p.y - y) ** 2 + (p.z - z) ** 2);
  }

  /** Cùng ngọn đèn đó, dời ra xa để rọi cây và đổ bóng lên tuyết. */
  lightTree() {
    this.key.position.set(-8.5, 13, 12.5);
    this.key.target.position.set(0, 1.6, 0.6);
    this.key.angle = 0.52;
    this.key.color.set('#d3e6dc');
    this.configureShadow(6, 34, -0.0012);
    this.castTree(true);
  }

  private configureShadow(near: number, far: number, bias: number) {
    this.key.shadow.camera.near = near;
    this.key.shadow.camera.far = far;
    this.key.shadow.bias = bias;
    this.key.shadow.camera.updateProjectionMatrix();
    this.key.target.updateMatrixWorld();
    this.stage.refreshShadows();
  }

  /** Cây và quà chỉ có mặt từ lúc tờ thư đã che kín giữa khung hình, để không lộ trước. */
  showTree(on: boolean) {
    for (const o of [this.tree, this.bell, ...this.gifts]) o.visible = on;
  }

  private castTree(on: boolean) {
    for (const g of [this.tree, ...this.gifts]) g.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.userData.cast ??= o.castShadow;
      o.castShadow = on && (o.userData.cast as boolean);
    });
  }

  reset() {
    this.showTree(false);
    this.envelope.reset();
    this.letter.reset();
    this.gifts.forEach((g) => g.reset());
    this.bell.reset();
    this.train.reset();
    this.cabin.reset();
    this.meteors.reset();
    this.tree.paper.t = 0;
    this.tree.star.visible = false;
    this.tree.star.material.emissiveIntensity = 0;
    this.snow.speed = 1;
    this.snow.amount.value = 0.42;
  }
}
