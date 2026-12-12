/**
 * Sealed Move — frontend configuration.
 *
 * CONTRACT_ABI below is the REAL ABI, copied verbatim from
 * `sealed-move/abi/SealedMove.json` (the compiled SealedMove contract).
 * If the contract is recompiled, re-copy that file's contents here.
 *
 * TODO(address): once deployed to Sepolia, set VITE_CONTRACT_ADDRESS in
 * .env.local (see .env.example). The address also lands in
 * `sealed-move/deployments/sepolia.json` after deploy.
 */

export const SEPOLIA_CHAIN_ID = 11155111;
export const SEPOLIA_CHAIN_ID_HEX = "0xaa36a7";
export const SEPOLIA_RPC_URL = "https://ethereum-sepolia-rpc.publicnode.com";
export const SEPOLIA_EXPLORER = "https://sepolia.etherscan.io";

/** Empty string = contract not deployed yet (honest demo state, no fake data). */
export const CONTRACT_ADDRESS: string =
  (import.meta.env.VITE_CONTRACT_ADDRESS as string | undefined)?.trim() ?? "";

export const isContractConfigured = /^0x[0-9a-fA-F]{40}$/.test(CONTRACT_ADDRESS);

export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

/**
 * Real SealedMove interface (see hidden_files/contract-interface.md):
 *
 *  createGame() returns (uint256 gameId)   // ids sequential from 0
 *  joinGame(uint256 gameId)
 *  cancelGame(uint256 gameId)              // creator only, while waiting
 *  submitMove(uint256 gameId, bytes32 encryptedMove, bytes inputProof)
 *  finalizeRound(uint256 gameId, bytes abiEncodedClearValues,
 *      bytes decryptionProof)              // anyone, after publicDecrypt
 *  claimTimeout(uint256 gameId)            // anyone, after round deadline
 *  getGame(uint256 gameId) view returns (address player1, address player2,
 *      address winner, uint8 score1, uint8 score2, uint8 round,
 *      uint8 state, uint64 roundDeadline, bool move1In, bool move2In,
 *      bytes32 resultHandle)  // resultHandle decryptable only in state 2
 *  nextGameId() view returns (uint256)
 *
 * State enum: 0 Waiting, 1 Active, 2 AwaitingReveal, 3 Finished.
 * There is NO Cancelled state: cancelGame() moves a waiting game to
 * Finished with winner = address(0) and player2 still address(0).
 * A finished game with winner = address(0) and a real player2 is a draw
 * (draws consume a round; first to 3, 5-round cap, equal scores = draw).
 * Round-result clear value: 0 draw, 1 player1, 2 player2.
 * Round timeout: 1 day (ROUND_TIMEOUT); claimTimeout in Active state
 * after the deadline awards the game to the only player who moved,
 * or draws it if neither did. No timeout while AwaitingReveal.
 */
