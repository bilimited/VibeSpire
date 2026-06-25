import chalk from 'chalk';
import * as readline from 'node:readline';
import { stdin, stdout } from 'node:process';
import { BattlePhase } from '../battle/state';
import { BattleEngine } from '../battle/engine';
import { CardType, TargetType, CardZone } from '../card/enums';
import { PowerDuration } from '../power/base';
import { PromptType, type PlayerPrompt, type ChoiceResult } from '../core/prompt';
import type { GameContext } from '../core/context';
import type { CardInstance } from '../card/instance';
import type { Character } from '../character/base';

// ═══════════════════════════════════════════════════════════════
// 交互式战斗控制台
// ═══════════════════════════════════════════════════════════════

// Async readline helper — works in Termux without perl/stty
function createReader(): { question: (query: string) => Promise<string>; close: () => void } {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  return {
    question: (query: string): Promise<string> =>
      new Promise((resolve) => rl.question(query, resolve)),
    close: () => rl.close(),
  };
}

export class BattleConsole {
  private ctx: GameContext;
  private engine: BattleEngine;
  private maxLogLines = 16;
  private reader = createReader();

  constructor(ctx: GameContext, engine: BattleEngine) {
    this.ctx = ctx;
    this.engine = engine;
    engine.setPromptHandler((p) => this.handlePlayerPrompt(p));
  }

  /** Close the readline interface (call after battle ends). */
  close(): void {
    this.reader.close();
  }

  // ── 渲染 ─────────────────────────────────────────────

  private render(warning = ''): void {
    console.clear();

    const turn = this.ctx.battle_state.turnNumber;
    const phase =
      this.ctx.battle_state.phase === BattlePhase.PLAYER_TURN
        ? chalk.cyan('玩家回合')
        : this.ctx.battle_state.phase === BattlePhase.COMPANION_TURN
        ? chalk.green('同伴回合')
        : chalk.magenta('敌人回合');

    console.log(
      chalk.cyan('══════') +
        chalk.bold.cyan(' CCRPG 交互战斗 ') +
        chalk.yellow(`· 第 ${turn} 回合`) +
        ` · ${phase}` +
        chalk.cyan(' ══════'),
    );
    console.log();

    this.renderCharacters();
    console.log();
    this.renderHand();
    console.log();
    this.renderLog();

    if (warning) {
      console.log(chalk.red(`\n  ! ${warning}`));
    }
  }

  private renderCharacters(): void {
    const p = this.ctx.player;

    // Player
    console.log(
      `  ${chalk.bold.cyan(p.name)}  ` +
        `${chalk.red('HP:')} ${p.hp}/${p.maxHp}  ` +
        `${chalk.blue('格挡:')} ${p.block}  ` +
        `${chalk.yellow('能量:')} ${p.energy}/${p.maxEnergy}  ` +
        chalk.dim(`抽牌堆: ${p.drawPile.length}  弃牌堆: ${p.discardPile.length}`),
    );
    const pPowers = this.formatPowers(p);
    if (pPowers) console.log(chalk.dim(`    Power: ${pPowers}`));

    // Companions
    for (const c of this.ctx.companions) {
      const deadMark = c.isAlive ? '' : chalk.bold.red(' [阵亡]');
      console.log(
        `  ${chalk.bold.green(c.name)}${deadMark}  ` +
          `${chalk.red('HP:')} ${Math.max(0, c.hp)}/${c.maxHp}  ` +
          `${chalk.blue('格挡:')} ${c.block}  ` +
          `${chalk.magenta('意图:')} ${c.nextIntent?.description ?? '-'}`,
      );
      const cPowers = this.formatPowers(c);
      if (cPowers) console.log(chalk.dim(`    Power: ${cPowers}`));
    }

    // Enemies
    for (const e of this.ctx.enemies) {
      const deadMark = e.isAlive ? '' : chalk.bold.red(' [阵亡]');
      console.log(
        `  ${chalk.bold.magenta(e.name)}${deadMark}  ` +
          `${chalk.red('HP:')} ${Math.max(0, e.hp)}/${e.maxHp}  ` +
          `${chalk.blue('格挡:')} ${e.block}  ` +
          `${chalk.magenta('意图:')} ${e.nextIntent?.description ?? '-'}`,
      );
      const ePowers = this.formatPowers(e);
      if (ePowers) console.log(chalk.dim(`    Power: ${ePowers}`));
    }
  }

