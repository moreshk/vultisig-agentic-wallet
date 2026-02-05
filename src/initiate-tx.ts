import { Vultisig } from '@vultisig/sdk'
import type { SecureVault } from '@vultisig/sdk'
import { FileStorage } from './storage.js'
import { generateSigningQR, type QRCodeResult } from './qr-utils.js'
import { BlockhashExpiredError, SigningTimeoutError, NoVaultError } from './errors.js'
import * as path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const VAULT_DATA_DIR = path.join(__dirname, '..', 'vault-data')

/**
 * Result of transaction initiation
 */
export interface TransactionResult {
  success: boolean
  qrPayload?: string        // QR payload for user to approve on mobile
  qrCode?: QRCodeResult     // Generated QR code in multiple formats
  displayMessage?: string   // Ready-to-display message with QR and tx details
  txHash?: string           // Transaction hash after broadcast
  error?: string
  errorCode?: string        // Machine-readable error code
  status: string
  /** Number of retry attempts made */
  attempts?: number
}

/**
 * Progress callback during transaction
 */
export type TxProgressCallback = (status: string) => void

/**
 * Options for transaction with retry support
 */
export interface TransactionOptions {
  /** Maximum retry attempts on blockhash expiration (default: 2) */
  maxRetries?: number
  
  /** Timeout in ms for mobile signing (default: 120000 = 2 minutes) */
  signingTimeoutMs?: number
  
  /** Callback when blockhash expires and retry starts */
  onRetry?: (attempt: number, reason: string) => void
  
  /** Callback for progress updates */
  onProgress?: TxProgressCallback

  /** Called when signing is complete and about to broadcast */
  onSigningComplete?: () => void | Promise<void>
  
  /** Called when each device joins during signing */
  onDeviceJoined?: (deviceId: string, totalJoined: number, required: number) => void | Promise<void>
}

/**
 * Initiate a SOL transaction with automatic retry on blockhash expiration
 * 
 * @param toAddress - Destination Solana address
 * @param amountSol - Amount in SOL (e.g., 0.5)
 * @param password - Vault encryption password
 * @param options - Transaction options including retry settings
 * @returns QR payload for mobile approval, then tx hash after completion
 */
export async function initiateTransaction(
  toAddress: string,
  amountSol: number,
  password: string,
  options: TransactionOptions = {}
): Promise<TransactionResult> {
  const {
    maxRetries = 2,
    signingTimeoutMs = 120000, // 2 minutes default
    onRetry,
    onProgress,
  } = options

  let attempts = 0
  let lastError: any = null

  while (attempts <= maxRetries) {
    attempts++
    
    if (attempts > 1) {
      onRetry?.(attempts, 'Blockhash expired, retrying with fresh transaction...')
      onProgress?.(`Retry attempt ${attempts}/${maxRetries + 1}...`)
    }

    const result = await executeTransaction(
      toAddress,
      amountSol,
      password,
      options
    )

    // Success - return result
    if (result.success) {
      return { ...result, attempts }
    }

    // Check if it's a blockhash error that we can retry
    if (result.errorCode === 'BLOCKHASH_EXPIRED' && attempts <= maxRetries) {
      lastError = result.error
      onProgress?.('Blockhash expired. Preparing fresh transaction...')
      continue
    }

    // Non-retryable error or out of retries
    return { ...result, attempts }
  }

  // Should not reach here, but just in case
  return {
    success: false,
    error: lastError || 'Max retries exceeded',
    errorCode: 'MAX_RETRIES_EXCEEDED',
    status: 'Transaction failed after multiple attempts',
    attempts,
  }
}

/**
 * Execute a single transaction attempt
 */
