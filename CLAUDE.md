# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm start          # Run interactive battle console (CLI)
npm run dev        # Dev mode with auto-restart on file changes (CLI)
npm run dev:ui     # Vite dev server for Pixi.js battle UI (port 3000)
npm run build:ui   # Production build of Pixi.js UI → dist/
npm run check      # Type-check only (tsc --noEmit)
```

## Architecture

This is a Slay-the-Spire-inspired roguelike card game (Node.js + TypeScript, ESM). The game has two layers: a **meta-game layer** (map exploration, encounters, cross-battle persistence) and a **battle layer** (card combat engine). The battle engine and UI are fully decoupled via `setPromptHandler()`.

### Meta-game architecture (GameDirector → RunState)

```
MapScene ←→ GameDirector ←→ BattleScene / EncounterScene
                │
           RunState (deck, HP, gold, companions, inventory — persists across battles)
```

- **`GameDirector`** (`src/game/GameDirector.ts`) is the central orchestrator. It owns `RunState`, creates/destroys battle instances, and manages scene transitions.
- **`RunState`** (`src/run/state.ts`) holds all cross-battle persistent data: deck (cardId list), player HP, gold, companion states, inventory. Map-layer state changes are plain method calls (no ActionQueue/EventBus involved).
- **Each battle** gets a fresh `GameContext` with its own `ActionQueue` and `EventBus`. After battle ends, the result is synced back into `RunState`.
- **EventBus** is fully domain-agnostic (pure pub/sub on `{type: string}`) — reusable in any context. **ActionQueue** is battle-scoped because `GameContext` requires `Player`, `Enemy[]`, `BattleState`, etc.

### Battle-layer data flow

```
CardEffect → pushes GameAction → ActionQueue executes → mutates GameContext → publishes GameEvent → Power hooks react
```

1. **CardEffects** never mutate state directly; they create `GameAction` objects and push them onto the `ActionQueue`.
2. **Actions** (`actions.ts`, 17 subclasses of `GameAction`) are the sole entry point for battle state changes. `DamageAction`, `GainBlockAction`, `DrawCardsAction`, `DiscardCardAction`, `MoveCardAction`, `ExhaustCardAction`, `RemoveCardAction`, `ApplyPowerAction`, `GainEnergyAction`, `HealAction`, `IndirectDamageAction`, `LoseHpAction`, `AddCardAction`, `KillAction`, `PlayCardAction`, `PendingChoiceAction`, `WaitForContinueAction`.
3. **Events** (`events.ts`) use a 27-member discriminated union on `type` (card events, combat events, turn/battle lifecycle, power events, item events). `EventBus` supports type-specific `subscribe()` and `subscribeAll()` for global listeners.
4. **Powers** (`power/base.ts`) intervene via numeric hooks (`modifyDamageDealt`, `modifyDamageTaken`, `modifyBlockGained`, `modifyCardCost`, `modifyDrawCount`), rule hooks (`canDraw`, `canPlayCard`, `shouldRetainBlock`, `modifyPlayCount`, `shouldExhaustCard`), lifecycle hooks (`onApply`, `onRemove`, `onStack`, `onTurnStart`, `onTurnEnd`), and event callbacks (`onEvent`).

### Player interaction (PendingChoiceAction)

When a card effect needs player input (e.g. choose cards to discard), the effect pushes a `PendingChoiceAction(prompt, callback)`. The `ActionQueue` sees `needsChoice() === true`, pauses execution, and exposes `currentPendingPrompt`. `BattleEngine.resolvePendingChoices()` calls the registered prompt handler, then calls `resolveChoice(result)` which inserts the callback-produced actions at the front of the queue and resumes execution.

### Key modules

#### Meta-game layer

| Module | Role |
|--------|------|
| `src/game/GameDirector.ts` | Central orchestrator — owns RunState, manages map↔battle↔encounter transitions |
| `src/run/state.ts` | `RunState` — cross-battle persistence (deck, HP, gold, companions, inventory) |
| `src/map/types.ts` | `GameMap`, `MapNode`, `MapNodeType` — chapter/node graph types |
| `src/map/defaults.ts` | `createDefaultMap()` — builds the default chapter 1 map |
| `src/battle/factory.ts` | `BattleFactory` — creates `{ctx, engine}` from `BattleConfig` |
| `src/data/cards/registry.ts` | `CardRegistry` — card definition lookup by id |
| `src/data/enemies/registry.ts` | `EnemyRegistry` — enemy definition lookup |
| `src/data/companions/registry.ts` | `CompanionRegistry` — companion definition lookup |
| `src/data/enemy_groups/` | `EnemyPool` — weighted enemy group selection by level range |
| `src/data/encounters/` | `EncounterRegistry` — event-stage-choice-outcome encounter definitions |
| `src/data/items/` | `ItemRegistry` — item definition lookup (consumables, equipment, accessories) |
| `src/character/companion.ts` | `Companion` — ally character alongside the player |

#### Battle engine (core)

| Module | Role |
|--------|------|
| `src/actions.ts` | All 17 `GameAction` subclasses — the only battle state mutation surface |
| `src/events.ts` | `GameEvent` discriminated union (27 members) + `AnyGameEvent` type |
| `src/battle/engine.ts` | `BattleEngine` — turn flow, target resolution, pending choice handling |
| `src/battle/state.ts` | `BattlePhase` enum + `BattleState` |
| `src/core/action_queue.ts` | `ActionQueue` with pause/resume for player choices |
| `src/core/event_bus.ts` | `EventBus` — domain-agnostic typed pub/sub |
| `src/core/context.ts` | `GameContext` interface — battle-scoped dependency hub |
| `src/core/random.ts` | `SeededRandom` — mulberry32 PRNG (deterministic seed support) |
| `src/core/prompt.ts` | `PlayerPrompt` / `ChoiceResult` / `PromptHandler` types |
| `src/core/logger.ts` | `GameLogger` — structured, filterable combat log with colored segments |
| `src/core/log_types.ts` | `LogCategory`, `LogImportance`, `LogSegment`, `LogEntry`, `GameLogger` types |
| `src/core/log_helpers.ts` | Colored log segment helpers (`text`, `name`, `damage`, `heal`, `num`, etc.) |
| `src/card/enums.ts` | `CardType`, `TargetType`, `CardZone` enums |
| `src/card/definition.ts` | `CardDefinition` — immutable card template |
| `src/card/instance.ts` | `CardInstance` — runtime card with modifiers and effects |
| `src/card/effect.ts` | `CardEffect` abstract + 7 built-in effects |
| `src/card/effect_context.ts` | `EffectContext` — card effect execution context |
| `src/card/component.ts` | `CardComponent` — attachable per-card behavior (event-driven) |
| `src/card/builtin_components.ts` | Built-in card components (on-draw effects, shuffle-back, etc.) |
| `src/character/base.ts` | `Character` abstract — HP, block, energy, card zones, Power/Item management |
| `src/character/player.ts` | `Player` — turn start: refill energy, check block retention |
| `src/character/enemy.ts` | `Enemy` + `IntentPattern` — cycling intent sequence system |
| `src/power/base.ts` | `Power` abstract — 12 hooks, all identity/permissive defaults |
| `src/power/hooks.ts` | Custom Power reference documentation (usage patterns) |
| `src/items/instance.ts` | `ItemInstance`, `EquippableItemInstance` — runtime item objects |
| `src/items/definitions.ts` | `ItemDefinition`, `EquippableItemDefinition`, `SlotType` — item templates |
| `src/console/battle_console.ts` | Interactive CLI — chalk-based rendering, readline-sync input, prompt handler |
| `src/console/battle_data.ts` | Concrete Power subclasses, card definitions, custom effects, `buildBattle()` |
| `src/index.ts` | Entry point — calls `runInteractiveBattle()` |

### Custom Power pattern

Extend `Power`, set `powerId` and `name`, override relevant hooks. Examples in `src/console/battle_data.ts`: `StrengthPower`, `VulnerablePower`, `ThornsPower`, `BarricadePower`, `FeelNoPainPower`.

### Custom card effect pattern

Extend `CardEffect`, implement `execute(ec: EffectContext)`. Push actions into `ec.ctx.action_queue`. For player interaction, push `PendingChoiceAction`. See `RecklessChargeEffect`, `PrepareCardEffect`, `BurningPactEffect`, `FiendFireEffect` in `src/console/battle_data.ts`.

## Pixi.js UI Layer

The graphical UI is built with Pixi.js v8, procedurally rendered (no art assets). Engine and UI are decoupled — the UI plugs into `BattleEngine` through the same `setPromptHandler()` interface as the CLI.

### UI architecture

```
src/ui/
├── index.ts                  # Entry: PixiApp.init() → GameDirector.start()
├── PixiApp.ts                # Application bootstrap, canvas mount, CSS scaling
├── BattleScene.ts            # Battle container tree, dirty-flag loop, interaction dispatch
├── MapScene.ts               # Map exploration — node graph, click-to-move
├── EncounterScene.ts         # Encounter/event screen — stage-choice-outcome flow
├── EventBridge.ts            # EventBus subscription → dirty flags + VFX triggers
├── layout.ts                 # Shared layout constants
└── components/
    ├── colors.ts             # Shared palette (type colors, UI chrome)
    ├── PlayerStats.ts        # HP bar, block, energy orbs, power list
    ├── EnemyStats.ts         # HP bar, block, intent text, power list
    ├── CompanionStats.ts     # Companion HP bar, block, power list
    ├── BattleLog.ts          # Scrollable log panel (hook into ctx.log)
    ├── CardRenderer.ts       # Static card graphic factory (Graphics + Text)
    ├── CardContainer.ts      # Interactive card wrapper (hover, click)
    ├── HandArea.ts           # Hand layout (overlapping cards), energy check
    ├── EndTurnButton.ts      # End turn button (bottom-right)
    ├── TargetOverlay.ts      # Enemy highlight for attack target selection
    ├── ChoiceModal.ts        # Full-screen card selection modal (PendingChoiceAction)
    ├── PileButton.ts         # Small button showing pile name + count (draw/discard/exhaust)
    ├── PileViewerModal.ts    # Full-screen modal to browse cards in a pile
    ├── GameOverScreen.ts     # Victory/defeat overlay
    ├── ContinueOverlay.ts    # "Click to continue" overlay (WaitForContinueAction)
    ├── ScreenShake.ts        # Screen shake VFX on damage/kill
    ├── FloatingNumber.ts     # Floating damage/block numbers
    ├── InventoryButton.ts    # Toggle inventory panel button
    ├── InventoryPanel.ts     # Inventory panel — item slots, use/drop
    ├── EquipmentView.ts      # Equipment slots display (weapon, armor, accessories)
    ├── MapNodeRenderer.ts    # Map node graphic factory (battle, encounter, etc.)
    ├── MapNodeContainer.ts   # Interactive map node wrapper (hover, click)
    └── MapEdgeRenderer.ts    # Map edge/connection line renderer
