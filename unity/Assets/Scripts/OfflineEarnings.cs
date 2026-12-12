using System;
using UnityEngine;

/// <summary>
/// Offline earnings from the automated chain only, capped (8h at 50% base
/// rate; research raises both). Mirrors offlineEarnings() in the web engine.
/// </summary>
public class OfflineEarnings : MonoBehaviour
{
    public EconomyManager economy;
    public double offlineRate = 0.5;
    public double offlineCapHours = 8;

    /// <summary>Call on launch with the saved state; show a claim modal if amount > 0.</summary>
    public (double amount, double cappedHours) Compute(GameState saved)
    {
        long now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        double elapsed = Math.Max(0, now - saved.lastSeenUnix);
        if (elapsed <= 120) return (0, 0);
        double capped = Math.Min(elapsed, offlineCapHours * 3600);
        double rate = economy.AutomatedRate;
        if (rate == 0)
        {
            double total = 0;
            for (int i = 0; i < economy.floors.Length; i++) total += economy.FloorRate(i);
            rate = total * 0.1; // crews trickle by hand
        }
        return (rate * capped * offlineRate, capped / 3600);
    }
}
