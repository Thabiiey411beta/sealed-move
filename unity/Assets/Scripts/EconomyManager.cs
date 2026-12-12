using System;
using UnityEngine;

/// <summary>
/// The production chain: floors produce ore into storage, manager-run
/// floors haul through the elevator and warehouse caps into coins.
/// Mirrors advance()/automatedRate()/bottleneck() in the web engine.
/// </summary>
public class EconomyManager : MonoBehaviour
{
    public BusinessDefinition[] floors;
    public GameState state = new GameState();

    public double PrestigeMultiplier => 1 + state.shares * PrestigeSystem.ShareBonus;

    public double FloorRate(int i) =>
        state.units[i] * floors[i].baseRate
        * BusinessDefinition.MilestoneMultiplier(state.units[i])
        * PrestigeMultiplier;

    public double StorageCap(int i) => Math.Max(50, FloorRate(i) * 120);
    public double ElevatorCap => 30 * Math.Pow(3.2, state.elevatorLevel - 1);
    public double WarehouseCap => 26 * Math.Pow(3.2, state.warehouseLevel - 1);

    public double AutomatedRate
    {
        get
        {
            double managed = 0;
            for (int i = 0; i < floors.Length; i++)
                if (state.managers[i]) managed += FloorRate(i);
            return Math.Min(managed, Math.Min(ElevatorCap, WarehouseCap));
        }
    }

    void Update() => Advance(Time.deltaTime);

    public void Advance(double dt)
    {
        if (dt <= 0) return;
        for (int i = 0; i < floors.Length; i++)
        {
            if (state.units[i] == 0) continue;
            state.stored[i] = Math.Min(StorageCap(i), state.stored[i] + FloorRate(i) * dt);
        }
        double budget = Math.Min(ElevatorCap, WarehouseCap) * dt;
        for (int i = 0; i < floors.Length && budget > 0; i++)
        {
            if (!state.managers[i] || state.stored[i] <= 0) continue;
            double take = Math.Min(state.stored[i], budget);
            state.stored[i] -= take;
            budget -= take;
            Earn(take);
        }
        state.lastSeenUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
    }

    public void Earn(double amount)
    {
        state.coins += amount;
        state.lifetimeCoins += amount;
        state.runCoins += amount;
    }

    /// <summary>Manual collect: hand-carry a floor's stored ore to coins.</summary>
    public double CollectFloor(int i)
    {
        double amount = state.stored[i];
        state.stored[i] = 0;
        Earn(amount);
        return amount;
    }

    public bool BuyUnits(int i, int qty)
    {
        double cost = floors[i].BulkCost(state.units[i], qty);
        if (qty <= 0 || state.coins < cost) return false;
        state.coins -= cost;
        state.units[i] += qty;
        return true;
    }
}

/// <summary>Serializable save shape; mirrors the web GameState.</summary>
[Serializable]
public class GameState
{
    public double coins = 15;
    public int[] units = new int[7];
    public double[] stored = new double[7];
    public bool[] managers = new bool[7];
    public int elevatorLevel = 1;
    public int warehouseLevel = 1;
    public string[] upgrades = Array.Empty<string>();
    public string[] goalsClaimed = Array.Empty<string>();
    public int shares;
    public int prestiges;
    public double lifetimeCoins;
    public double runCoins;
    public long taps;
    public long lastSeenUnix;
}
