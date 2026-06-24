import { Application, Container } from 'pixi.js';

export class PixiApp {
  readonly app: Application;
  readonly stage: Container;
  private readonly DESIGN_W = 1280;
  private readonly DESIGN_H = 720;
  private resizePending = false;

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
      resolution: 1,
      autoDensity: false,
    });

    const root = document.getElementById('app');
    if (!root) throw new Error('#app element not found');
    root.appendChild(this.app.canvas);

    this.setupResize();
  }

  /** Scale canvas via CSS to fit viewport while keeping 1280×720 aspect ratio.
   *  Uses window.innerWidth/Height (not parent client dimensions, which can be 0
   *  with absolutely-positioned canvas). Debounced via rAF to avoid layout thrash. */
  private setupResize(): void {
    const apply = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (vw <= 0 || vh <= 0) return;

      const scale = Math.min(vw / this.DESIGN_W, vh / this.DESIGN_H);
      const cw = Math.round(this.DESIGN_W * scale);
      const ch = Math.round(this.DESIGN_H * scale);
      const left = Math.round((vw - cw) / 2);
      const top = Math.round((vh - ch) / 2);

      const s = this.app.canvas.style;
      s.width = `${cw}px`;
      s.height = `${ch}px`;
      s.position = 'absolute';
      s.left = `${left}px`;
      s.top = `${top}px`;
      s.margin = '0';
    };

    const onResize = () => {
      if (!this.resizePending) {
        this.resizePending = true;
        requestAnimationFrame(() => {
          apply();
          this.resizePending = false;
        });
      }
    };
    window.addEventListener('resize', onResize);
    // Also handle orientation change on mobile
    window.addEventListener('orientationchange', () => setTimeout(onResize, 50));
    apply();
  }
}