  private formatPowers(character: Character): string {
    if (character.powers.length === 0) return '';
    return character.powers
      .map((pw) => {
        let dur = '';
        if (
          pw.duration === PowerDuration.TURNS &&
          pw.turnsRemaining > 0
        ) {
          dur = ` (${pw.turnsRemaining}回合)`;
        }
        return `${chalk.magenta(pw.name)} x${pw.amount}${dur}`;
      })
      .join('  ');
  }

  private renderHand(): void {
    const hand = this.ctx.player.hand;
    console.log(chalk.dim('────────────────── 手牌 ──────────────────'));

    if (hand.length === 0) {
      console.log(chalk.dim('  (手牌为空)'));
      return;
    }

    const lines: string[] = [];
    let row: string[] = [];
    const maxPerRow = 4;

    for (let i = 0; i < hand.length; i++) {
      const card = hand[i]!;
      const n = i + 1;

      const affordable = card.currentCost <= this.ctx.player.energy;
      const costStr = affordable
        ? chalk.yellow(`${card.currentCost}费`)
        : chalk.red(`${card.currentCost}费`);

      let nameStr: string;
      if (!card.definition.playable) {
        nameStr = chalk.dim(card.name);
      } else if (card.definition.cardType === CardType.POWER) {
        nameStr = chalk.bold.magenta(card.name);
      } else if (card.definition.cardType === CardType.ATTACK) {
        nameStr = chalk.bold.red(card.name);
      } else {
        nameStr = chalk.bold.cyan(card.name);
      }

      const icon = targetIcon(card.definition.targetType);
      row.push(
        `${chalk.bold.white(`[${n}]`)} ${nameStr} ${icon}(${costStr})`,
      );

      if (row.length >= maxPerRow) {
        lines.push('  ' + row.join('    '));
        row = [];
      }
    }
    if (row.length > 0) {
      lines.push('  ' + row.join('    '));
    }

    console.log(lines.join('\n'));

    const tips =
      hand
        .slice(0, 6)
        .map((_, i) => chalk.bold.white(`[${i + 1}]`) + ' 打出')
        .join('  ') + `  ${chalk.bold.white('[e]')} 结束回合`;
    console.log('\n  ' + tips);
  }

  private renderLog(): void {
    const entries = this.ctx.log.getFiltered({ limit: this.maxLogLines });
    if (entries.length === 0) return;
    console.log(chalk.dim('────────────────── 战斗日志 ──────────────────'));
    for (const entry of entries) {
      const line = entry.segments
        .map((seg) =>
          seg.color ? chalk.hex(seg.color)(seg.text) : seg.text,
        )
        .join('');
      console.log(line);
    }
  }

  // ── 目标选择 ─────────────────────────────────────────

  private async pickEnemyTarget(_card: CardInstance): Promise<Character | null> {
    const alive = this.ctx.enemies.filter((e) => e.isAlive);
    if (alive.length === 0) return null;
    if (alive.length === 1) return alive[0]!;

    console.log();
    for (let i = 0; i < alive.length; i++) {
      const e = alive[i]!;
      console.log(
        `  ${chalk.bold.white(`[${i + 1}]`)} ${chalk.magenta(e.name)} ` +
          `${chalk.red(`HP: ${e.hp}/${e.maxHp}`)}  ` +
          `${chalk.blue(`格挡: ${e.block}`)}`,
      );
    }

    while (true) {
      const choice = (await this.reader.question('  选择目标: ')) || '1';
      const idx = parseInt(choice) - 1;
      if (idx >= 0 && idx < alive.length) return alive[idx]!;
      console.log(chalk.red('  无效选择'));
    }
  }

  // ── 玩家选择处理 ─────────────────────────────────────

