# VibeSpire 战斗引擎

Node.js + TypeScript 卡牌战斗引擎，从 Python 版本重写而来。引擎与 UI 完全解耦，支持控制台交互式战斗。

## 架构总览

```
┌──────────────────────────────────────────────────────┐
│                    Console UI                         │
│              (chalk + readline-sync)                  │
└────────────────────────┬─────────────────────────────┘
                         │ setPromptHandler()
┌────────────────────────▼─────────────────────────────┐
│                  BattleEngine                         │
│         回合流转 · 目标解析 · 胜负判定                    │
└────────────────────────┬─────────────────────────────┘
                         │
┌────────────────────────▼─────────────────────────────┐
│                   GameContext                          │
│     Player · Enemy[] · ActionQueue · EventBus          │
└───┬──────────────┬──────────────┬────────────────────┘
    │              │              │
┌───▼───┐  ┌──────▼──────┐  ┌───▼────────┐
│Actions │  │  EventBus   │  │  Powers    │
│13 种    │  │ 类型化发布/订阅│  │ Buff/Debuff │
└───┬───┘  └──────┬──────┘  └───┬────────┘
    │              │              │
    └──────────────┴──────────────┘
              Effect → Action → Event → Power Hook
```

## 数据流管线

```
CardEffect ──push──▶ ActionQueue ──execute──▶ 修改 GameContext ──publish──▶ EventBus
                                                                              │
                                                                              ▼
                                                                      Power.onEvent()
                                                                      Power.modifyDamageDealt()
                                                                      Power.canDraw()
                                                                      ...
```

1. **卡牌效果**不直接修改状态，只创建 `GameAction` 对象推入队列
2. **ActionQueue** 依次执行，Action 修改 `GameContext` 并发布 `GameEvent`
3. **Power** 通过重写 Hook 方法和订阅事件来介入游戏逻辑

## 项目结构

```
src/
  index.ts                  — 入口
  actions.ts                — GameAction 层次（13 个子类）
  events.ts                 — GameEvent 类型（18 个 discriminated union）
  battle/
    state.ts                — BattlePhase 枚举 + BattleState
    engine.ts               — BattleEngine 回合流转引擎
  card/
    enums.ts                — CardType, TargetType, CardZone
    definition.ts           — CardDefinition 卡牌模板（不可变）
    instance.ts             — CardInstance 运行时卡牌状态
    component.ts            — CardComponent 卡牌行为插件
    effect.ts               — CardEffect 层次（5 个基础子类）
    effect_context.ts       — EffectContext（解耦用）
  character/
    base.ts                 — Character 抽象基类
    player.ts               — Player（能量、格挡保留）
    enemy.ts                — Enemy + IntentPattern 意图系统
  core/
    random.ts               — SeededRandom（mulberry32 PRNG）
    event_bus.ts            — EventBus 发布/订阅
    action_queue.ts         — ActionQueue（含暂停/恢复机制）
    prompt.ts               — PlayerPrompt / ChoiceResult
    context.ts              — GameContext 接口
  power/
    base.ts                 — Power 抽象基类（10+ Hook）
    hooks.ts                — 自定义 Power 参考文档
  console/
    battle_data.ts          — Power 子类、卡牌定义、buildBattle()
    battle_console.ts       — 交互式控制台 UI
```

## 核心 API

### GameContext

战斗全局上下文，所有模块通过它访问战斗数据。

```typescript
interface GameContext {
  player: Player;
  enemies: Enemy[];
  action_queue: ActionQueue;
  event_bus: EventBus;
  random: Random;
  battle_state: BattleState;
  log: (message: string) => void;
}
```

### GameAction

状态变更的唯一入口。所有 Action 通过 `execute(ctx)` 修改上下文。

| Action | 说明 |
|--------|------|
| `DamageAction(source, target, baseDamage)` | 伤害结算（Power 修正 → 格挡吸收 → HP 扣除 → 死亡检测） |
| `GainBlockAction(target, amount)` | 获得格挡 |
| `DrawCardsAction(character, count)` | 抽牌（自动洗入弃牌堆） |
| `DiscardCardAction(card, character)` | 弃牌 |
| `MoveCardAction(card, from, to, character)` | 卡牌区域转移 |
| `ExhaustCardAction(card, character)` | 消耗卡牌 |
| `ApplyPowerAction(target, power)` | 施加 Power |
| `GainEnergyAction(character, amount)` | 获得能量 |
| `HealAction(target, amount)` | 回复 HP |
| `LoseHpAction(target, amount)` | 失去 HP（绕过格挡） |
| `KillAction(target, killer)` | 击杀事件 |
| `PlayCardAction(card, source, target)` | 出牌（费用 → 效果 → 弃牌/消耗） |
| `PendingChoiceAction(prompt, callback)` | 暂停队列等待玩家选择 |

### CardEffect

卡牌效果基类。子类实现 `execute(ec)`，向 `ec.ctx.action_queue` 推送 Action。

```typescript
abstract class CardEffect {
  condition: ConditionFn | null;
  shouldExecute(ec: EffectContext): boolean;
  abstract execute(ec: EffectContext): void;
}

interface EffectContext {
  ctx: GameContext;
  card: CardInstance;
  source: Character;
  target: Character | Character[] | null;
}
```

内置子类：`DamageEffect`, `GainBlockEffect`, `DrawCardsEffect`, `ApplyPowerEffect`, `GainEnergyEffect`。

### EventBus

