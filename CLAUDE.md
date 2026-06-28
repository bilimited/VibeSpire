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
           RunState (deck, HP, gold, companions, inventory — serialization layer)
                │
         persistent GameContext (Player, Companions, Powers, Cards, ActionQueue, EventBus)
```

- **`GameDirector`** (`src/game/GameDirector.ts`) is the central orchestrator. It owns `RunState`, a **persistent `GameContext`** (created once per run), and a **persistent `BattleEngine`**. It manages scene transitions and map-level actions.
- **`RunState`** (`src/run/state.ts`) is now a **serialization/deserialization layer** for the persistent `GameContext`. It mirrors Player HP, companion states, deck (DeckEntry list), gold, and inventory into serializable form. `syncFromContext(ctx)` is called after every battle and map-level action to keep RunState in sync.
- **Persistent GameContext**: Created once by `BattleFactory.createRunContext()` at run start. Player, Companions, Powers, cards, ActionQueue, EventBus all persist across battles. Enemies are spawned/removed per battle via `factory.prepareBattle()` / `factory.cleanupBattle()`.
- **Map-level state changes now use the Action system**: `HealAction`, `LoseHpAction`, `ChangeMaxHpAction`, `EquipItemAction`, `UnequipItemAction`, `AddItemAction`, `RemoveItemAction`, `UseItemAction` — all work on the persistent `GameContext` both inside and outside battle. EventBus events fire normally; if no `EventBridge` (BattleScene) is active, events are harmless.
- **EventBus** is fully domain-agnostic (pure pub/sub on `{type: string}`) — reusable in any context. **ActionQueue** is persistent across battles (cleared between battles via `clear()`).

### Battle-layer data flow

```
CardEffect → pushes GameAction → ActionQueue executes → mutates GameContext → publishes GameEvent → Power hooks react
```

The same Action/EventBus pipeline works **outside battle** for map-level operations (encounter outcomes, item use, equip/unequip).

1. **CardEffects** never mutate state directly; they create `GameAction` objects and push them onto the `ActionQueue`.
2. **Actions** — 22 `GameAction` subclasses are the sole entry point for state changes. **Core combat**: `DamageAction`, `GainBlockAction`, `DrawCardsAction`, `DiscardCardAction`, `MoveCardAction`, `ExhaustCardAction`, `RemoveCardAction`, `ApplyPowerAction`, `GainEnergyAction`, `HealAction`, `IndirectDamageAction`, `LoseHpAction`, `ChangeMaxHpAction`, `AddCardAction`, `KillAction`, `PlayCardAction`, `PendingChoiceAction`, `WaitForContinueAction`. **Item actions** (`src/items/actions.ts`): `UseItemAction`, `EquipItemAction`, `UnequipItemAction`, `AddItemAction`, `RemoveItemAction`.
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
| `src/battle/factory.ts` | `BattleFactory` — two-phase lifecycle: `createRunContext()` (once, persistent deck only) → `prepareBattle()` (spawn enemies, re-add equipment battle-scoped cards) / `cleanupBattle()` (remove enemies, battle-scoped Powers & cards) |
| `src/data/cards/registry.ts` | `CardRegistry` — card definition lookup by id |
| `src/data/enemies/registry.ts` | `EnemyRegistry` — enemy definition lookup |
| `src/data/companions/registry.ts` | `CompanionRegistry` — companion definition lookup |
| `src/data/enemy_groups/` | `EnemyPool` — weighted enemy group selection by level range |
| `src/data/encounters/` | `EncounterRegistry` — event-stage-choice-outcome encounter definitions |
| `src/data/items/` | `ItemRegistry` — item definition lookup (consumables, equipment, accessories) |
| `src/data/powers/` | `PowerRegistry` — factory-based power creation; `definitions.ts` for built-in powers |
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
| `src/power/base.ts` | `Power` abstract — 12 hooks; `BattleScopedPower` for card-granted powers auto-removed at battle end |
| `src/power/hooks.ts` | Custom Power reference documentation (usage patterns) |
| `src/items/instance.ts` | `ItemInstance`, `EquippableItemInstance` — runtime item objects |
| `src/items/definitions.ts` | `ItemDefinition`, `EquippableItemDefinition`, `SlotType` — item templates |
| `src/items/actions.ts` | `UseItemAction`, `EquipItemAction`, `UnequipItemAction`, `AddItemAction`, `RemoveItemAction` |
| `src/items/equipment_power.ts` | `EquipmentPower` — Power subclass for equipment effects (persists across battles) |
| `src/console/battle_console.ts` | Interactive CLI — chalk-based rendering, readline-sync input, prompt handler |
| `src/console/battle_data.ts` | Concrete Power subclasses, card definitions, custom effects, `buildBattle()` |
| `src/index.ts` | Entry point — calls `runInteractiveBattle()` |

### Power hierarchy

```
Power (battleScoped = false)
├── BattleScopedPower (category = BUFF, battleScoped = true)
│   ├── StrengthPower, VulnerablePower, DexterityPower
│   ├── CannotDrawPower, ThornsPower
│   └── BarricadePower, FeelNoPainPower
├── EquipmentPower (category = EQUIPMENT, battleScoped = false)
│   ├── IronSwordPower, LeatherArmorPower
│   ├── HeavyArmorPower, LuckyCharmPower
│   └── ThornRingPower
└── (future) TraitPower (category = TRAIT, battleScoped = false)
    ← character innate traits, not yet implemented
