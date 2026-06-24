# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm start        # Run interactive battle console
npm run dev      # Dev mode with auto-restart on file changes
npm run build    # Type-check only (tsc --noEmit)
```

## Architecture

This is a Slay-the-Spire-inspired card battle engine (Node.js + TypeScript, ESM). Engine and UI are fully decoupled — the console UI (`BattleConsole`) plugs into the engine via `setPromptHandler()`.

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
| `src/core/prompt.ts` | `PlayerPrompt` / `ChoiceResult` types |
| `src/card/definition.ts` | `CardDefinition` — immutable card template |
| `src/card/instance.ts` | `CardInstance` — runtime card with modifiers and effects |
| `src/card/effect.ts` | `CardEffect` abstract + 5 built-in effects (`DamageEffect`, `GainBlockEffect`, `DrawCardsEffect`, `ApplyPowerEffect`, `GainEnergyEffect`) |
| `src/card/effect_context.ts` | `EffectContext` — separates card effect deps from circular references |
| `src/card/component.ts` | `CardComponent` — attachable per-card behavior (event-driven) |
| `src/character/base.ts` | `Character` abstract — HP, block, energy, card zones, Power management |
| `src/character/player.ts` | `Player` — turn start: refill energy, check block retention |
| `src/character/enemy.ts` | `Enemy` + `IntentPattern` — cycling intent sequence system |
| `src/power/base.ts` | `Power` abstract — 10+ hooks, all identity/permissive defaults |
| `src/console/battle_console.ts` | Interactive CLI — rendering, target selection, prompt handler, main loop |
| `src/console/battle_data.ts` | Concrete Power subclasses, card definitions, custom effects, `buildBattle()` |
| `src/index.ts` | Entry point — calls `runInteractiveBattle()` |

### Custom Power pattern

Extend `Power`, set `powerId` and `name`, override relevant hooks. Examples in `src/console/battle_data.ts`: `StrengthPower`, `VulnerablePower`, `ThornsPower`, `BarricadePower`, `FeelNoPainPower`.

### Custom card effect pattern

Extend `CardEffect`, implement `execute(ec: EffectContext)`. Push actions into `ec.ctx.action_queue`. For player interaction, push `PendingChoiceAction`. See `RecklessChargeEffect`, `PrepareCardEffect`, `BurningPactEffect`, `FiendFireEffect` in `src/console/battle_data.ts`.
