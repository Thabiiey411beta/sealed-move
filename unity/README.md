# Sealed Miner — Unity Port Scaffold (post-hackathon)

**Honest status: this is a scaffold, not a Unity build.** There is no Unity
project, scene, or WebGL build in this folder yet, and none is claimed in
the submission. The shipped game for Zama Season 5 is the web build at
https://sealed-move.vercel.app (React + canvas, same game systems).

Why not Unity for the hackathon? Checked 12 Dec 2026: no Unity installed
on the build VM (8 GB RAM / 4 cores), and license activation + the WebGL
build module + a JS bridge for the FHE wallet/relayer flow could not
reliably ship before the submission deadline (Tue 15 Dec 2026 13:59 SAST).
Shipping a broken Unity WebGL build would have been worse than shipping
the same idle-tycoon systems in the browser, where the wallet and Zama
relayer SDK already work.

## What's here

`Assets/Scripts/` contains C# mirrors of the shipped web game's core
systems, written to drop into a Unity 2022 LTS+ project:

| Script | Mirrors (web) | Role |
|---|---|---|
| `BusinessDefinition.cs` | `FLOORS` in `frontend/src/game/engine.ts` | ScriptableObject per production floor |
| `EconomyManager.cs` | `engine.ts` advance/rates/bottleneck | Production chain: floors → elevator → warehouse |
| `ManagerSystem.cs` | managers + chain upgrades | Hiring, automation, bottleneck upgrades |
| `PrestigeSystem.cs` | prestige / Sealed Shares | Cash-out reset with permanent multiplier |
| `OfflineEarnings.cs` | offline earnings | Away-time accrual, capped, claim modal |
| `SaveSystem.cs` | localStorage save | JSON save in `Application.persistentDataPath` |
| `BigNumberFormatter.cs` | `fmt()` | K/M/B/T/Qa/Qi formatting |
| `FheVaultBridge.cs` | Vault tab / relayer SDK calls | Interface + WebGL JS-bridge stub for the encrypted vault |

Economy numbers (floor costs, 1.15x growth, manager prices, milestone
doubling at 10/25/50/100/200/400, prestige curve) match the web engine,
whose pacing is verified by `frontend/scripts/simulate-pacing.mjs`.

## Port plan (after the hackathon)

1. Create the Unity project (2022 LTS, WebGL + Android targets), import
   these scripts, build the mine scene with sprites/animation to match
   the web canvas scene.
2. Implement `FheVaultBridge` for WebGL via a `.jslib` plugin calling the
   same `@zama-fhe/relayer-sdk` flow the web build uses (encrypt tier,
   user-decrypt vault, public-decrypt cash-out score). On Android, route
   through a WalletConnect-style deep link instead.
3. Re-run the pacing simulation against the C# economy before balancing
   changes; keep numbers in one place (`BusinessDefinition` assets).
