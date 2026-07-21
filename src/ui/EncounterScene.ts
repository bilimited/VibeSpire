/**
 * EncounterScene — 遭遇事件的全屏 UI 场景。
 *
 * 显示事件对话框（标题 + 描述文本 + 选项按钮），玩家点击选项后
 * 通过 Promise 返回所选选项的 ID，由 GameDirector 处理结果。
 *
 * 生命周期：每次遭遇创建一个新实例，遭遇结束后销毁（同 BattleScene）。
 */

import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from './components/colors';
import { DESIGN_W, DESIGN_H, TYPO } from './layout';
import type { EncounterStage, EncounterChoice } from '../data/encounters/definitions';

/** 面板尺寸常量 */
const PANEL = { w: 700, h: 380 };
const BTN = { w: 460, h: 40, gap: 8 };

export class EncounterScene {
  readonly container: Container;

  private overlay: Graphics;
  private goldText: Text;
  private panelContainer: Container | null = null;
  private resolveChoice: ((choiceId: string) => void) | null = null;

  constructor() {
    this.container = new Container();
    this.container.visible = false;

    // Full-screen dark overlay — blocks clicks through
    this.overlay = new Graphics();
    this.overlay.rect(0, 0, DESIGN_W, DESIGN_H).fill({ color: 0x000000, alpha: 0.75 });
    this.overlay.eventMode = 'static';
    this.container.addChild(this.overlay);

    // Gold indicator (top-right corner)
    this.goldText = new Text({
      text: '',
      style: new TextStyle({ ...TYPO.body, fill: COLORS.textGold }),
    });
    this.goldText.anchor.set(1, 0);
    this.goldText.x = DESIGN_W - 24;
    this.goldText.y = 16;
    this.container.addChild(this.goldText);
  }

  show(): void {
    this.container.visible = true;
  }

  hide(): void {
    this.container.visible = false;
  }

  /**
   * Release all resources. Must be called before discarding this scene.
   */
  destroy(): void {
    this.container.destroy({ children: true });
  }

  /**
   * 显示一个遭遇阶段，等待玩家选择。
   * @returns 玩家所选选项的 ID
   */
  async showStage(
    stage: EncounterStage,
    validChoices: EncounterChoice[],
    gold: number,
  ): Promise<string> {
    // Clear previous panel
    if (this.panelContainer) {
      this.container.removeChild(this.panelContainer);
      this.panelContainer.destroy({ children: true });
    }

    this.panelContainer = new Container();
    const panelX = (DESIGN_W - PANEL.w) / 2;
    const panelY = Math.round(DESIGN_H * 0.25);

    // ── Panel background ──
    const panelBg = new Graphics();
    panelBg
      .roundRect(0, 0, PANEL.w, PANEL.h, 12)
      .fill({ color: COLORS.encounter.panel.fill, alpha: 0.95 })
      .stroke({ color: COLORS.encounter.panel.border, width: 2 });
    this.panelContainer.addChild(panelBg);

    // ── Title ──
    const titleStyle = new TextStyle({ ...TYPO.heading, fill: COLORS.encounter.title });
    const title = new Text({ text: stage.title, style: titleStyle });
    title.anchor.set(0.5, 0);
    title.x = PANEL.w / 2;
    title.y = 20;
    this.panelContainer.addChild(title);

    // ── Dialog text ──
    const textStyle = new TextStyle({
      ...TYPO.body,
      fill: COLORS.encounter.text,
      wordWrap: true,
      wordWrapWidth: PANEL.w - 48,
      lineHeight: 22,
    });
    const dialogText = new Text({ text: stage.text, style: textStyle });
    dialogText.anchor.set(0, 0);
    dialogText.x = 24;
    dialogText.y = 80;
    this.panelContainer.addChild(dialogText);

    // ── Choice buttons ──
    const btnStartY = PANEL.h - validChoices.length * (BTN.h + BTN.gap) - 20;
    const btnX = (PANEL.w - BTN.w) / 2;

    // Store resolve function before creating buttons
    const promise = new Promise<string>((resolve) => {
      this.resolveChoice = resolve;
    });

    validChoices.forEach((choice, i) => {
      const btn = this.createChoiceButton(choice.text, () => {
        if (this.resolveChoice) {
          const cb = this.resolveChoice;
          this.resolveChoice = null;
          cb(choice.id);
        }
      });
      btn.x = btnX;
      btn.y = btnStartY + i * (BTN.h + BTN.gap);
      this.panelContainer!.addChild(btn);
    });

    // ── Gold ──
    this.goldText.text = `💰 ${gold}`;

    this.panelContainer.x = panelX;
    this.panelContainer.y = panelY;
    this.container.addChild(this.panelContainer);
    this.container.visible = true;

    return promise;
  }

  // ═══════════════════════════════════════════════════════════════
  // Choice button factory
  // ═══════════════════════════════════════════════════════════════

  private createChoiceButton(text: string, onClick: () => void): Container {
    const btn = new Container();
    btn.eventMode = 'static';
    btn.cursor = 'pointer';

    const bg = new Graphics();
    bg
      .roundRect(0, 0, BTN.w, BTN.h, 6)
      .fill({ color: COLORS.encounter.choice.fill })
      .stroke({ color: COLORS.encounter.choice.border, width: 1 });
    btn.addChild(bg);

    const txtStyle = new TextStyle({ ...TYPO.body, fill: COLORS.encounter.choice.text });
    const txt = new Text({ text, style: txtStyle });
    txt.anchor.set(0.5, 0.5);
    txt.x = BTN.w / 2;
    txt.y = BTN.h / 2;
    btn.addChild(txt);

    // Hover effects
    btn.on('pointerover', () => {
      bg.clear();
      bg
        .roundRect(0, 0, BTN.w, BTN.h, 6)
        .fill({ color: COLORS.encounter.choice.hover })
        .stroke({ color: COLORS.encounter.choice.border, width: 1 });
    });
    btn.on('pointerout', () => {
      bg.clear();
      bg
        .roundRect(0, 0, BTN.w, BTN.h, 6)
        .fill({ color: COLORS.encounter.choice.fill })
        .stroke({ color: COLORS.encounter.choice.border, width: 1 });
    });
    btn.on('pointerdown', (e) => {
      e.stopPropagation();
      onClick();
    });

    return btn;
  }
}
