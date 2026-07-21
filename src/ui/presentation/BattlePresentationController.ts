import type { Container } from 'pixi.js';
import { CardZone } from '../../card/enums';
import type { CardInstance } from '../../card/instance';
import type { Character } from '../../character/base';
import type {
  AnyGameEvent,
  AttackedEvent,
  DamageTakenEvent,
  HpLostEvent,
} from '../../events';
import type { BattleScene } from '../BattleScene';
import { CARD, DESIGN_H, DESIGN_W } from '../layout';
import {
  EasingFunctions,
  call,
  delay,
  tween,
} from '../animation/UIAnimationQueue';
import type { CharacterVisualState } from './BattlePresentationTypes';

export class BattlePresentationController {
  private readonly cardGhosts = new Map<CardInstance, Container>();

  constructor(private readonly scene: BattleScene) {}

  handle(event: AnyGameEvent): void {
    switch (event.type) {
      case 'card_played':
        if (event.source === this.scene.gameCtx.player) {
          this.playCard(event.card, event.target);
        }
        break;
      case 'card_drawn':
        if (event.character === this.scene.gameCtx.player) {
          this.scene.animations.enqueue(this.scene.createHandReconcileAnimation(true));
        }
        break;
      case 'card_discarded':
        if (event.character === this.scene.gameCtx.player) {
          this.moveCard(event.card, CardZone.DISCARD_PILE);
        }
        break;
      case 'card_added':
        if (
          event.character === this.scene.gameCtx.player &&
          event.destinationZone === CardZone.HAND
        ) {
          this.scene.animations.enqueue(this.scene.createHandReconcileAnimation(true));
        }
        break;
      case 'card_moved':
        if (event.character === this.scene.gameCtx.player) {
          this.moveCard(event.card, event.toZone);
        }
        break;
      case 'card_exhausted':
        if (event.character === this.scene.gameCtx.player) {
          this.moveCard(event.card, CardZone.EXHAUST_PILE);
        }
        break;
      case 'card_removed':
        if (event.character === this.scene.gameCtx.player) {
          this.moveCard(event.card, CardZone.REMOVED);
        }
        break;
      case 'attack_started':
        this.attackWindup(event.source, event.target);
        break;
      case 'attacked':
        this.attackImpact(event);
        break;
      case 'damage_taken':
        if (event.damageType === 'indirect') this.indirectDamageImpact(event);
        break;
      case 'hp_lost':
        if (event.lossType === 'hp_loss') this.hpLossImpact(event);
        break;
      case 'block_gained':
        this.blockGain(event.character, event.amount, event.totalBlock);
        break;
      case 'enemy_killed':
        this.characterDeath(event.enemy);
        break;
      case 'battle_ended':
        this.scene.animations.enqueue(call(() => this.scene.markDirty('modal')));
        this.scene.animations.enqueue(delay(900));
        break;
    }
  }

  destroy(): void {
    for (const ghost of this.cardGhosts.values()) {
      ghost.removeFromParent();
      ghost.destroy({ children: true });
    }
    this.cardGhosts.clear();
  }

  private playCard(
    card: CardInstance,
    target: Character | Character[] | null,
  ): void {
    const ghost = this.scene.createPlayedCardGhost(card);
    this.scene.markDirty('player_stats');
    if (!ghost) {
      this.scene.animations.enqueue(delay(100));
      return;
    }

    this.cardGhosts.set(card, ghost);
    const fromX = ghost.x;
    const fromY = ghost.y;
    const targetCharacter = Array.isArray(target) ? target[0] ?? null : target;
    const targetCenter = targetCharacter
      ? this.scene.getCharacterCenter(targetCharacter)
      : null;
    const toX = DESIGN_W / 2 - CARD.w / 2;
    const toY = DESIGN_H / 2 - CARD.h / 2;
    const rotation = targetCenter && targetCenter.x < DESIGN_W / 2 ? -0.04 : 0.04;

    this.scene.animations.enqueue(tween(190, (progress) => {
      ghost.x = fromX + (toX - fromX) * progress;
      ghost.y = fromY + (toY - fromY) * progress;
      ghost.scale.set(1 + 0.16 * progress);
      ghost.rotation = rotation * progress;
    }, { easing: EasingFunctions.easeOutCubic }));
    this.scene.animations.enqueue(delay(70));
  }

