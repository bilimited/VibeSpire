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

This is a Slay-the-Spire-inspired card battle engine (Node.js + TypeScript, ESM). Engine and UI are fully decoupled via `setPromptHandler()`.

### Core data flow

```
CardEffect → pushes GameAction → ActionQueue executes → mutates GameContext → publishes GameEvent → Power hooks react
```

1. **CardEffects** never mutate state directly; they create `GameAction` objects and push them onto the `ActionQueue`.
2. **Actions** (`actions.ts`, 13 subclasses of `GameAction`) are the sole entry point for state changes. `DamageAction`, `GainBlockAction`, `DrawCardsAction`, `ApplyPowerAction`, `KillAction`, `PlayCardAction`, etc.
3. **Events** (`events.ts`) use a 18-member discriminated union on `type`. `EventBus` supports type-specific `subscribe()` and `subscribeAll()` for global listeners.
4. **Powers** (`power/base.ts`) intervene via numeric hooks (`modifyDamageDealt`, `modifyDamageTaken`, `modifyBlockGained`, `modifyCardCost`, `modifyDrawCount`), rule hooks (`canDraw`, `canPlayCard`, `shouldRetainBlock`, `modifyPlayCount`, `shouldExhaustCard`), and event callbacks (`onEvent`).

### Player interaction (PendingChoiceAction)

When a card effect needs player input (e.g. choose cards to discard), the effect pushes a `PendingChoiceAction(prompt, callback)`. The `ActionQueue` sees `needsChoice() === true`, pauses execution, and exposes `currentPendingPrompt`. `BattleEngine.resolvePendingChoices()` calls the registered prompt handler, then calls `resolveChoice(result)` which inserts the callback-produced actions at the front of the queue and resumes execution.

### Key modules

| Module | Role |
|--------|------|
| `src/actions.ts` | All 13 `GameAction` subclasses — the only state mutation surface |
| `src/events.ts` | `GameEvent` discriminated union + `AnyGameEvent` type |
| `src/battle/engine.ts` | `BattleEngine` — turn flow, target resolution, pending choice handling |
| `src/battle/state.ts` | `BattlePhase` enum + `BattleState` |
| `src/core/action_queue.ts` | `ActionQueue` with pause/resume for player choices |
| `src/core/event_bus.ts` | `EventBus` — typed pub/sub |
| `src/core/context.ts` | `GameContext` interface — the central dependency hub |
| `src/core/random.ts` | `SeededRandom` — mulberry32 PRNG (deterministic seed support) |
| `src/core/prompt.ts` | `PlayerPrompt` / `ChoiceResult` / `PromptHandler` types |
| `src/core/logger.ts` | `GameLogger` — structured, filterable combat log with colored segments |
| `src/core/log_types.ts` | `LogCategory`, `LogImportance`, `LogSegment`, `LogEntry`, `GameLogger` types |
| `src/core/log_helpers.ts` | Colored log segment helpers (`text`, `name`, `damage`, `heal`, `num`, etc.) |
| `src/card/enums.ts` | `CardType`, `TargetType`, `CardZone` enums |
| `src/card/definition.ts` | `CardDefinition` — immutable card template |
| `src/card/instance.ts` | `CardInstance` — runtime card with modifiers and effects |
| `src/card/effect.ts` | `CardEffect` abstract + 7 built-in effects |
| `src/card/effect_context.ts` | `EffectContext` — separates card effect deps from circular references |
| `src/card/component.ts` | `CardComponent` — attachable per-card behavior (event-driven) |
| `src/card/builtin_components.ts` | Built-in card components (on-draw effects, shuffle-back, etc.) |
| `src/character/base.ts` | `Character` abstract — HP, block, energy, card zones, Power management |
| `src/character/player.ts` | `Player` — turn start: refill energy, check block retention |
| `src/character/enemy.ts` | `Enemy` + `IntentPattern` — cycling intent sequence system |
| `src/power/base.ts` | `Power` abstract — 10+ hooks, all identity/permissive defaults |
| `src/power/hooks.ts` | Custom Power reference documentation (usage patterns) |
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
├── index.ts                  # Entry: PixiApp.init() → buildBattle() → wire scene
├── PixiApp.ts                # Application bootstrap, canvas mount, CSS scaling
├── BattleScene.ts            # Container tree, dirty-flag loop, interaction dispatch
├── EventBridge.ts            # EventBus subscription → dirty flags
└── components/
    ├── colors.ts             # Shared palette (type colors, UI chrome)
    ├── PlayerStats.ts        # HP bar, block, energy orbs, power list
    ├── EnemyStats.ts         # HP bar, block, intent text, power list
    ├── BattleLog.ts          # Scrollable log panel (hook into ctx.log)
    ├── CardRenderer.ts       # Static card graphic factory (Graphics + Text)
    ├── CardContainer.ts      # Interactive card wrapper (hover, click)
    ├── HandArea.ts           # Hand layout (overlapping cards), energy check
    ├── EndTurnButton.ts      # End turn button (bottom-right)
    ├── TargetOverlay.ts      # Enemy highlight for attack target selection
    ├── ChoiceModal.ts        # Full-screen card selection modal (PendingChoiceAction)
    ├── PileButton.ts         # Small button showing pile name + count (draw/discard/exhaust)
    ├── PileViewerModal.ts    # Full-screen modal to browse cards in a pile (non-interactive grid)
    └── GameOverScreen.ts     # Victory/defeat overlay
```

### UI update mechanism: event-driven + dirty flags

```
Engine state change
  → GameEvent published to EventBus
  → EventBridge.onEvent() maps event type → dirty flag (player_stats | enemy_stats | hand | log | modal)
  → BattleScene.markDirty(area)
  → Pixi.js ticker frame fires
  → BattleScene.update() iterates dirty flags, calls component.refresh()
  → Each component: removeChildren() → read latest GameContext → create new Graphics/Text
```

**Why destroy-and-rebuild**: Simple, correct, no state reconciliation bugs. Performance is fine for ~10 cards + 2 characters.

### Dirty flag mapping (EventBridge)

| Events | Dirty Flags |
|--------|-------------|
| `card_drawn/played/discarded/exhausted/moved` | `hand`, `player_stats` |
| `attack_started/attacked/damage_taken/hp_lost/block_gained` | `enemy_stats`, `player_stats`, `log` |
| `turn_started/turn_ended` | `player_stats`, `enemy_stats`, `hand` |
| `energy_gained` | `player_stats` |
| `power_applied/power_removed` | `player_stats`, `enemy_stats` |
| `enemy_killed` | `enemy_stats`, `log` |
| `battle_started` | `player_stats`, `enemy_stats`, `hand` |
| `battle_ended` | `modal` |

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
