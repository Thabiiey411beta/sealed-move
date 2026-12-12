using System.IO;
using UnityEngine;

/// <summary>JSON save in persistentDataPath; mirrors the web localStorage save.</summary>
public static class SaveSystem
{
    static string Path => System.IO.Path.Combine(Application.persistentDataPath, "sealed-miner-save.json");

    public static void Save(GameState state)
    {
        state.lastSeenUnix = System.DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        File.WriteAllText(Path, JsonUtility.ToJson(state));
    }

    public static GameState Load()
    {
        if (!File.Exists(Path)) return new GameState();
        try { return JsonUtility.FromJson<GameState>(File.ReadAllText(Path)) ?? new GameState(); }
        catch { return new GameState(); }
    }

    public static void Wipe()
    {
        if (File.Exists(Path)) File.Delete(Path);
    }
}
