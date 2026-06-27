import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from '../colors';
import { DESIGN_W, DESIGN_H, OVERLAY_ALPHAS, TYPO, canvasCenter } from '../../layout';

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

    this.titleText = new Text({ text: '', style: new TextStyle({ ...TYPO.heading, fill: 0xffffff }) });
    this.titleText.anchor.set(0.5);
    this.addChild(this.titleText);

    this.subtitleText = new Text({ text: '', style: new TextStyle({ ...TYPO.gameOverSub, fill: COLORS.textDim }) });
    this.subtitleText.anchor.set(0.5);
    this.addChild(this.subtitleText);

    this.hintText = new Text({ text: '刷新页面再来一局', style: new TextStyle({ ...TYPO.gameOverHint, fill: 0x666666 }) });
    this.hintText.anchor.set(0.5);
    this.addChild(this.hintText);
  }

  /** Show victory or defeat. */
  show(result: 'victory' | 'defeat', turnNumber: number): void {
    // Overlay
    this.overlay.clear();
    this.overlay.rect(0, 0, DESIGN_W, DESIGN_H).fill({ color: 0x000000, alpha: OVERLAY_ALPHAS.gameOver });

    if (result === 'victory') {
      this.titleText.text = '胜利！';
      this.titleText.style = new TextStyle({ ...TYPO.heading, fill: 0xffcc00 });
      this.subtitleText.text = `所有敌人已被击败 · 共 ${turnNumber} 回合`;
    } else {
      this.titleText.text = '败北..';
      this.titleText.style = new TextStyle({ ...TYPO.heading, fill: 0xcc3333 });
      this.subtitleText.text = `你倒下了 · 共 ${turnNumber} 回合`;
    }

    // Center everything
    const cx = canvasCenter.x;
    this.titleText.x = cx;
    this.titleText.y = 280;
    this.subtitleText.x = cx;
    this.subtitleText.y = 350;
    this.hintText.x = cx;
    this.hintText.y = 420;

    this.visible = true;
  }
}