  private async handlePlayerPrompt(prompt: PlayerPrompt): Promise<ChoiceResult> {
    // Simple "click to continue" between enemy turns
    if (prompt.promptType === PromptType.CONTINUE) {
      console.log(chalk.yellow(`\n  —— ${prompt.message} ——`));
      await this.reader.question('  按 Enter 继续...');
      return { prompt, chosenCards: [] };
    }

    const zoneNames: Record<string, string> = {
      [PromptType.CHOOSE_FROM_HAND]: '手牌',
      [PromptType.CHOOSE_FROM_DRAW_PILE]: '抽牌堆',
      [PromptType.CHOOSE_FROM_DISCARD]: '弃牌堆',
      [PromptType.CHOOSE_FROM_EXHAUST]: '消耗堆',
    };
    const zoneName = zoneNames[prompt.promptType] ?? '?';

    let available = this.getCardsForPrompt(prompt);
    if (available.length === 0) {
      return { prompt, chosenCards: [] };
    }

    if (prompt.filter) {
      available = available.filter(prompt.filter);
    }
    if (available.length === 0) {
      return { prompt, chosenCards: [] };
    }

    this.renderChoice(prompt, available, zoneName);
    const chosen = await this.inputChoice(prompt, available);
    return { prompt, chosenCards: chosen };
  }

  private getCardsForPrompt(prompt: PlayerPrompt): CardInstance[] {
    let zone: CardZone;
    switch (prompt.promptType) {
      case PromptType.CHOOSE_FROM_HAND:     zone = CardZone.HAND; break;
      case PromptType.CHOOSE_FROM_DRAW_PILE: zone = CardZone.DRAW_PILE; break;
      case PromptType.CHOOSE_FROM_DISCARD:  zone = CardZone.DISCARD_PILE; break;
      case PromptType.CHOOSE_FROM_EXHAUST:  zone = CardZone.EXHAUST_PILE; break;
      default: return [];
    }
    return [...prompt.source.getCardsInZone(zone)];
  }

  private renderChoice(
    prompt: PlayerPrompt,
    available: CardInstance[],
    zoneName: string,
  ): void {
    console.log();
    let title = chalk.bold.yellow(prompt.message);
    if (prompt.minChoices === prompt.maxChoices) {
      title += chalk.dim(` (选 ${prompt.minChoices} 张)`);
    } else {
      title += chalk.dim(
        ` (选 ${prompt.minChoices}-${prompt.maxChoices} 张)`,
      );
    }
    console.log(`  ${title}`);

    for (let i = 0; i < available.length; i++) {
      const card = available[i]!;
      const colorFn = cardTypeColor(card.definition.cardType);
      console.log(
        `  ${chalk.bold.white(`[${i + 1}]`)} ${colorFn(card.name)} ${chalk.dim(`(${card.definition.cardType})`)}`,
      );
    }
  }

  private async inputChoice(
    prompt: PlayerPrompt,
    available: CardInstance[],
  ): Promise<CardInstance[]> {
    if (prompt.maxChoices === 1) {
      return this.inputSingleChoice(prompt, available);
    }
    return this.inputMultiChoice(prompt, available);
  }

  private async inputSingleChoice(
    prompt: PlayerPrompt,
    available: CardInstance[],
  ): Promise<CardInstance[]> {
    const n = available.length;
    while (true) {
      const choice = (await this.reader.question('  选择卡牌编号: ')) || '';
      if (choice === '' && prompt.minChoices === 0) return [];
      const idx = parseInt(choice) - 1;
      if (idx >= 0 && idx < n) return [available[idx]!];
      console.log(chalk.red(`  请输入 1-${n} 或回车跳过`));
    }
  }

  private async inputMultiChoice(
    prompt: PlayerPrompt,
    available: CardInstance[],
  ): Promise<CardInstance[]> {
    const n = available.length;
    while (true) {
      const choice =
        (await this.reader.question('  选择卡牌编号（逗号分隔）: ')) || '';
      if (choice === '' && prompt.minChoices === 0) return [];
      const indices = choice
        .split(',')
        .map((s) => parseInt(s.trim()) - 1)
        .filter((i) => !isNaN(i) && i >= 0 && i < n);
      if (
        indices.length < prompt.minChoices ||
        indices.length > prompt.maxChoices
      ) {
        console.log(
          chalk.red(
            `  需要选择 ${prompt.minChoices}-${prompt.maxChoices} 张，当前选择了 ${indices.length} 张`,
          ),
        );
        continue;
      }
      // Deduplicate
      const unique = [...new Set(indices)];
      if (unique.length !== indices.length) {
        console.log(chalk.red('  不能重复选择同一张牌'));
        continue;
      }
      return unique.map((i) => available[i]!);
    }
  }

  // ── 主循环 ───────────────────────────────────────────