  private moveCard(card: CardInstance, zone: CardZone): void {
    const ghost = this.cardGhosts.get(card) ?? this.scene.createPlayedCardGhost(card);
    this.cardGhosts.delete(card);
    const handReflow = this.scene.createHandReconcileAnimation();
    if (!ghost) {
      this.scene.animations.enqueue(handReflow);
      this.scene.animations.enqueue(call(() => this.scene.markDirty('pile')));
      return;
    }

    const destination = this.scene.getCardDestination(zone);
    const fromX = ghost.x;
    const fromY = ghost.y;
    const fromScale = ghost.scale.x;
    const fromRotation = ghost.rotation;
    this.scene.animations.enqueueParallel([
      tween(230, (progress) => {
        ghost.x = fromX + (destination.x - fromX) * progress;
        ghost.y = fromY + (destination.y - fromY) * progress;
        ghost.scale.set(fromScale + (0.25 - fromScale) * progress);
        ghost.alpha = 1 - progress;
        ghost.rotation = fromRotation + progress * 0.35;
      }, {
        easing: EasingFunctions.easeInOutCubic,
        onComplete: () => {
          ghost.removeFromParent();
          ghost.destroy({ children: true });
        },
        onCancel: () => {
          ghost.removeFromParent();
          ghost.destroy({ children: true });
        },
      }),
      handReflow,
    ]);
    this.scene.animations.enqueue(call(() => this.scene.markDirty('pile')));
  }

  private attackWindup(source: Character, target: Character): void {
    let display: Container | null = null;
    let originX = 0;
    const sourceCenter = this.scene.getCharacterCenter(source);
    const targetCenter = this.scene.getCharacterCenter(target);
    const direction = sourceCenter && targetCenter && targetCenter.x < sourceCenter.x ? -1 : 1;

    this.scene.animations.enqueue(tween(170, (progress) => {
      if (!display) return;
      display.x = originX + Math.sin(progress * Math.PI) * 18 * direction;
    }, {
      easing: EasingFunctions.easeInOutCubic,
      onStart: () => {
        display = this.scene.getCharacterDisplay(source);
        originX = display?.x ?? 0;
      },
      onComplete: () => {
        if (display) display.x = originX;
      },
      onCancel: () => {
        if (display) display.x = originX;
      },
    }));
  }

  private attackImpact(event: AttackedEvent): void {
    const before: CharacterVisualState = {
      hp: event.remainingHp + event.hpLost,
      maxHp: event.target.maxHp,
      block: event.remainingBlock + event.blocked,
      alive: event.remainingHp + event.hpLost > 0,
    };
    const after: CharacterVisualState = {
      hp: event.remainingHp,
      maxHp: event.target.maxHp,
      block: event.remainingBlock,
      alive: event.remainingHp > 0,
    };
    this.enqueueImpact(event.target, before, after, event.hpLost, event.blocked);
  }

  private indirectDamageImpact(event: DamageTakenEvent): void {
    const before: CharacterVisualState = {
      hp: event.remainingHp + event.amount,
      maxHp: event.target.maxHp,
      block: event.remainingBlock + event.blocked,
      alive: event.remainingHp + event.amount > 0,
    };
    const after: CharacterVisualState = {
      hp: event.remainingHp,
      maxHp: event.target.maxHp,
      block: event.remainingBlock,
      alive: event.remainingHp > 0,
    };
    this.enqueueImpact(event.target, before, after, event.amount, event.blocked);
  }

