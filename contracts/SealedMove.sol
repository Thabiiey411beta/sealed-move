// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint8, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title SealedMove — encrypted rock-paper-scissors duel (best-of-5)
/// @notice Moves are FHE-encrypted end to end. Neither player, nor any
///         observer, can decrypt a move: move handles are only ever
///         `FHE.allowThis`-ed (usable by this contract in later rounds of
///         computation), never `FHE.allow`-ed to a user and never made
///         publicly decryptable. The ONLY value ever made publicly
///         decryptable is the per-round result handle:
///           0 = draw, 1 = player1 wins the round, 2 = player2 wins.
///         Scores are plain state updated in `finalizeRound` only after
///         `FHE.checkSignatures` verifies the KMS decryption proof, so a
///         forged cleartext cannot move the score.
///
///         Moves: 0 = rock, 1 = paper, 2 = scissors. Range is validated
///         inside FHE (a plaintext require is impossible on ciphertext):
///         an out-of-range move (>2) loses the round; if both are invalid
///         the round is a draw. This is computed homomorphically, so an
///         invalid move is not revealed either — only the result is.
///
///         Best-of-5: first to 3 round-wins takes the game. Draws consume
///         a round; after 5 rounds the higher score wins, equal scores
///         are a drawn game (winner == address(0)).
contract SealedMove is ZamaEthereumConfig {
    enum State {
        WaitingForOpponent,
        Active, // accepting moves for `round`
        AwaitingReveal, // both moves in, result handle publicly decryptable
        Finished
    }

    struct Game {
        address player1;
        address player2;
        address winner; // address(0) until finished / drawn game
        uint8 score1;
        uint8 score2;
        uint8 round; // 1-indexed current round
        State state;
        uint64 roundDeadline;
        bool move1In;
        bool move2In;
        euint8 move1;
        euint8 move2;
        euint8 result; // encrypted result of the current round
    }

    uint8 public constant ROCK = 0;
    uint8 public constant PAPER = 1;
    uint8 public constant SCISSORS = 2;
    uint8 public constant WINS_NEEDED = 3;
    uint8 public constant MAX_ROUNDS = 5;
    uint64 public constant ROUND_TIMEOUT = 1 days;

    uint256 public nextGameId;
    mapping(uint256 => Game) private _games;

    event GameCreated(uint256 indexed gameId, address indexed player1);
    event GameJoined(uint256 indexed gameId, address indexed player2);
    event GameCancelled(uint256 indexed gameId);
    event MoveSubmitted(uint256 indexed gameId, uint8 round, address indexed player);
    /// @notice Both moves are in. `resultHandle` is publicly decryptable:
    ///         decrypt it off-chain (relayer SDK `publicDecrypt`) and call
    ///         `finalizeRound` with the cleartext + proof. Anyone may do so.
    event RoundReady(uint256 indexed gameId, uint8 round, bytes32 resultHandle);
    event RoundFinalized(uint256 indexed gameId, uint8 round, uint8 result, uint8 score1, uint8 score2);
    event GameFinished(uint256 indexed gameId, address indexed winner, uint8 score1, uint8 score2);
    event TimeoutClaimed(uint256 indexed gameId, address indexed winner);

    error GameNotFound();
    error WrongState();
    error NotAPlayer();
    error AlreadyMoved();
    error CannotJoinOwnGame();
    error DeadlineNotReached();
    error BadResult();

    function createGame() external returns (uint256 gameId) {
        gameId = nextGameId++;
        Game storage g = _games[gameId];
        g.player1 = msg.sender;
        g.round = 1;
        g.state = State.WaitingForOpponent;
        emit GameCreated(gameId, msg.sender);
    }

    function joinGame(uint256 gameId) external {
        Game storage g = _game(gameId);
        if (g.state != State.WaitingForOpponent) revert WrongState();
        if (msg.sender == g.player1) revert CannotJoinOwnGame();
        g.player2 = msg.sender;
        g.state = State.Active;
        g.roundDeadline = uint64(block.timestamp) + ROUND_TIMEOUT;
        emit GameJoined(gameId, msg.sender);
    }

    /// @notice Creator can cancel while waiting for an opponent.
    function cancelGame(uint256 gameId) external {
        Game storage g = _game(gameId);
        if (g.state != State.WaitingForOpponent) revert WrongState();
        if (msg.sender != g.player1) revert NotAPlayer();
        g.state = State.Finished;
        emit GameCancelled(gameId);
        emit GameFinished(gameId, address(0), 0, 0);
    }

    /// @notice Submit this round's encrypted move.
    /// @param encryptedMove externalEuint8 handle from the relayer SDK
    ///        (`createEncryptedInput(contract, player).add8(move).encrypt()`)
    /// @param inputProof the matching input proof from the same call.
    function submitMove(uint256 gameId, externalEuint8 encryptedMove, bytes calldata inputProof) external {
        Game storage g = _game(gameId);
        if (g.state != State.Active) revert WrongState();
        bool isP1 = msg.sender == g.player1;
        if (!isP1 && msg.sender != g.player2) revert NotAPlayer();
        if (isP1 && g.move1In) revert AlreadyMoved();
        if (!isP1 && g.move2In) revert AlreadyMoved();

        euint8 move = FHE.fromExternal(encryptedMove, inputProof);
        // Contract-only ACL: usable by this contract in the winner
        // computation, decryptable by NOBODY (no FHE.allow to any user,
        // never makePubliclyDecryptable).
        FHE.allowThis(move);

        if (isP1) {
            g.move1 = move;
            g.move1In = true;
        } else {
            g.move2 = move;
            g.move2In = true;
        }
        emit MoveSubmitted(gameId, g.round, msg.sender);

        if (g.move1In && g.move2In) {
            g.result = _computeResult(g.move1, g.move2);
            FHE.allowThis(g.result);
            // The single public reveal in the whole game: the result.
            FHE.makePubliclyDecryptable(g.result);
            g.state = State.AwaitingReveal;
            emit RoundReady(gameId, g.round, FHE.toBytes32(g.result));
        }
    }

    /// @notice Finalize the current round with the KMS decryption proof.
    /// @param abiEncodedClearValues `abi.encode(uint8 result)` as returned
    ///        by the relayer SDK's `publicDecrypt` (`abiEncodedClearValues`).
    /// @param decryptionProof `decryptionProof` from the same call.
    ///         Callable by anyone (self-relaying): the proof, not the
    ///         caller, is what makes the cleartext trustworthy.
    function finalizeRound(uint256 gameId, bytes calldata abiEncodedClearValues, bytes calldata decryptionProof)
        external
    {
        Game storage g = _game(gameId);
        if (g.state != State.AwaitingReveal) revert WrongState();

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(g.result);
        // Reverts unless the cleartext is the authentic KMS decryption.
        FHE.checkSignatures(handles, abiEncodedClearValues, decryptionProof);

        uint8 result = abi.decode(abiEncodedClearValues, (uint8));
        if (result > 2) revert BadResult();
        if (result == 1) g.score1++;
        else if (result == 2) g.score2++;
        emit RoundFinalized(gameId, g.round, result, g.score1, g.score2);

        bool decided = g.score1 >= WINS_NEEDED || g.score2 >= WINS_NEEDED || g.round >= MAX_ROUNDS;
        if (decided) {
            g.state = State.Finished;
            g.winner = g.score1 > g.score2 ? g.player1 : (g.score2 > g.score1 ? g.player2 : address(0));
            emit GameFinished(gameId, g.winner, g.score1, g.score2);
        } else {
            g.round++;
            g.move1In = false;
            g.move2In = false;
            g.state = State.Active;
            g.roundDeadline = uint64(block.timestamp) + ROUND_TIMEOUT;
        }
    }

    /// @notice If the round deadline passes with only one move in, the
    ///         player who moved wins the game by forfeit. If neither
    ///         moved, the game ends drawn. Callable by anyone.
    /// @dev No timeout in AwaitingReveal: anyone can finalize that round
    ///      via public decryption, so it can never be stalled.
    function claimTimeout(uint256 gameId) external {
        Game storage g = _game(gameId);
        if (g.state != State.Active) revert WrongState();
        if (block.timestamp <= g.roundDeadline) revert DeadlineNotReached();
        g.state = State.Finished;
        g.winner = g.move1In && !g.move2In ? g.player1 : (g.move2In && !g.move1In ? g.player2 : address(0));
        emit TimeoutClaimed(gameId, g.winner);
        emit GameFinished(gameId, g.winner, g.score1, g.score2);
    }

    /// @notice Plain (non-encrypted) game state for frontends. The last
    ///         return value is the bytes32 handle of the encrypted round
    ///         result; only meaningful / publicly decryptable in
    ///         AwaitingReveal state.
    function getGame(uint256 gameId)
        external
        view
        returns (
            address player1,
            address player2,
            address winner,
            uint8 score1,
            uint8 score2,
            uint8 round,
            State state,
            uint64 roundDeadline,
            bool move1In,
            bool move2In,
            bytes32 resultHandle
        )
    {
        Game storage g = _game(gameId);
        return (
            g.player1,
            g.player2,
            g.winner,
            g.score1,
            g.score2,
            g.round,
            g.state,
            g.roundDeadline,
            g.move1In,
            g.move2In,
            FHE.toBytes32(g.result)
        );
    }

    function _game(uint256 gameId) internal view returns (Game storage g) {
        g = _games[gameId];
        if (g.player1 == address(0)) revert GameNotFound();
    }

    /// @dev Homomorphic winner computation. No branch ever depends on a
    ///      plaintext move; invalid (>2) moves lose, both invalid draws.
    function _computeResult(euint8 a, euint8 b) internal returns (euint8) {
        ebool aValid = FHE.lt(a, 3);
        ebool bValid = FHE.lt(b, 3);

        ebool aBeatsB = FHE.or(
            FHE.or(
                FHE.and(FHE.eq(a, ROCK), FHE.eq(b, SCISSORS)),
                FHE.and(FHE.eq(a, PAPER), FHE.eq(b, ROCK))
            ),
            FHE.and(FHE.eq(a, SCISSORS), FHE.eq(b, PAPER))
        );
        ebool bBeatsA = FHE.or(
            FHE.or(
                FHE.and(FHE.eq(b, ROCK), FHE.eq(a, SCISSORS)),
                FHE.and(FHE.eq(b, PAPER), FHE.eq(a, ROCK))
            ),
            FHE.and(FHE.eq(b, SCISSORS), FHE.eq(a, PAPER))
        );

        ebool p1Wins = FHE.or(
            FHE.and(aValid, FHE.not(bValid)),
            FHE.and(FHE.and(aValid, bValid), aBeatsB)
        );
        ebool p2Wins = FHE.or(
            FHE.and(bValid, FHE.not(aValid)),
            FHE.and(FHE.and(aValid, bValid), bBeatsA)
        );

        return FHE.select(p1Wins, FHE.asEuint8(1), FHE.select(p2Wins, FHE.asEuint8(2), FHE.asEuint8(0)));
    }
}
