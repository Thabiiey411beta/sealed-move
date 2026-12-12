// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint8, euint64, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title SealedMiner — confidential single-player mining tycoon
/// @notice A solo idle-tycoon whose real state lives encrypted on-chain.
///         Each miner's coin balance and hashpower are `euint64` handles
///         ACL-ed to that player only (they can user-decrypt their own
///         vault through the relayer; nobody else can). The lucky-vein
///         multiplier (1x-4x, rolled with `FHE.randEuint8` at start) is
///         ACL-ed to this contract ONLY — not even the player knows it
///         until the cash-out score is revealed. Rig purchases take an
///         ENCRYPTED tier, and the affordability check is a homomorphic
///         `FHE.select`: insufficient funds is a silent no-op, so an
///         observer cannot tell a successful buy from a failed one, nor
///         which tier was bought.
///
///         Yield is computed homomorphically at claim time:
///           yield = hashpower x secondsAccrued(capped) x vein
///         Local frontend clicks never mint on-chain coins; only
///         encrypted hashpower and elapsed time do.
///
///         The ONLY value ever made publicly decryptable is the final
///         cash-out score handle. `finalizeCashOut` verifies the KMS
///         decryption proof with `FHE.checkSignatures` before recording
///         the score, so a forged cleartext cannot fake a leaderboard
///         entry. Rivals see that you are mining — never your balance,
///         hashpower, purchases or vein luck — so a tycoon race cannot
///         be scouted or copied. If this state were public, the whole
///         strategy layer would be visible and the game would break.
contract SealedMiner is ZamaEthereumConfig {
    enum State {
        NotStarted,
        Mining,
        AwaitingCashOut, // score handle publicly decryptable
        CashedOut
    }

    struct Miner {
        State state;
        uint64 startedAt;
        uint64 lastClaimAt;
        uint64 finalScore; // plain, only after proof-verified finalize
        euint64 balance; // ACL: player + this contract
        euint64 hashpower; // ACL: player + this contract
        euint8 vein; // ACL: this contract ONLY (secret even from player)
        euint64 score; // cash-out handle; publicly decryptable in AwaitingCashOut
    }

    uint64 public constant START_COINS = 200;
    uint64 public constant BASE_HASHPOWER = 10;
    /// @notice Accrual cap per claim (8h) — idle overnight, not forever.
    uint64 public constant MAX_ACCRUAL_SECONDS = 8 hours;

    // Rig catalogue (tier is submitted encrypted; these are public prices).
    //   0 GPU Rig       150 coins   +25 hashpower
    //   1 ASIC Miner    750 coins  +150 hashpower
    //   2 Mining Farm  4000 coins  +900 hashpower
    //   3 Quantum Array 20000 coins +5000 hashpower
    uint8 public constant RIG_TIERS = 4;

    mapping(address => Miner) private _miners;
    uint256 public totalMiners; // plain headcount only; no strategy data

    event MiningStarted(address indexed player);
    /// @notice No amount: the yield stays encrypted.
    event YieldClaimed(address indexed player);
    /// @notice No tier, no success flag: buys are indistinguishable.
    event RigPurchaseAttempted(address indexed player);
    event CashOutRequested(address indexed player, bytes32 scoreHandle);
    event CashOutFinalized(address indexed player, uint64 score);

    error AlreadyMining();
    error NotMining();
    error WrongState();

    /// @notice Start (or restart after cashing out) your sealed mine.
    ///         Rolls a fresh secret vein multiplier, 1x-4x.
    function startMining() external {
        Miner storage m = _miners[msg.sender];
        if (m.state == State.Mining || m.state == State.AwaitingCashOut) revert AlreadyMining();
        if (m.state == State.NotStarted) totalMiners++;

        m.state = State.Mining;
        m.startedAt = uint64(block.timestamp);
        m.lastClaimAt = uint64(block.timestamp);
        m.finalScore = 0;
        m.balance = FHE.asEuint64(START_COINS);
        m.hashpower = FHE.asEuint64(BASE_HASHPOWER);
        // randEuint8(4) is uniform in [0,4); +1 gives a 1x-4x vein.
        m.vein = FHE.add(FHE.randEuint8(4), 1);
        _allowVault(m, msg.sender);
        FHE.allowThis(m.vein); // contract only — player cannot decrypt it
        emit MiningStarted(msg.sender);
    }

    /// @notice Claim accrued yield into the encrypted balance:
    ///         hashpower x capped elapsed seconds x secret vein,
    ///         computed entirely on ciphertext.
    function claimYield() external {
        Miner storage m = _miners[msg.sender];
        if (m.state != State.Mining) revert NotMining();
        _accrue(m, msg.sender);
        emit YieldClaimed(msg.sender);
    }

    /// @notice Buy a rig with an ENCRYPTED tier (0-3). If the encrypted
    ///         balance cannot cover the (homomorphically selected) cost,
    ///         nothing changes — and nothing leaks: the transaction looks
    ///         identical either way. Invalid tiers price themselves out.
    function buyRig(externalEuint8 encryptedTier, bytes calldata inputProof) external {
        Miner storage m = _miners[msg.sender];
        if (m.state != State.Mining) revert NotMining();

        euint8 tier = FHE.fromExternal(encryptedTier, inputProof);
        (euint64 cost, euint64 power) = _rigTerms(tier);

        ebool affordable = FHE.ge(m.balance, cost);
        m.balance = FHE.select(affordable, FHE.sub(m.balance, cost), m.balance);
        m.hashpower = FHE.select(affordable, FHE.add(m.hashpower, power), m.hashpower);
        _allowVault(m, msg.sender);
        emit RigPurchaseAttempted(msg.sender);
    }

    /// @notice Accrue any pending yield, then freeze the balance as the
    ///         score and make ONLY that handle publicly decryptable.
    ///         Decrypt it off-chain (relayer `publicDecrypt`) and call
    ///         `finalizeCashOut` with the cleartext + KMS proof.
    function cashOut() external {
        Miner storage m = _miners[msg.sender];
        if (m.state != State.Mining) revert NotMining();
        _accrue(m, msg.sender);
        m.score = m.balance;
        FHE.allowThis(m.score);
        FHE.makePubliclyDecryptable(m.score);
        m.state = State.AwaitingCashOut;
        emit CashOutRequested(msg.sender, FHE.toBytes32(m.score));
    }

    /// @notice Record the final score. Callable by anyone: the KMS proof,
    ///         not the caller, makes the cleartext trustworthy.
    function finalizeCashOut(address player, bytes calldata abiEncodedClearValues, bytes calldata decryptionProof)
        external
    {
        Miner storage m = _miners[player];
        if (m.state != State.AwaitingCashOut) revert WrongState();

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(m.score);
        // Reverts unless the cleartext is the authentic KMS decryption.
        FHE.checkSignatures(handles, abiEncodedClearValues, decryptionProof);

        m.finalScore = abi.decode(abiEncodedClearValues, (uint64));
        m.state = State.CashedOut;
        emit CashOutFinalized(player, m.finalScore);
    }

    /// @notice Plain state + encrypted handles for frontends. Balance and
    ///         hashpower handles are user-decryptable by `player` only;
    ///         the vein handle is never exposed at all. `scoreHandle` is
    ///         publicly decryptable only in AwaitingCashOut state.
    function getMiner(address player)
        external
        view
        returns (
            State state,
            uint64 startedAt,
            uint64 lastClaimAt,
            uint64 finalScore,
            bytes32 balanceHandle,
            bytes32 hashpowerHandle,
            bytes32 scoreHandle
        )
    {
        Miner storage m = _miners[player];
        return (
            m.state,
            m.startedAt,
            m.lastClaimAt,
            m.finalScore,
            FHE.toBytes32(m.balance),
            FHE.toBytes32(m.hashpower),
            FHE.toBytes32(m.score)
        );
    }

    /// @dev yield = hashpower * min(elapsed, cap) * vein, all encrypted
    ///      except the elapsed-seconds scalar (public timing, no secret).
    function _accrue(Miner storage m, address player) internal {
        uint64 elapsed = uint64(block.timestamp) - m.lastClaimAt;
        if (elapsed > MAX_ACCRUAL_SECONDS) elapsed = MAX_ACCRUAL_SECONDS;
        m.lastClaimAt = uint64(block.timestamp);
        if (elapsed == 0) return;
        euint64 base = FHE.mul(m.hashpower, elapsed);
        euint64 yieldAmount = FHE.mul(base, m.vein);
        m.balance = FHE.add(m.balance, yieldAmount);
        _allowVault(m, player);
    }

    /// @dev Homomorphic price/power lookup for an encrypted tier.
    ///      Unknown tiers get an unpayable cost and zero power.
    function _rigTerms(euint8 tier) internal returns (euint64 cost, euint64 power) {
        cost = FHE.asEuint64(type(uint64).max);
        power = FHE.asEuint64(0);
        cost = FHE.select(FHE.eq(tier, 0), FHE.asEuint64(150), cost);
        power = FHE.select(FHE.eq(tier, 0), FHE.asEuint64(25), power);
        cost = FHE.select(FHE.eq(tier, 1), FHE.asEuint64(750), cost);
        power = FHE.select(FHE.eq(tier, 1), FHE.asEuint64(150), power);
        cost = FHE.select(FHE.eq(tier, 2), FHE.asEuint64(4000), cost);
        power = FHE.select(FHE.eq(tier, 2), FHE.asEuint64(900), power);
        cost = FHE.select(FHE.eq(tier, 3), FHE.asEuint64(20000), cost);
        power = FHE.select(FHE.eq(tier, 3), FHE.asEuint64(5000), power);
    }

    function _allowVault(Miner storage m, address player) internal {
        FHE.allowThis(m.balance);
        FHE.allow(m.balance, player);
        FHE.allowThis(m.hashpower);
        FHE.allow(m.hashpower, player);
    }
}