async function executeTransaction(
  toAddress: string,
  amountSol: number,
  password: string,
  options: TransactionOptions = {}
): Promise<TransactionResult> {
  const {
    signingTimeoutMs = 120000,
    onProgress,
    onSigningComplete,
    onDeviceJoined: onDeviceJoinedCallback,
  } = options
  const storage = new FileStorage(VAULT_DATA_DIR)
  
  let qrPayload: string | null = null
  let qrCodeResult: QRCodeResult | null = null
  let displayMessage: string | null = null
  let senderAddress: string | null = null
  
  try {
    onProgress?.('Initializing SDK...')
    
    const sdk = new Vultisig({
      storage,
      onPasswordRequired: async () => password,
    })
    
    await sdk.initialize()
    
    // Get existing vault
    onProgress?.('Loading vault...')
    const vaults = await sdk.listVaults()
    const secureVaults = vaults.filter(v => v.type === 'secure')
    
    if (secureVaults.length === 0) {
      // Try to find vault by checking storage directly
      const storedKeys = await storage.list()
      const vaultKeys = storedKeys.filter(k => k.includes('vault'))
      
      if (vaultKeys.length === 0) {
        throw new NoVaultError()
      }
      
      // Try to get vault by ID from first vault key
      onProgress?.('Attempting vault recovery from storage...')
    }
    
    const vault = secureVaults[0] as SecureVault
    
    // Prepare transaction with fresh blockhash
    onProgress?.('Preparing transaction (fetching fresh blockhash)...')
    senderAddress = await vault.address('Solana')
    const amountLamports = BigInt(Math.floor(amountSol * 1e9))
    
    const coin = {
      chain: 'Solana',
      address: senderAddress,
      decimals: 9,
      ticker: 'SOL',
    }
    
    const keysignPayload = await vault.prepareSendTx({
      coin,
      receiver: toAddress,
      amount: amountLamports,
    })
    
    onProgress?.('Extracting message hashes...')
    const messageHashes = await vault.extractMessageHashes(keysignPayload)
    
    // Calculate time remaining for signing
    const signingStartTime = Date.now()
    const blockhashExpiryWarningMs = 60000 // Warn at 60 seconds
    
    onProgress?.('Starting signing session (⚠️ approve within 60 seconds)...')
    
    // Sign with mobile approval and timeout
    const signPromise = vault.sign(
      {
        chain: 'Solana',
        transaction: keysignPayload,
        messageHashes,
      },
      {
        onQRCodeReady: async (payload: string) => {
          qrPayload = payload
          
          // Generate QR code with display message and timing warning
          const qrResult = await generateSigningQR(payload, {
            amount: amountSol.toString(),
            token: 'SOL',
            toAddress,
            fromAddress: senderAddress || undefined,
          })
          qrCodeResult = qrResult
          
          // Add timing warning to display message
          displayMessage = qrResult.displayMessage + `\n\n⏱️ **Please approve within 60 seconds** to avoid blockhash expiration.`
          
          onProgress?.('QR ready - approve on mobile within 60 seconds!')
        },
        onDeviceJoined: async (deviceId: string, totalJoined: number, required: number) => {
          const elapsed = Math.floor((Date.now() - signingStartTime) / 1000)
          const remaining = Math.max(0, 60 - elapsed)
          onProgress?.(`Signing: ${totalJoined}/${required} devices (${remaining}s remaining)`)
          
          // Call the external callback
          await onDeviceJoinedCallback?.(deviceId, totalJoined, required)
          
          // If we hit the required threshold, notify immediately
          if (totalJoined >= required) {
            await onSigningComplete?.()
          }
        },
      }
    )

    // Race between signing and timeout
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => {
        reject(new SigningTimeoutError(signingTimeoutMs))
      }, signingTimeoutMs)
    })

    const signature = await Promise.race([signPromise, timeoutPromise])
    
    // Call signing complete if not already triggered by onDeviceJoined
    await onSigningComplete?.()
    
    onProgress?.('Broadcasting transaction...')
    
    const txHash = await vault.broadcastTx({
      chain: 'Solana',
      keysignPayload,
      signature,
    })
    
    onProgress?.('Transaction sent!')
    
    return {
      success: true,
      qrPayload: qrPayload || undefined,
      qrCode: qrCodeResult || undefined,
      displayMessage: displayMessage || undefined,
      txHash,
      status: `Transaction sent: ${txHash}`,
    }
    
  } catch (error: any) {
    // Classify the error
    let errorCode = 'UNKNOWN_ERROR'
    let errorMessage = error.message
    
    if (BlockhashExpiredError.isBlockhashError(error)) {
      errorCode = 'BLOCKHASH_EXPIRED'
      errorMessage = 'Blockhash expired - signing took too long'
    } else if (error instanceof SigningTimeoutError) {
      errorCode = 'SIGNING_TIMEOUT'
    } else if (error instanceof NoVaultError) {
      errorCode = 'NO_VAULT'
    } else if (error.message?.includes('insufficient')) {
      errorCode = 'INSUFFICIENT_BALANCE'
    }
    
    return {
      success: false,
      qrPayload: qrPayload || undefined,
      qrCode: qrCodeResult || undefined,
      displayMessage: displayMessage || undefined,
      error: errorMessage,
      errorCode,
      status: `Transaction failed: ${errorMessage}`,
    }
  }
}

/**
 * Convenience wrapper for sending SOL with automatic retry
 * 
 * @example
 * const result = await sendSolWithRetry({
 *   toAddress: 'abc123...',
 *   amountSol: 0.5,
 *   password: 'secret',
 *   onProgress: (status) => console.log(status),
 *   onRetry: (attempt) => console.log(`Retry ${attempt}`),
 *   onSigningComplete: async () => console.log('Signed! Broadcasting...'),
 * })
 */
export async function sendSolWithRetry(params: {
  toAddress: string
  amountSol: number
  password: string
  maxRetries?: number
  signingTimeoutMs?: number
  onProgress?: TxProgressCallback
  onRetry?: (attempt: number, reason: string) => void
  onSigningComplete?: () => void | Promise<void>
  onDeviceJoined?: (deviceId: string, totalJoined: number, required: number) => void | Promise<void>
}): Promise<TransactionResult> {
  return initiateTransaction(
    params.toAddress,
    params.amountSol,
    params.password,
    {
      maxRetries: params.maxRetries,
      signingTimeoutMs: params.signingTimeoutMs,
      onProgress: params.onProgress,
      onRetry: params.onRetry,
      onSigningComplete: params.onSigningComplete,
      onDeviceJoined: params.onDeviceJoined,
    }
  )
}