export const CONTRACT_ABI = [
  {
    "inputs": [],
    "name": "AlreadyMoved",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "BadResult",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "CannotJoinOwnGame",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "DeadlineNotReached",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "GameNotFound",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "InvalidKMSSignatures",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "NotAPlayer",
    "type": "error"
  },
  {
    "inputs": [
      {
        "internalType": "bytes32",
        "name": "handle",
        "type": "bytes32"
      },
      {
        "internalType": "address",
        "name": "sender",
        "type": "address"
      }
    ],
    "name": "SenderNotAllowedToUseHandle",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "WrongState",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "ZamaProtocolUnsupported",
    "type": "error"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "gameId",
        "type": "uint256"
      }
    ],
    "name": "GameCancelled",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "gameId",
        "type": "uint256"
      },
      {
        "indexed": true,
        "internalType": "address",
        "name": "player1",
        "type": "address"
      }
    ],
    "name": "GameCreated",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "gameId",
        "type": "uint256"
      },
      {
        "indexed": true,
        "internalType": "address",
        "name": "winner",
        "type": "address"
      },
      {
        "indexed": false,
        "internalType": "uint8",
        "name": "score1",
        "type": "uint8"
      },
      {
        "indexed": false,
        "internalType": "uint8",
        "name": "score2",
        "type": "uint8"
      }
    ],
    "name": "GameFinished",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "gameId",
        "type": "uint256"
      },
      {
        "indexed": true,
        "internalType": "address",
        "name": "player2",
        "type": "address"
      }
    ],
    "name": "GameJoined",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "gameId",
        "type": "uint256"
      },
      {
        "indexed": false,
        "internalType": "uint8",
        "name": "round",
        "type": "uint8"
      },
      {
        "indexed": true,
        "internalType": "address",
        "name": "player",
        "type": "address"
      }
    ],
    "name": "MoveSubmitted",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": false,
        "internalType": "bytes32[]",
        "name": "handlesList",
        "type": "bytes32[]"
      },
      {
        "indexed": false,
        "internalType": "bytes",
        "name": "abiEncodedCleartexts",
        "type": "bytes"
      }
    ],
    "name": "PublicDecryptionVerified",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "gameId",
        "type": "uint256"
      },
      {
        "indexed": false,
        "internalType": "uint8",
        "name": "round",
        "type": "uint8"
      },
      {
        "indexed": false,
        "internalType": "uint8",
        "name": "result",
        "type": "uint8"
      },
      {
        "indexed": false,
        "internalType": "uint8",
        "name": "score1",
        "type": "uint8"
      },
      {
        "indexed": false,
        "internalType": "uint8",
        "name": "score2",
        "type": "uint8"
      }
    ],
    "name": "RoundFinalized",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "gameId",
        "type": "uint256"
      },
      {
        "indexed": false,
        "internalType": "uint8",
        "name": "round",
        "type": "uint8"
      },
      {
        "indexed": false,
        "internalType": "bytes32",
        "name": "resultHandle",
        "type": "bytes32"
      }
    ],
    "name": "RoundReady",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "gameId",
        "type": "uint256"
      },
      {
        "indexed": true,
        "internalType": "address",
        "name": "winner",
        "type": "address"
      }
    ],
    "name": "TimeoutClaimed",
    "type": "event"
  },
  {
    "inputs": [],
    "name": "MAX_ROUNDS",
    "outputs": [
      {
        "internalType": "uint8",
        "name": "",
        "type": "uint8"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "PAPER",
    "outputs": [
      {
        "internalType": "uint8",
        "name": "",
        "type": "uint8"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "ROCK",
    "outputs": [
      {
        "internalType": "uint8",
        "name": "",
        "type": "uint8"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "ROUND_TIMEOUT",
    "outputs": [
      {
        "internalType": "uint64",
        "name": "",
        "type": "uint64"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "SCISSORS",
    "outputs": [
      {
        "internalType": "uint8",
        "name": "",
        "type": "uint8"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "WINS_NEEDED",
    "outputs": [
      {
        "internalType": "uint8",
        "name": "",
        "type": "uint8"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "gameId",
        "type": "uint256"
      }
    ],
    "name": "cancelGame",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "gameId",
        "type": "uint256"
      }
    ],
    "name": "claimTimeout",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "confidentialProtocolId",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "",
        "type": "uint256"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "createGame",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "gameId",
        "type": "uint256"
      }
    ],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "gameId",
        "type": "uint256"
      },
      {
        "internalType": "bytes",
        "name": "abiEncodedClearValues",
        "type": "bytes"
      },
      {
        "internalType": "bytes",
        "name": "decryptionProof",
        "type": "bytes"
      }
    ],
    "name": "finalizeRound",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "gameId",
        "type": "uint256"
      }
    ],
    "name": "getGame",
    "outputs": [
      {
        "internalType": "address",
        "name": "player1",
        "type": "address"
      },
      {
        "internalType": "address",
        "name": "player2",
        "type": "address"
      },
      {
        "internalType": "address",
        "name": "winner",
        "type": "address"
      },
      {
        "internalType": "uint8",
        "name": "score1",
        "type": "uint8"
      },
      {
        "internalType": "uint8",
        "name": "score2",
        "type": "uint8"
      },
      {
        "internalType": "uint8",
        "name": "round",
        "type": "uint8"
      },
      {
        "internalType": "enum SealedMove.State",
        "name": "state",
        "type": "uint8"
      },
      {
        "internalType": "uint64",
        "name": "roundDeadline",
        "type": "uint64"
      },
      {
        "internalType": "bool",
        "name": "move1In",
        "type": "bool"
      },
      {
        "internalType": "bool",
        "name": "move2In",
        "type": "bool"
      },
      {
        "internalType": "bytes32",
        "name": "resultHandle",
        "type": "bytes32"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "gameId",
        "type": "uint256"
      }
    ],
    "name": "joinGame",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "nextGameId",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "",
        "type": "uint256"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "gameId",
        "type": "uint256"
      },
      {
        "internalType": "externalEuint8",
        "name": "encryptedMove",
        "type": "bytes32"
      },
      {
        "internalType": "bytes",
        "name": "inputProof",
        "type": "bytes"
      }
    ],
    "name": "submitMove",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  }
] as const;

/** Indexed by the on-chain state enum (0..3). */
export const GAME_STATES = [
  "Waiting for opponent",
  "Collecting sealed moves",
  "Awaiting reveal",
  "Finished",
] as const;

export const MOVES = [
  { value: 0, name: "Rock", glyph: "✊", beats: "Scissors" },
  { value: 1, name: "Paper", glyph: "✋", beats: "Rock" },
  { value: 2, name: "Scissors", glyph: "✌", beats: "Paper" },
] as const;

export type MoveValue = (typeof MOVES)[number]["value"];
