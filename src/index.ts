/**
 * Vultisig Agentic Wallet
 * 
 * OpenClaw skill for MPC wallet management on Solana.
 * Agent holds one key shard, user holds another on mobile.
 * 2-of-2 threshold - both must sign for any transaction.
 */

export { createVault } from './create-vault.js'
export { 
  initiateTransaction, 
  sendSolWithRetry,
  type TransactionOptions,
  type TransactionResult,
  type TxProgressCallback,
} from './initiate-tx.js'
export { getAddress } from './get-address.js'
export { checkStatus } from './check-status.js'
export { FileStorage } from './storage.js'

// QR Code utilities for easy display
export { 
  generateQRCode,
  generateKeygenQR,
  generateSigningQR,
  cleanupOldQRCodes,
  getAsciiQR,
  type QRCodeResult,
  type QRCodeOptions,
} from './qr-utils.js'

// Error types for better error handling
export {
  BlockhashExpiredError,
  SigningTimeoutError,
  NoVaultError,
  InvalidPasswordError,
  InsufficientBalanceError,
} from './errors.js'

// Webhook utilities for real-time notifications
export {
  notifyWebhook,
  createWebhookNotifier,
  generateTxId,
  type WebhookPayload,
  type WebhookEvent,
  type WebhookOptions,
} from './webhook.js'
