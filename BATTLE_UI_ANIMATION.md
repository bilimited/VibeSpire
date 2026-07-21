# 战斗 UI 动画系统

本文记录战斗 UI 动画改造的设计边界、实现结构、事件约定、扩展方式和验证结果。
它描述当前实现，而不是未来设想。

## 目标

- 增加类似《杀戮尖塔》的出牌、移牌、受击、伤害跳字、格挡和死亡演出。
- 保持领域逻辑与 PixiJS、动画时长和播放速度解耦。
- 保留同步 `ActionQueue` 的确定性执行顺序，不把领域 Action 改成异步任务。
- 即使多个 Action 在同一调用栈内执行完毕，UI 也能按事件顺序逐段表现状态变化。
- 动画期间锁定会改变战斗状态的输入，并在场景销毁时可靠清理临时对象和等待者。

## 总体结构

```text
CardEffect
    |
    v
ActionQueue --同步执行--> GameAction --修改领域状态--> EventBus
                                                    |
                                                    v
                                               EventBridge
                                          /                   \
                                 dirty flag                    BattlePresentationController
                            非动画区域正常刷新                         |
                                                                       v
                                                            UIAnimationQueue
                                                                       |
                                             +-------------------------+------------------+
                                             |                         |                  |
                                         卡牌演出                 角色展示快照          VFX
                                                                       |
                                                                       v
                                                     队列空闲后与 GameContext 对账
```

领域层仍以 `GameContext` 为唯一游戏状态源。UI 中的 `CharacterVisualState` 只是动画
期间的临时展示值，不能参与规则判断、伤害计算或后续 Action 生成。

## 核心组件

### UIAnimationQueue

路径：`src/ui/animation/UIAnimationQueue.ts`

`UIAnimationQueue` 是场景级时间轴。队列中的 group 串行执行，同一个 group 内的
clip 并行执行。时间统一使用 Pixi ticker 提供的 `deltaMS`，不依赖固定帧率。

主要接口：

| 接口 | 用途 |
| --- | --- |
| `enqueue(clip)` | 添加一个串行动画 |
| `enqueueParallel(clips)` | 添加一组并行动画 |
| `update(deltaMs)` | 推进当前 group |
| `whenIdle()` | 等待全部阻塞动画结束 |
| `finishAll()` | 立即应用所有动画的最终状态，用于跳过 |
| `cancelAll()` | 取消动画并释放等待者 |
| `destroy()` | 场景销毁时永久关闭队列 |
| `speed` | 调整播放倍速，最小值为 `0.1` |

辅助工厂包括 `tween()`、`delay()` 和 `call()`。clip 的 `start`、`update`、
`complete` 或 `cancel` 抛出异常时，队列会记录错误并继续执行，避免 UI 永久卡死。

### BattlePresentationController

路径：`src/ui/presentation/BattlePresentationController.ts`

该控制器是领域事件与具体 Pixi 演出之间的适配层。它负责：

- 选择一个事件对应的演出类型。
- 在事件回调期间捕获数值、对象和坐标。
- 组合串行与并行动画。
- 管理出牌过程中脱离手牌区域的卡牌视觉副本。
- 在取消或销毁时释放尚未结束的临时显示对象。

当前事件映射：

| 领域事件 | UI 演出 |
| --- | --- |
| `card_drawn` | 从抽牌堆位置飞入手牌并重排 |
| `card_played` | 从手牌提取副本，抬升到战场中央 |
| `card_discarded` | 飞向弃牌堆，同时重排手牌 |
| `card_moved` | 根据目标区域飞向弃牌堆、消耗堆或移除区域 |
| `card_exhausted` | 飞向消耗堆 |
| `attack_started` | 攻击来源朝目标方向前冲并复位 |
| `attacked` | 直接攻击的 HP/格挡过渡、跳字、抖动和震屏 |
| `damage_taken` | 仅处理 `indirect` 间接伤害，避免与 `attacked` 重复 |
| `hp_lost` | 仅处理 `hp_loss` 类型的无视格挡掉血 |
| `block_gained` | 格挡值过渡和格挡跳字 |
| `enemy_killed` | 死亡淡出、缩放和较强震屏 |
| `battle_ended` | 显示结算层并保留 900ms 演出时间 |

### EventBridge

路径：`src/ui/EventBridge.ts`

`EventBridge` 仍负责订阅领域 `EventBus`，但现在有两条输出通道：

