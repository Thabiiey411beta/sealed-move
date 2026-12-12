using System;
using UnityEngine;

/// <summary>
/// Prestige: cash out the empire for Sealed Shares (permanent +% production).
/// When a sealed mine is running on-chain, the web build cashes that out
/// first (score revealed with a KMS proof) — see FheVaultBridge.
/// Mirrors prestigeShares()/prestige() in the web engine.
/// </summary>
public class PrestigeSystem : MonoBehaviour
{
    public const double ShareBonus = 0.03; // +3% production per share
    public const double MinRunCoins = 1_000_000;

    public EconomyManager economy;

    public int SharesAvailable =>
        (int)Math.Floor(20 * Math.Sqrt(economy.state.runCoins / 1_000_000));

    /// <summary>Reset the empire, keep shares/contracts/lifetime stats. Returns shares gained.</summary>
    public int Prestige()
    {
        int gained = SharesAvailable;
        if (gained <= 0) return 0;
        var s = economy.state;
        var fresh = new GameState
        {
            shares = s.shares + gained,
            prestiges = s.prestiges + 1,
            lifetimeCoins = s.lifetimeCoins,
            goalsClaimed = s.goalsClaimed,
            taps = s.taps,
            lastSeenUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds(),
        };
        economy.state = fresh;
        return gained;
    }
}