```

### UI update mechanism: event-driven + dirty flags

```
Engine state change
  → GameEvent published to EventBus
  → EventBridge.onEvent() maps event type → dirty flag(s) + VFX triggers
  → BattleScene.markDirty(area)
  → Pixi.js ticker frame fires
  → BattleScene.update() iterates dirty flags, calls component.refresh()
  → Each component: removeChildren() → read latest GameContext → create new Graphics/Text
```

**Why destroy-and-rebuild**: Simple, correct, no state reconciliation bugs. Performance is fine for ~10 cards + 2 characters.

**VFX triggers**: Some events also fire immediate visual effects via EventBridge:
- `hp_lost` → floating damage number + screen shake (intensity ∝ damage)
- `block_gained` → floating block number
- `attacked` with fully-blocked hit → "blocked!" indicator + light shake
- `enemy_killed` → strong screen shake

### Dirty flag mapping (EventBridge)

| Events | Dirty Flags |
|--------|-------------|
| `card_drawn/played/discarded/exhausted/moved/added/removed` | `hand`, `player_stats`, `pile` |
| `attack_started/damage_taken` | `enemy_stats`, `companion_stats`, `player_stats`, `log` |
| `hp_lost` | `enemy_stats`, `companion_stats`, `player_stats`, `log` + floating number + screen shake (if ≥6) |
| `block_gained` | `enemy_stats`, `companion_stats`, `player_stats`, `log` + floating number |
| `attacked` | `enemy_stats`, `companion_stats`, `player_stats`, `log` + "blocked!" indicator + shake |
| `turn_started/turn_ended` | `player_stats`, `enemy_stats`, `companion_stats`, `hand`, `log`, `pile` |
| `energy_gained` | `player_stats` |
| `power_applied/power_removed` | `player_stats`, `enemy_stats`, `companion_stats` |
| `enemy_killed` | `enemy_stats`, `companion_stats`, `log` + screen shake |
| `battle_started` | `player_stats`, `enemy_stats`, `companion_stats`, `hand`, `pile`, `inventory` |
| `battle_ended` | `modal` |
| `item_acquired/used/removed/inventory_full` | `player_stats`, `inventory`, `log` |
| `item_equipped/unequipped/durability_changed` | `player_stats`, `inventory`, `log` |

**Dirty flag glossary**: `hand`, `player_stats`, `enemy_stats`, `companion_stats`, `log`, `pile`, `modal`, `inventory`.

### Interaction flow

```
User clicks card → HandArea → BattleScene.handleCardClick(card)
  ├─ SINGLE_ENEMY → TargetOverlay.show() → click enemy → engine.playCard(card, target)
  └─ SELF/ALL/NONE → engine.playCard(card) directly