```

**`PowerCategory`** (`src/power/base.ts`) is a semantic enum (`BUFF | EQUIPMENT | TRAIT`) that answers "what kind of effect is this?" It is independent of `battleScoped` (which answers "when does this expire?"). Use `category` for filtering — e.g. "double all positive Buffs" should only target `PowerCategory.BUFF`, not equipment or trait powers. `Character.getPowersByCategory(c)` and `Character.getBuffs()` provide convenient filtering.

**`BattleScopedPower`** (`src/power/base.ts`) is the base class for card-granted buffs/debuffs. In `cleanupBattle()`, all powers with `battleScoped === true` are automatically removed from Player and Companions via `PowerRemoveReason.BATTLE_END`. Equipment powers extend `EquipmentPower` and persist as long as the equipment is equipped.

### Custom Power pattern

Extend `BattleScopedPower` for card-granted buffs/debuffs (auto-sets `category = BUFF`), `EquipmentPower` for equipment effects (`category = EQUIPMENT`), or `Power` directly for other persistent powers (set `category` explicitly). Set `powerId` and `name`, override relevant hooks. Examples in `src/data/powers/definitions.ts`: `StrengthPower`, `VulnerablePower`, `ThornsPower`, `BarricadePower`, `FeelNoPainPower`.

### Battle-scoped card lifecycle

Cards have a symmetric `battleScoped` flag (mirroring `Power.battleScoped`):

```
Persistent deck (RunState.deck)
        │
        ▼
prepareBattle()
  1. collectAllCardsToDrawPile() — persistent cards → DRAW_PILE (battleScoped = false)
  2. Equipment: fresh CardInstances → DRAW_PILE (battleScoped = true)
        │
        ▼
  [ Battle: cards flow between zones normally ]
        │
        ▼
cleanupBattle()
  → removeBattleScopedCards() — battleScoped cards removed from ALL zones
  → Persistent cards remain in their current zones
  → Next prepareBattle() collects them back to DRAW_PILE
```

- **`CardInstance.battleScoped`** (`src/card/instance.ts`): if `true`, the card is removed from all zones at battle end. Equipment-bound cards are re-added fresh each `prepareBattle()`. In-combat status/curse cards should also set this flag.
- **`Character.removeBattleScopedCards()`** (`src/character/base.ts`): sweeps all 6 card zones and removes cards with `battleScoped === true`.
- **Equipment cards now battle-scoped**: `boundCardIds` are granted in `prepareBattle()` (not `createRunContext()`). Equip/Unequip mid-run requires no card tracking — the next `prepareBattle()` reads the current equipment state.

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
├── MapScene.ts               # Map exploration — node graph, party HUD, consumable panel
├── EncounterScene.ts         # Encounter/event screen — stage-choice-outcome flow
├── EventBridge.ts            # EventBus subscription → dirty flags + VFX triggers (destroy on scene exit)
├── layout.ts                 # Shared layout constants
└── components/
    ├── colors.ts             # Shared palette (type colors, UI chrome)
    ├── battle/               # Battle-scene components
    │   ├── PlayerStats.ts    # HP bar, block, energy orbs, power list
    │   ├── EnemyStats.ts     # HP bar, block, intent text, power list
    │   ├── CompanionStats.ts # Companion HP bar, block, power list
    │   ├── BattleLog.ts      # Scrollable log panel (hook into ctx.log)
    │   ├── CardRenderer.ts   # Static card graphic factory (Graphics + Text)
    │   ├── CardContainer.ts  # Interactive card wrapper (hover, click)
    │   ├── HandArea.ts       # Hand layout (overlapping cards), energy check
    │   ├── EndTurnButton.ts  # End turn button (bottom-right)
    │   ├── TargetOverlay.ts  # Enemy highlight for attack target selection
    │   ├── ChoiceModal.ts    # Full-screen card selection modal (PendingChoiceAction)
    │   ├── PileButton.ts     # Small button showing pile name + count
    │   ├── PileViewerModal.ts# Full-screen modal to browse cards in a pile
    │   ├── GameOverScreen.ts # Victory/defeat overlay
    │   ├── ContinueOverlay.ts# "Click to continue" overlay (WaitForContinueAction)
    │   ├── InventoryButton.ts# Toggle inventory panel button
    │   ├── InventoryPanel.ts # Inventory panel — item slots, use/drop
    │   └── EquipmentView.ts  # Equipment slots display (weapon, armor, accessories)
    ├── map/                  # Map-scene components
    │   ├── MapNodeRenderer.ts# Map node graphic factory
    │   ├── MapNodeContainer.ts# Interactive map node wrapper
    │   └── MapEdgeRenderer.ts# Map edge/connection line renderer
    └── vfx/                  # Visual effects
        ├── ScreenShake.ts    # Screen shake VFX on damage/kill
        └── FloatingNumber.ts # Floating damage/block numbers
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
