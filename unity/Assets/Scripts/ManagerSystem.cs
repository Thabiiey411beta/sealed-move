using UnityEngine;

/// <summary>
/// Managers automate a floor's hauling; elevator/warehouse upgrades raise
/// the chain caps. Mirrors hireManager()/upgradeChain() in the web build.
/// </summary>
public class ManagerSystem : MonoBehaviour
{
    public EconomyManager economy;

    public double ElevatorUpgradeCost => System.Math.Round(350 * System.Math.Pow(4.2, economy.state.elevatorLevel - 1));
    public double WarehouseUpgradeCost => System.Math.Round(300 * System.Math.Pow(4.2, economy.state.warehouseLevel - 1));

    public bool HireManager(int floor)
    {
        var def = economy.floors[floor];
        var s = economy.state;
        if (s.managers[floor] || s.units[floor] == 0 || s.coins < def.managerCost) return false;
        s.coins -= def.managerCost;
        s.managers[floor] = true;
        return true;
    }

    public bool UpgradeElevator()
    {
        var s = economy.state;
        if (s.coins < ElevatorUpgradeCost) return false;
        s.coins -= ElevatorUpgradeCost;
        s.elevatorLevel++;
        return true;
    }

    public bool UpgradeWarehouse()
    {
        var s = economy.state;
        if (s.coins < WarehouseUpgradeCost) return false;
        s.coins -= WarehouseUpgradeCost;
        s.warehouseLevel++;
        return true;
    }

    /// <summary>Which link caps income right now: floors/elevator/warehouse/managers.</summary>
    public string Bottleneck
    {
        get
        {
            double managed = 0, unmanaged = 0;
            for (int i = 0; i < economy.floors.Length; i++)
            {
                if (economy.state.managers[i]) managed += economy.FloorRate(i);
                else unmanaged += economy.FloorRate(i);
            }
            if (managed <= economy.ElevatorCap && managed <= economy.WarehouseCap)
                return unmanaged > managed && unmanaged > 0 ? "managers" : "floors";
            return economy.ElevatorCap <= economy.WarehouseCap ? "elevator" : "warehouse";
        }
    }
}