  private hpLossImpact(event: HpLostEvent): void {
    const current: CharacterVisualState = {
      hp: event.remainingHp,
      maxHp: event.character.maxHp,
      block: event.character.block,
      alive: event.remainingHp > 0,
    };
    const before: CharacterVisualState = {
      ...current,
      hp: event.remainingHp + event.amount,
      alive: event.remainingHp + event.amount > 0,
    };
    const after: CharacterVisualState = {
      ...current,
      hp: event.remainingHp,
      alive: event.remainingHp > 0,
    };
    this.enqueueImpact(event.character, before, after, event.amount, 0);
  }

  private blockGain(character: Character, amount: number, totalBlock: number): void {
    const current: CharacterVisualState = {
      hp: character.hp,
      maxHp: character.maxHp,
      block: totalBlock,
      alive: character.isAlive,
    };
    const before = { ...current, block: Math.max(0, totalBlock - amount) };
    const after = { ...current, block: totalBlock };
    const position = this.scene.getCharacterCenter(character);
    this.scene.animations.enqueue(tween(220, (progress) => {
      this.scene.setCharacterVisualState(character, {
        ...after,
        block: Math.round(before.block + (after.block - before.block) * progress),
      });
    }, {
      easing: EasingFunctions.easeOutCubic,
      onStart: () => {
        if (position) this.scene.floatingNumbers.spawnBlock(position.x, position.y, amount);
      },
      onComplete: () => this.scene.setCharacterVisualState(character, after),
    }));
  }

  private enqueueImpact(
    character: Character,
    before: CharacterVisualState,
    after: CharacterVisualState,
    hpLost: number,
    blocked: number,
  ): void {
    const position = this.scene.getCharacterCenter(character);
    let display: Container | null = null;
    let originX = 0;

    this.scene.animations.enqueue(tween(300, (progress) => {
      this.scene.setCharacterVisualState(character, {
        ...after,
        hp: Math.round(before.hp + (after.hp - before.hp) * progress),
        block: Math.round(before.block + (after.block - before.block) * progress),
        alive: progress < 1 ? before.alive : after.alive,
      });
      if (display) {
        display.x = originX + Math.sin(progress * Math.PI * 6) * 7 * (1 - progress);
      }
    }, {
      easing: EasingFunctions.easeOutCubic,
      onStart: () => {
        this.scene.setCharacterVisualState(character, before);
        display = this.scene.getCharacterDisplay(character);
        originX = display?.x ?? 0;
        if (position) {
          if (hpLost > 0) this.scene.floatingNumbers.spawnDamage(position.x, position.y, hpLost);
          else if (blocked > 0) this.scene.floatingNumbers.spawnBlocked(position.x, position.y);
        }
        const magnitude = hpLost > 0 ? hpLost : blocked;
        if (magnitude > 0) {
          this.scene.screenShake.trigger(Math.min(4 + magnitude * 0.65, 15), 230);
        }
      },
      onComplete: () => {
        if (display) display.x = originX;
        this.scene.setCharacterVisualState(character, after);
      },
      onCancel: () => {
        if (display) display.x = originX;
      },
    }));
  }

  private characterDeath(character: Character): void {
    let display: Container | null = null;
    this.scene.animations.enqueue(tween(280, (progress) => {
      if (!display) return;
      display.alpha = 1 - progress * 0.55;
      display.scale.set(1 - progress * 0.04);
    }, {
      easing: EasingFunctions.easeOutCubic,
      onStart: () => {
        display = this.scene.getCharacterDisplay(character);
        this.scene.screenShake.trigger(13, 320);
      },
      onComplete: () => {
        if (display) {
          display.alpha = 1;
          display.scale.set(1);
        }
        this.scene.setCharacterVisualState(character, {
          ...this.scene.getCharacterVisualState(character),
          hp: 0,
          alive: false,
        });
      },
      onCancel: () => {
        if (display) {
          display.alpha = 1;
          display.scale.set(1);
        }
      },
    }));
  }
}
