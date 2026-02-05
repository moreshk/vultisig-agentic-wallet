import { Vultisig } from '@vultisig/sdk'
import type { SecureVault } from '@vultisig/sdk'
import { FileStorage } from './storage.js'
import { generateSigningQR, type QRCodeResult } from './qr-utils.js'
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
  status: string
}

/**
 * Progress callback during transaction
 */
export type TxProgressCallback = (status: string) => void

/**
 * Initiate a SOL transaction
 * 
 * @param toAddress - Destination Solana address
 * @param amountSol - Amount in SOL (e.g., 0.5)
 * @param password - Vault encryption password
 * @param onProgress - Callback for status updates
 * @returns QR payload for mobile approval, then tx hash after completion
 */
export async function initiateTransaction(
  toAddress: string,
  amountSol: number,
  password: string,
  onProgress?: TxProgressCallback
): Promise<TransactionResult> {
  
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
      return {
        success: false,
        error: 'No vault found. Create a wallet first.',
        status: 'No vault found',
      }
    }
    
    const vault = secureVaults[0] as SecureVault
    
    // Prepare transaction
    onProgress?.('Preparing transaction...')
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
    
    onProgress?.('Starting signing session...')
    
    // Sign with mobile approval
    const signature = await vault.sign(
      {
        chain: 'Solana',
        transaction: keysignPayload,
        messageHashes,
      },
      {
        onQRCodeReady: async (payload: string) => {
          qrPayload = payload
          
          // Generate QR code with display message
          const qrResult = await generateSigningQR(payload, {
            amount: amountSol.toString(),
            token: 'SOL',
            toAddress,
            fromAddress: senderAddress || undefined,
          })
          qrCodeResult = qrResult
          displayMessage = qrResult.displayMessage
          
          onProgress?.('QR ready - waiting for mobile approval')
        },
        onDeviceJoined: (deviceId: string, totalJoined: number, required: number) => {
          onProgress?.(`Signing: ${totalJoined}/${required} devices`)
        },
      }
    )
    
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
    return {
      success: false,
      qrPayload: qrPayload || undefined,
      qrCode: qrCodeResult || undefined,
      displayMessage: displayMessage || undefined,
      error: error.message,
      status: `Transaction failed: ${error.message}`,
    }
  }
}
