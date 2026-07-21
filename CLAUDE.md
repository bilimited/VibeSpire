# CLAUDE.md

Guidance for coding agents working in this repository.

## Commands

```bash
npm run dev       # Start the Vite development server on port 3000
npm run dev:ui    # Alias of npm run dev
npm start         # Alias of npm run dev
npm test          # Run deterministic tests with Node's built-in test runner
npm run check     # Type-check with tsc --noEmit
npm run build     # Create the production bundle in dist/
```

The automated suite currently covers presentation scheduling. Domain coverage is
still missing. Run `npm test` and `npm run check` for all code changes, plus
`npm run build` for changes that affect the application entry, bundling, or UI.

## Project Overview

VibeSpire is a Slay-the-Spire-inspired roguelike card game written in strict
TypeScript. PixiJS v8 renders the UI; Vite provides the browser build. The entry
point is `index.html` -> `src/ui/index.ts`.

The application has two domain scopes:

- Meta-game: map traversal, encounters, inventory, and cross-battle progress.
- Battle: turn flow, cards, actions, powers, enemies, and companions.

Known architectural gaps and recommended follow-up work are tracked in
`ARCHITECTURE_ISSUES.md`.

## Architecture

```text
                    RunBootstrap
                         |
                persistent GameContext
                 (runtime source of truth)
                         |
MapScene <--------> GameDirector
                         |
               +---------+---------+
               |                   |
        EncounterRunner       BattleSession
               |                   |
        EncounterScene       BattleScene / EventBridge

                    BattleEngine
                         |
CardEffect -> ActionQueue -> GameAction -> state mutation -> EventBus
                                                          |        |
                                                       Powers   EventBridge
                                                                    |
                                                               Pixi UI refresh
```

### Application orchestration

The application layer under `src/game` is split by lifecycle responsibility:

- `RunBootstrap` creates registries, initial content, `GameContext`,
  `BattleEngine`, `BattleFactory`, map, and chapter pools.
- `GameDirector` only coordinates map routing, scene visibility, map inventory
  callbacks, and map HUD refreshes.
- `BattleSession` exclusively owns BattleScene/EventBridge creation, the
  `battle_ended` subscription, engine start/end, and factory prepare/cleanup.
- `EncounterRunner` exclusively owns EncounterScene, condition filtering,
  stage iteration, and encounter command interpretation. It returns either a
  completed result or a request to enter battle.

`src/battle/factory.ts` controls the runtime lifecycle:

1. `createRunContext()` creates the persistent player, companions, deck,
   inventory, queue, event bus, random source, and logger once per run.
2. `prepareBattle()` resets battle state, spawns enemies, copies every card in
   `Player.deck` into the battle draw pile, and adds fresh equipment-bound cards.
3. `cleanupBattle()` removes enemies, queued work, battle-scoped powers, every
   battle card instance, and transient combat state.

The persistent `GameContext` is the only runtime source of truth for HP, gold,
companions, cards, powers, and inventory. `Player.deck` is the only permanent
deck. Its `CardInstance` objects never enter draw, hand, discard, exhaust,
limbo, or removed zones and never subscribe card components to battle events.
Battle card zones contain independent copies created at battle start and are
fully emptied at battle end. Combat code must never add, remove, or move a
`Player.deck` instance; permanent deck changes use the dedicated deck actions.
`GameMap` separately owns map traversal state. Save/load is not implemented; a
future save DTO must be generated from these runtime objects at the boundary and
must not participate in gameplay mutations.

### Runtime context

`src/core/context.ts` defines the dependency hub shared by domain operations:

```ts
interface GameContext {
  player: Player;
  companions: Companion[];
  enemies: Enemy[];
  gold: number;
  action_queue: ActionQueue;
  event_bus: EventBus;
  random: Random;
  battle_state: BattleState;
  log: GameLogger;
}
```

Keep domain logic independent of PixiJS. Domain modules may depend on
`GameContext`, actions, events, definitions, and registries, but must not import
from `src/ui`.

### Actions, events, and prompts

The intended mutation pipeline is:

```text
CardEffect -> enqueue GameAction -> ActionQueue.runAll(ctx)
           -> GameAction.execute(ctx) -> publish GameEvent
```

- `src/actions.ts` contains combat and card actions.
- `src/items/actions.ts` contains inventory and equipment actions.
- `src/core/action_queue.ts` executes actions synchronously in FIFO order.
- `src/events.ts` defines the discriminated event union.
- `src/core/event_bus.ts` supports typed subscriptions and global listeners.

Use actions for observable domain mutations so powers, logging, and UI receive
the expected events. Avoid direct card-zone, HP, power, and inventory mutation
outside lifecycle/bootstrap code.

