# Vultisig Agentic Wallet

An OpenClaw skill that enables AI agents to manage MPC wallets on Solana with human-in-the-loop approval.

## Architecture

```
┌─────────────────────┐         ┌─────────────────────┐
│    OpenClaw Agent   │         │   User's Mobile     │
│                     │         │   (Vultisig App)    │
│  ┌───────────────┐  │         │                     │
│  │ Key Shard     │  │         │  ┌───────────────┐  │
│  │ (encrypted)   │  │◄───────►│  │ Key Shard     │  │
│  └───────────────┘  │  Relay  │  └───────────────┘  │
│                     │         │                     │
│  Can: PROPOSE       │         │  Can: APPROVE       │
│  Cannot: EXECUTE    │         │  Reviews every tx   │
└─────────────────────┘         └─────────────────────┘
                │
                ▼
        ┌───────────────┐
        │    Solana     │
        │  Blockchain   │
        └───────────────┘
```

## Security Model

- **2-of-2 Threshold**: Both agent and user must sign
- **Agent proposes, human approves**: Every transaction requires mobile confirmation
- **Encrypted storage**: Vault shard encrypted with user's password
- **No key reconstruction**: MPC signing keeps shards separate

## Installation

### For Development

```bash
cd vultisig-agentic-wallet
npm install
npm run build
```

### For OpenClaw

Copy or symlink to OpenClaw's skills directory:

```bash
# Option 1: Symlink (recommended for development)
ln -s /path/to/vultisig-agentic-wallet ~/.config/opencode/skills/vultisig-wallet

# Option 2: Copy
cp -r /path/to/vultisig-agentic-wallet ~/.config/opencode/skills/vultisig-wallet
```

## Usage

Once installed, the agent can:

1. **Create wallet**: `"Set up a wallet for me"`
2. **Get address**: `"What's my wallet address?"`
3. **Send SOL**: `"Send 0.5 SOL to alice.sol"`

All transactions require approval on the Vultisig mobile app.

## File Structure

```
vultisig-agentic-wallet/
├── SKILL.md              # OpenClaw skill definition
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts          # Main exports
│   ├── storage.ts        # File-based storage adapter
│   ├── create-vault.ts   # Vault creation
│   ├── initiate-tx.ts    # Transaction preparation & signing
│   ├── get-address.ts    # Address retrieval
│   └── check-status.ts   # Vault status check
└── vault-data/           # Encrypted vault storage (gitignored)
```

## Prerequisites

- Node.js 20+
- User must have Vultisig mobile app installed
- Solana mainnet access (for transactions)

## How It Works

### Vault Creation

1. User asks agent to create wallet
2. Agent calls `createVault()` with name and password
3. SDK generates keygen session, returns QR payload
4. Agent displays QR to user
5. User scans with Vultisig mobile app
6. MPC keygen runs between agent and mobile
7. Both parties store their encrypted key shard

### Transaction Signing

1. User asks agent to send SOL
2. Agent calls `initiateTransaction()` with destination and amount
3. SDK prepares transaction, starts signing session
4. Agent displays signing QR to user
5. User reviews transaction details on mobile
6. User approves (or rejects) on mobile
7. MPC signing completes
8. Transaction is broadcast to Solana

## License

MIT