engine.playCard() runs ActionQueue synchronously:
  → each Action publishes GameEvent → EventBridge marks dirty flags
  → if PendingChoiceAction encountered:
      → engine calls promptHandler(prompt)
      → ChoiceModal.showPrompt() returns Promise<ChoiceResult>
      → engine awaits; Pixi.js ticker keeps rendering
      → user selects cards → confirm → Promise resolves → engine continues

Next ticker frame → BattleScene.update() refreshes all dirty components
```

### Async prompt handler bridge

`ChoiceModal.showPrompt(prompt)` returns `Promise<ChoiceResult>`. `BattleScene.setEngine()` registers it as the engine's `PromptHandler`. The engine `await`s the promise — Pixi.js's ticker continues running, so the UI stays responsive during player choice. On cancel (minChoices=0), returns empty `ChoiceResult`.

### Layout constants

- **Logical resolution**: 1280×720, CSS-scaled to fit viewport (16:9 aspect ratio)
- **Card size**: 120×170px
- **Hand area**: y=570, cards overlap to fit within ~900px width
- **Player stats**: x=20, y=450
- **Enemy area**: x=200, y=40, each panel 260×140, gap 290px
- **Battle log**: x=20, y=45, 300×330px, max 18 lines
- **End turn button**: bottom-right corner
- **Card type colors**: Attack=red, Skill=blue, Power=purple, Status=gray, Curse=dark green

### Tech stack

- **Runtime**: Pixi.js v8 (WebGL/Canvas), no Vue, no React
- **Build**: Vite (no plugins), TypeScript (`strict`, `verbatimModuleSyntax`)
- **Entry**: `index.html` → `src/ui/index.ts`
- **Engine**: Unchanged — same engine serves both CLI (`npm start`) and Pixi.js UI (`npm run dev:ui`)