类型化发布/订阅。事件使用 discriminated union，通过 `type` 字段分派。

```typescript
// 订阅特定事件（类型安全）
eventBus.subscribe('damage_taken', (event: DamageTakenEvent) => { ... });

// 订阅所有事件（用于 Power 的被动触发）
eventBus.subscribeAll((event: AnyGameEvent) => { ... });

// 发布事件
eventBus.publish({ type: 'attack_started', source, target, damage });
```

完整事件列表：`CardDrawn`, `CardDiscarded`, `CardExhausted`, `CardMoved`, `CardPlayed`, `AttackStarted`, `Attacked`, `DamageTaken`, `HpLost`, `EnemyKilled`, `PowerApplied`, `PowerRemoved`, `TurnStarted`, `TurnEnded`, `BattleStarted`, `BattleEnded`, `EnergyGained`, `BlockGained`。

### ActionQueue

带暂停/恢复功能的双端队列执行器。

```typescript
class ActionQueue {
  push(action: GameAction): void;       // 尾部追加
  pushFront(action: GameAction): void;  // 头部插入
  runAll(ctx: GameContext): void;       // 执行直到空或遇到 PendingChoiceAction

  // 暂停/恢复
  hasPendingChoice: boolean;
  resolveChoice(result, ctx): void;     // 玩家做出选择后继续
  cancelPending(): void;                // 丢弃挂起的等待
}
```

当 `PendingChoiceAction` 被 pop 时，队列暂停执行，保存 prompt 和 callback，由 `BattleEngine` 获取玩家输入后调用 `resolveChoice()` 继续。

### Power

Buff/Debuff 统一基类。通过两种方式影响战斗：

**数值 Hook**（返回修改后的值）：
```typescript
abstract class Power {
  modifyDamageDealt(ctx, damage): number;   // 力量等
  modifyDamageTaken(ctx, damage): number;   // 易伤等
  modifyBlockGained(ctx, block): number;    // 敏捷等
  modifyCardCost(ctx, card, cost): number;
  modifyDrawCount(ctx, count): number;
}
```

**规则 Hook**（返回 boolean 或覆盖行为）：
```typescript
canDraw(ctx): boolean;
canPlayCard(ctx, card): boolean;
shouldRetainBlock(ctx): boolean;     // 壁垒
modifyPlayCount(ctx, card): number;  // 双发
shouldExhaustCard(ctx, card): boolean;
```

**事件响应**（被动触发）：
```typescript
onEvent(ctx, event): void;  // 荆棘、无惧疼痛等
```

自定义 Power 示例：
```typescript
class StrengthPower extends Power {
  powerId = 'strength';
  name = '力量';
  modifyDamageDealt(_ctx: GameContext, damage: number): number {
    return damage + this.amount;
  }
}
```

### BattleEngine

回合流转引擎。

```typescript
class BattleEngine {
  constructor(ctx: GameContext);
  setPromptHandler(handler: (prompt: PlayerPrompt) => ChoiceResult): void;
  start(): void;
  playCard(card: CardInstance, target?: Character | Character[] | null): void;
  endPlayerTurn(): void;
  checkBattleEnd(): void;
}
```

回合流程：
```
start() → 洗牌 → 抽5张 → PLAYER_TURN
  │
  ├─ playCard(card) → 费用检查 → 自动目标解析 → 执行效果 → 处理 PendingChoice
  │
  └─ endPlayerTurn() → 弃牌 → ENEMY_TURN
        │
        └─ 每个敌人 takeTurn() → 自动取消 PendingChoice → 检测胜负
              │
              └─ startPlayerTurn() → turnNumber++ → 回满能量 → 抽5张
```

### Character

```typescript
abstract class Character {
  name, hp, maxHp, block, energy, maxEnergy;
  powers: Power[];
  drawPile, hand, discardPile, exhaustPile, limbo: CardInstance[];

  moveCard(card, fromZone, toZone): void;
  applyPower(power, ctx): void;
  removePower(power, ctx, reason): void;
  getPower(powerId): Power | null;
}
```

`Player.startTurn(ctx)` — 回满能量，检查格挡保留，触发 `onTurnStart`。
`Enemy.takeTurn(ctx)` — 推进 IntentPattern，执行意图中的 Action。

## 自定义卡牌效果

创建新效果只需继承 `CardEffect` 并实现 `execute()`：

```typescript
class RecklessChargeEffect extends CardEffect {
  constructor(private damage: number, private selfDamage: number) {
    super();
  }

  execute(ec: EffectContext): void {
    // 对目标造成伤害
    for (const t of resolveTargets(ec.target)) {
      ec.ctx.action_queue.push(new DamageAction(ec.source, t, this.damage));
    }
    // 对自身造成 HP 损失
    ec.ctx.action_queue.push(new LoseHpAction(ec.source, this.selfDamage));
  }
}
```

需要玩家选择时，使用 `PendingChoiceAction`：

```typescript
ec.ctx.action_queue.push(new PendingChoiceAction(
  {
    promptType: PromptType.CHOOSE_FROM_HAND,
    source: ec.source,
    minChoices: 1,
    maxChoices: 1,
    message: '选择 1 张手牌消耗',
    filter: null,
  },
  (result, _ctx) => result.chosenCards.map(c => new ExhaustCardAction(c, ec.source)),
));
```

## 运行

```bash
npm install
npm start        # 启动交互式战斗
npm run dev      # 开发模式（文件变更自动重启）
npm run build    # 类型检查
```
