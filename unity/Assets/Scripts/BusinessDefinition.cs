using UnityEngine;

/// <summary>
/// One production floor (Hand Pick Crew ... Orbital Relay Mine).
/// Numbers mirror FLOORS in frontend/src/game/engine.ts — keep in sync.
/// </summary>
[CreateAssetMenu(menuName = "Sealed Miner/Business Definition")]
public class BusinessDefinition : ScriptableObject
{
    public string id;
    public string displayName;
    [TextArea] public string blurb;
    public double baseCost = 15;
    public double costGrowth = 1.15;
    /// <summary>Ore (coins) per second per unit, before multipliers.</summary>
    public double baseRate = 0.7;
    public string managerName;
    public string managerTitle;
    public double managerCost = 180;
    public Color floorColor = Color.white;

    /// <summary>Milestone multiplier: output doubles at 10/25/50/100/200/400 units.</summary>
    public static double MilestoneMultiplier(int units)
    {
        double mult = 1;
        foreach (int t in new[] { 10, 25, 50, 100, 200, 400 })
            if (units >= t) mult *= 2;
        return mult;
    }

    /// <summary>Cost of buying qty more units (geometric series).</summary>
    public double BulkCost(int owned, int qty)
    {
        double first = baseCost * System.Math.Pow(costGrowth, owned);
        return first * (System.Math.Pow(costGrowth, qty) - 1) / (costGrowth - 1);
    }
}