1. 调用 `BattlePresentationController.handle()` 生成有顺序的演出。
2. 对日志、物品、Power 等非动画区域设置 dirty flag。

同一个伤害不会再分别在 `damage_taken`、`hp_lost` 和 `attacked` 中生成三次跳字。
直接攻击以 `attacked` 为最终命中事实；间接伤害和纯掉血分别使用独立分支。

### BattleScene

路径：`src/ui/BattleScene.ts`

`BattleScene` 新增以下职责：

- 持有场景级 `UIAnimationQueue`。
- 持有角色到 `CharacterVisualState` 的临时展示映射。
- 提供角色中心点、角色显示容器、卡牌目的地等演出定位 API。
- 创建出牌视觉副本，并生成手牌对账动画。
- 统一计算输入锁状态。
- 在动画队列空闲时从 `GameContext` 重新对账。

战场角色区域放入独立 `worldLayer`，`ScreenShake` 只移动该层。HUD、提示框和结算
Modal 不会跟随震屏移动。

## 展示快照

### 为什么需要快照

领域 `ActionQueue.runAll()` 会在 Pixi 下一帧之前连续执行多个 Action。例如一次
出牌可能在同一调用栈内完成以下变化：

```text
扣除能量 -> 卡牌进入 LIMBO -> 造成第一次伤害 -> 造成第二次伤害 -> 卡牌进入弃牌堆
```

如果组件直接读取当前 `GameContext`，第一帧就会显示最终 HP 和最终手牌，之后播放
的跳字与数值不再匹配。

### 当前做法

`CharacterVisualState` 保存以下临时展示字段：

```ts
interface CharacterVisualState {
  hp: number;
  maxHp: number;
  block: number;
  alive: boolean;
}
```

伤害和格挡事件携带 Action 执行后的事实值，控制器由此重建动画前后的状态。动画
过程中角色面板读取展示快照；队列空闲后 `BattleScene.reconcilePresentation()`
清除临时偏差，并用 `GameContext` 完整刷新。

展示快照不是第二套游戏状态：

- UI 交互和规则判断仍读取 `GameContext`。
- Action 和 Power 不读取展示快照。
- 跳过、取消和正常完成最终都会回到领域状态。

## 领域事件变更

为了让事件成为自包含的状态事实，本次为以下事件增加字段：

| 事件 | 新字段 | 含义 |
| --- | --- | --- |
| `AttackedEvent` | `remainingHp` | 攻击结算后的 HP |
| `AttackedEvent` | `remainingBlock` | 攻击结算后的格挡 |
| `DamageTakenEvent` | `blocked` | 本次被格挡的伤害 |
| `DamageTakenEvent` | `remainingHp` | 伤害结算后的 HP |
| `DamageTakenEvent` | `remainingBlock` | 伤害结算后的格挡 |
| `HpLostEvent` | `lossType` | `attack`、`indirect` 或 `hp_loss` |
| `HpLostEvent` | `remainingHp` | 掉血后的 HP |
| `BlockGainedEvent` | `totalBlock` | 获得格挡后的总格挡值 |

这些字段描述领域结果，不包含动画时长、缓动曲线、颜色或坐标，因此没有破坏
领域层对 UI 的独立性。

## 手牌渲染

路径：`src/ui/components/battle/HandArea.ts`

手牌不再在每次刷新时销毁并重建所有 `CardContainer`。`HandArea` 使用
`Map<CardInstance, CardContainer>` 保留仍在手牌中的实例，并执行增量同步：

- 新抽到的牌创建显示对象，从抽牌堆坐标缩放并移动到目标槽位。
- 离开手牌的牌只销毁对应显示对象。
- 未变化的牌保留显示对象、事件监听和当前坐标。
- 出牌或弃牌时，卡牌副本和剩余手牌重排可以并行播放。

`createReconcileAnimation()` 捕获事件发生时的手牌数组副本，避免之后的领域变化
覆盖当前动画步骤。

## HP、格挡和 VFX

`PlayerStats`、`EnemyStats` 和 `CompanionStats` 的 `refresh()` 可以接收可选的
`CharacterVisualState`。HP 条、HP 文本、格挡和死亡透明度由展示值渲染，其他
Power、装备和意图仍读取领域对象。

当前角色面板仍会在 dirty refresh 时重建子节点。它已经能正确表现逐段数值，
但若后续加入大量持续动画，可以再改为持久化 Graphics/Text 节点以降低分配量。

