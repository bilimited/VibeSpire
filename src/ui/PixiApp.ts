import { Application, Container } from 'pixi.js';

export class PixiApp {
  readonly app: Application;
  readonly stage: Container;
  private readonly DESIGN_W = 1280;
  private readonly DESIGN_H = 720;

  constructor() {
    this.app = new Application();
    this.stage = this.app.stage;
  }

  async init(): Promise<void> {
    await this.app.init({
      width: this.DESIGN_W,
      height: this.DESIGN_H,
      background: '#0a0a0f',
      antialias: true,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
    });

    const root = document.getElementById('app');
    if (!root) throw new Error('#app element not found');
    root.appendChild(this.app.canvas);

    this.setupResize();
  }

  /** Scale canvas via CSS to fit viewport while keeping 1280×720 aspect ratio. */
  private setupResize(): void {
    const apply = () => {
      const parent = this.app.canvas.parentElement;
      if (!parent) return;
      const pw = parent.clientWidth;
      const ph = parent.clientHeight;
      const scale = Math.min(pw / this.DESIGN_W, ph / this.DESIGN_H);
      const cw = this.DESIGN_W * scale;
      const ch = this.DESIGN_H * scale;
      const s = this.app.canvas.style;
      s.width = `${cw}px`;
      s.height = `${ch}px`;
      s.position = 'absolute';
      s.left = `${(pw - cw) / 2}px`;
      s.top = `${(ph - ch) / 2}px`;
    };
    window.addEventListener('resize', apply);
    apply();
  }
}