`PendingChoiceAction` and `WaitForContinueAction` pause the queue. The queue
exposes the pending prompt; `BattleEngine` awaits its registered `PromptHandler`,
inserts callback-produced actions at the queue front, and resumes execution.
The UI registers this handler in `BattleScene.setEngine()`.

### Battle engine

`src/battle/engine.ts` owns battle flow, not individual card behavior. Its main
surface is:

```ts
class BattleEngine {
  setPromptHandler(handler: PromptHandler): void;
  startBattle(): void;
  playCard(card: CardInstance, target?: Character | Character[] | null): Promise<void>;
  endPlayerTurn(): Promise<void>;
  checkBattleEnd(): void;
  useItem(itemUid: string): void;
}
```

Turn order is player -> living companions -> living enemies -> next player turn.
Enemy and companion turns may enqueue actions but interactive choices are only
resolved through the battle prompt handler.

### Cards, powers, and items

- `CardDefinition` is shared immutable template data; `CardInstance` holds
  mutable runtime state. Card definitions clone their effects and components for
  each instance. `CardInstance.createBattleCopy()` creates fresh effects,
  components, counters, temporary modifiers, ownership, and zone state while
  carrying permanent card properties into combat.
- Card upgrades are not implemented; do not add upgrade metadata to card data.
- `CardEffect.execute()` should enqueue actions through its `EffectContext`.
- `CardComponent` provides event-driven behavior attached to one card instance.
- `Power` modifies numeric/rule hooks and can react to global game events.
- Every card in a battle zone is battle-scoped by ownership and is discarded
  after battle, including copies of permanent deck cards and generated status
  cards. `BattleScopedPower` is removed after battle; `EquipmentPower` and other
  non-battle-scoped Powers can persist across battles.
- Item definitions and instances follow the same definition/runtime split.

Power category and lifetime are separate concepts. Use `PowerCategory` for
semantic filtering and `battleScoped`/duration for cleanup behavior.

When adding content:

1. Define templates under the matching `src/data/<domain>/definitions.ts` or
   card data file.
2. Register them through the domain registry factory.
3. Put reusable behavior in actions, effects, components, or powers rather than
   branching on content IDs in `BattleEngine` or UI code.

### Encounters and commands

Encounter data in `src/data/encounters` is organized as stages, choices,
conditions, and ordered outcomes. `src/core/command` interprets outcome lists:

```text
EncounterChoice.outcomes -> CommandInterpreter -> registered handler
                                              -> continue / jump / exit
```

Add a new outcome by updating `OutcomeType`, its data fields, and the exhaustive
`gameCommandHandlers` record. State-changing handlers should delegate to domain
actions. `ADVANCE`, `END_ENCOUNTER`, and `ENTER_BATTLE` are flow-control commands.

### UI

`src/ui` is a PixiJS scene/component layer with a fixed 1280x720 logical canvas
scaled to the viewport.

- `PixiApp` initializes the canvas and scaling.
- `MapScene`, `EncounterScene`, and `BattleScene` render the active workflow.
- `EventBridge` maps domain events to `BattleScene` dirty flags and VFX.
- `BattlePresentationController` maps semantic domain events to scene-local
  animation clips. `UIAnimationQueue` sequences clips without making the domain
  `ActionQueue` asynchronous.
- Battle components rebuild from the current `GameContext` when their area is
  dirty. Temporary visual snapshots may lag behind `GameContext` while an
  animation is playing, but are reconciled when the presentation queue becomes
  idle and never act as gameplay state.

UI interaction should call `BattleEngine` or application callbacks. Do not
mutate domain entities directly from a Pixi component. Every subscription or
global DOM listener added by a scene/component must have a matching teardown.

## Key Paths

| Path | Responsibility |
| --- | --- |
| `src/game/RunBootstrap.ts` | Registries and default persistent run creation |
| `src/game/GameDirector.ts` | Map routing and top-level workflow coordination |
| `src/game/BattleSession.ts` | Per-battle scene, subscription, and cleanup lifecycle |
| `src/game/EncounterRunner.ts` | Encounter stages, conditions, commands, and result |
| `src/battle/engine.ts` | Turn flow, targeting, prompts, victory/defeat |
| `src/battle/factory.ts` | Persistent context and per-battle lifecycle |
| `src/core/context.ts` | Runtime dependency contract |
| `src/core/action_queue.ts` | Ordered action execution and prompt pause/resume |
| `src/core/event_bus.ts` | Domain event publication/subscription |
| `src/core/command/` | Data-driven encounter outcome interpreter |
| `src/actions.ts` | Combat/card state mutations |
| `src/card/`, `src/power/`, `src/items/` | Core domain models |
| `src/data/` | Content definitions and registries |
| `src/ui/` | Pixi scenes, components, layout, and VFX |
| `BATTLE_UI_ANIMATION.md` | Battle presentation queue, event mapping, extension, and lifecycle guidance |
