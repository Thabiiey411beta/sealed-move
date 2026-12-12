using System;
using System.Runtime.InteropServices;
using UnityEngine;

/// <summary>
/// Bridge to the encrypted on-chain vault (SealedMiner contract on Sepolia).
///
/// SCAFFOLD ONLY — no Unity build exists yet. The shipped web build talks
/// to the Zama relayer SDK directly (encrypt rig tier, user-decrypt vault,
/// public-decrypt cash-out score, KMS proof verified on-chain). In a Unity
/// WebGL build these calls would route through a .jslib plugin into the
/// same JS flow; the extern declarations below mark that seam. On Android
/// the equivalent is a WalletConnect-style deep link.
///
/// Contract: 0x8Bc7c6Fd2a60e8b3027B435b1607b05D05FD321d (Sepolia testnet)
/// </summary>
public class FheVaultBridge : MonoBehaviour
{
    public const string MinerContract = "0x8Bc7c6Fd2a60e8b3027B435b1607b05D05FD321d";

    public event Action<string> OnVaultStatus;
    public event Action<ulong, ulong> OnVaultDecrypted; // balance, hashpower
    public event Action<ulong> OnCashOutFinalized;     // revealed score

#if UNITY_WEBGL && !UNITY_EDITOR
    [DllImport("__Internal")] static extern void SealedMiner_StartMining();
    [DllImport("__Internal")] static extern void SealedMiner_ClaimYield();
    [DllImport("__Internal")] static extern void SealedMiner_BuyRigEncrypted(int tier);
    [DllImport("__Internal")] static extern void SealedMiner_DecryptVault();
    [DllImport("__Internal")] static extern void SealedMiner_CashOut();
#endif

    public void StartMining() => NotBuiltYet(nameof(StartMining));
    public void ClaimYield() => NotBuiltYet(nameof(ClaimYield));
    public void BuyRigEncrypted(int tier) => NotBuiltYet(nameof(BuyRigEncrypted));
    public void DecryptVault() => NotBuiltYet(nameof(DecryptVault));
    public void CashOut() => NotBuiltYet(nameof(CashOut));

    void NotBuiltYet(string op) =>
        OnVaultStatus?.Invoke($"{op}: Unity vault bridge is a post-hackathon scaffold — use the web build.");
}
