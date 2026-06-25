import { Application, Container } from 'pixi.js';
import { DESIGN_W, DESIGN_H, setUIScale } from './layout';

export class PixiApp {
  readonly app: Application;
  readonly stage: Container;
  private resizePending = false;

  constructor() {
    this.app = new Application();
    this.stage = this.app.stage;
  }

  async init(): Promise<void> {
    await this.app.init({
      width: DESIGN_W,
      height: DESIGN_H,
      background: '#0a0a0f',
      antialias: true,
      resolution: 1,
      autoDensity: false,
    });

    const root = document.getElementById('app');
    if (!root) throw new Error('#app element not found');
    root.appendChild(this.app.canvas);

    this.setupResize();

    // Detect mobile / small viewport and scale UI elements up for readability.
    // Must run BEFORE BattleScene creates any components (see src/ui/index.ts).
    const isMobile =
      window.innerWidth < 768 || 'ontouchstart' in window;
    setUIScale(isMobile ? 1.15 : 1.0);
  }

  /** Scale canvas via CSS to fit viewport while keeping 1280×720 aspect ratio.
   *  Uses window.innerWidth/Height (not parent client dimensions, which can be 0
   *  with absolutely-positioned canvas). Debounced via rAF to avoid layout thrash. */
  private setupResize(): void {
    const apply = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (vw <= 0 || vh <= 0) return;

      const scale = Math.min(vw / DESIGN_W, vh / DESIGN_H);
      const cw = Math.round(DESIGN_W * scale);
      const ch = Math.round(DESIGN_H * scale);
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