`FloatingNumberManager` 和 `ScreenShake` 已从“按帧计时”改为“按毫秒计时”。跳字
是命中时启动的非阻塞强调效果，允许在主队列空闲后继续淡出；战斗结束额外保留的
900ms 足以让最后一次跳字完成主要阶段。

## 输入与提示

`BattleScene.isInteractionLocked` 的定义为：

```text
engineCommandInFlight || animations.isBusy
```

锁定期间不能再次出牌、结束回合、使用物品或打开牌堆。目标选择和 Choice/Continue
Prompt 是独立的交互阶段，不会被错误锁死。

流程边界：

- `playCardDirect()`：等待 Engine 完成，再等待动画队列空闲，最后解除输入锁。
- `handleEndTurn()`：同样等待完整的同伴/敌人流程和演出。
- Prompt handler：显示选择或“继续”按钮前先等待已有演出完成。
- `Escape`：动画播放时调用 `finishAll()`，立即到达最终展示状态。

## 战斗结束生命周期

旧实现收到 `battle_ended` 后固定等待 1500ms 再清理战斗。现在流程为：

```text
battle_ended
    -> 所有 EventBus 订阅者完成事件到演出的转换
    -> BattleSession 等待 BattleScene.waitForPresentation()
    -> engine.endBattle()
    -> factory.cleanupBattle()
    -> 解除 EventBridge 订阅并销毁 Scene
```

`BattleSession` 使用 `completionPending` 防止重复结束。场景销毁时动画队列会取消
剩余 clip、释放 `whenIdle()` 等待者，并清理卡牌副本、跳字和震屏偏移。

## 如何增加新动画

新增一个领域事件演出时按以下顺序处理：

1. 确认现有领域事件是否已经包含重建演出前后状态所需的事实数据。
2. 若信息不足，只补充语义字段，不向领域事件加入 Pixi 类型或视觉参数。
3. 在 `BattlePresentationController.handle()` 增加事件映射。
4. 将具体 clip 放在控制器的私有方法中，用 `enqueue()` 表达先后顺序，用
   `enqueueParallel()` 表达同一阶段的并行动画。
5. clip 的 `onCancel` 必须恢复容器坐标、缩放、透明度或销毁临时对象。
6. 若动画改变展示数值，通过 `setCharacterVisualState()` 提交，并确保完成后能与
   `GameContext` 对账。
7. 判断该效果是否应该阻塞输入。粒子、长尾跳字和环境效果通常可以非阻塞。
8. 增加队列测试或事件映射测试，并运行完整验证命令。

不要在 `GameAction.execute()` 中调用 `setTimeout()`、访问 Pixi 容器或等待 UI
Promise。也不要为了动画直接把领域 `ActionQueue` 改成异步队列。

## 测试与验证

新增测试位于 `tests/ui_animation_queue.test.mjs`，使用 Node 内置测试运行器，不增加
第三方测试依赖。

当前覆盖：

- 串行 group 与并行 clip。
- 播放倍速和 `whenIdle()`。
- `finishAll()` 的最终状态和零时长回调。
- 取消回调和等待者释放。
- 单个 clip 抛错后队列仍可继续执行。

验证命令：

```bash
npm test
npm run check
npm run build
```

浏览器实机检查已覆盖：

- 首回合逐张抽牌。
- 单体出牌、目标选择、卡牌抬升和命中。
- 领域日志已产生时 UI 仍保持旧 HP，命中阶段才过渡到新 HP。
- 伤害跳字、格挡消耗和震屏。
- 快速双击只结算一次。
- 回合结束逐张弃牌。
- 同伴与多名敌人的行动在“继续”提示之间严格串行。
- 新回合恢复能量、抽牌并重新开放输入。

## 当前限制与后续工作

- 角色面板仍按 dirty flag 重建子节点，可进一步改为持久节点和属性更新。
- 动画倍速已有底层 API，但尚无设置界面，也未接入 `prefers-reduced-motion`。
- Power、治疗、能量变化和物品使用目前主要刷新状态，没有专属演出。
- `BattlePresentationController` 尚缺少独立的事件映射自动化测试。
- 浮动数字与震屏是命中触发的独立 VFX 管理器，没有统一成可组合 clip。
- 领域对象目前依赖战斗期对象引用进行 UI 定位；存档回放、联网或事件持久化需要
  稳定的实例 ID 和事件序列/因果 ID。

这些限制不影响当前同步领域逻辑与 UI 动画分离的边界。