  async run(): Promise<string> {
    this.engine.start();

    while (!this.ctx.battle_state.isBattleOver) {
      if (this.ctx.battle_state.isPlayerTurn) {
        await this.playerTurnLoop();
      } else {
        break;
      }
    }

    this.render();
    const result = this.ctx.battle_state.phase;
    if (result === BattlePhase.VICTORY) {
      console.log(
        chalk.bold.green('\n  胜利！所有敌人已被击败。\n'),
      );
      return 'victory';
    } else {
      console.log(chalk.bold.red('\n  败北... 铁甲战士倒下了。\n'));
      return 'defeat';
    }
  }

  private async playerTurnLoop(): Promise<void> {
    let warning = '';

    while (
      this.ctx.battle_state.isPlayerTurn &&
      !this.ctx.battle_state.isBattleOver
    ) {
      this.render(warning);
      warning = '';

      const hand = this.ctx.player.hand;
      if (hand.length === 0) {
        console.log(chalk.dim('手中没有牌，结束回合。'));
        await this.engine.endPlayerTurn();
        return;
      }

      const maxIdx = hand.length;
      const choice = (await this.reader.question(
        `  选择卡牌 (1-${maxIdx}) 或 [e]结束回合: `,
      ))
        .trim()
        .toLowerCase();

      if (choice === 'e') {
        await this.engine.endPlayerTurn();
        return;
      }

      const idx = parseInt(choice) - 1;
      if (isNaN(idx) || idx < 0 || idx >= maxIdx) {
        warning = `请输入 1-${maxIdx} 或 'e'`;
        continue;
      }

      const card = hand[idx]!;
      if (!card.definition.playable) {
        warning = `${card.name} 无法打出`;
        continue;
      }
      if (card.currentCost > this.ctx.player.energy) {
        warning = `能量不足！${card.name} 需要 ${card.currentCost} 费，当前只有 ${this.ctx.player.energy} 费`;
        continue;
      }

      // Target selection
      let target: Character | null = null;
      const tt = card.definition.targetType;
      if (tt === TargetType.SINGLE_ENEMY) {
        target = await this.pickEnemyTarget(card);
        if (!target) {
          warning = '没有可攻击的目标';
          continue;
        }
      }

      await this.engine.playCard(card, target);

      if (this.ctx.battle_state.isBattleOver) return;
    }
  }
}

// ═══════════════════════════════════════════════════════════════
// 辅助
// ═══════════════════════════════════════════════════════════════

function targetIcon(tt: TargetType): string {
  switch (tt) {
    case TargetType.SELF:         return '';
    case TargetType.SINGLE_ENEMY: return '→';
    case TargetType.ALL_ENEMIES:  return '⇉';
    case TargetType.RANDOM_ENEMY: return '?';
    case TargetType.NONE:         return '';
  }
}

function cardTypeColor(ct: CardType) {
  switch (ct) {
    case CardType.ATTACK: return chalk.bold.red;
    case CardType.SKILL:  return chalk.bold.cyan;
    case CardType.POWER:  return chalk.bold.magenta;
    default:              return chalk.dim;
  }
}

// ═══════════════════════════════════════════════════════════════
// 入口
// ═══════════════════════════════════════════════════════════════

export async function runInteractiveBattle(): Promise<void> {
  const { buildBattle } = await import('./battle_data');

  console.log(
    chalk.bold.cyan('CCRPG 交互战斗') +
      '\n\n' +
      chalk.dim('输入数字打出对应手牌，\'e\' 结束回合') +
      '\n' +
      chalk.dim('击败所有敌人即可获胜') +
      '\n',
  );

  const startRl = readline.createInterface({ input: stdin, output: stdout });
  await new Promise<void>((resolve) =>
    startRl.question(chalk.dim('按 Enter 开始战斗'), () => {
      startRl.close();
      resolve();
    }),
  );

  const { ctx, engine } = buildBattle();
  const battle = new BattleConsole(ctx, engine);
  const result = await battle.run();

  console.log(chalk.dim(`战斗结果: ${result}`));
  battle.close();
  const exitRl = readline.createInterface({ input: stdin, output: stdout });
  await new Promise<void>((resolve) =>
    exitRl.question(chalk.dim('\n按 Enter 退出'), () => {
      exitRl.close();
      resolve();
    }),
  );
}
