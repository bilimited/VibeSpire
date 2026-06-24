import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from './colors';

const OVERLAY_ALPHA = 0.8;
const TITLE_STYLE = new TextStyle({ fontSize: 48, fill: 0xffffff, fontFamily: 'Arial, sans-serif', fontWeight: 'bold' });
const SUB_STYLE = new TextStyle({ fontSize: 20, fill: COLORS.textDim, fontFamily: 'Arial, sans-serif' });
const HINT_STYLE = new TextStyle({ fontSize: 14, fill: 0x666666, fontFamily: 'Arial, sans-serif' });

/** Victory / Defeat full-screen overlay. */
export class GameOverScreen extends Container {
  private overlay: Graphics;
  private titleText: Text;
  private subtitleText: Text;
  private hintText: Text;

  constructor() {
    super();
    this.visible = false;

    this.overlay = new Graphics();
    this.overlay.eventMode = 'static'; // block clicks
    this.addChild(this.overlay);

    this.titleText = new Text({ text: '', style: TITLE_STYLE });
    this.titleText.anchor.set(0.5);
    this.addChild(this.titleText);

    this.subtitleText = new Text({ text: '', style: SUB_STYLE });
    this.subtitleText.anchor.set(0.5);
    this.addChild(this.subtitleText);

    this.hintText = new Text({ text: '刷新页面再来一局', style: HINT_STYLE });
    this.hintText.anchor.set(0.5);
    this.addChild(this.hintText);
  }

  /** Show victory or defeat. */
  show(result: 'victory' | 'defeat', turnNumber: number): void {
    // Overlay
    this.overlay.clear();
    this.overlay.rect(0, 0, 1280, 720).fill({ color: 0x000000, alpha: OVERLAY_ALPHA });

    if (result === 'victory') {
      this.titleText.text = '胜 利 !';
      this.titleText.style = new TextStyle({ ...TITLE_STYLE, fill: 0xffcc00 });
      this.subtitleText.text = `所有敌人已被击败 · 第 ${turnNumber} 回合`;
    } else {
      this.titleText.text = '败 北...';
      this.titleText.style = new TextStyle({ ...TITLE_STYLE, fill: 0xcc3333 });
      this.subtitleText.text = `你倒下了 · 第 ${turnNumber} 回合`;
    }

    // Center everything
    this.titleText.x = 640;
    this.titleText.y = 280;
    this.subtitleText.x = 640;
    this.subtitleText.y = 350;
    this.hintText.x = 640;
    this.hintText.y = 420;

    this.visible = true;
  }
}
