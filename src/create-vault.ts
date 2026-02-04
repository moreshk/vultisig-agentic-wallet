import { Vultisig } from '@vultisig/sdk'
import type { SecureVault, VaultCreationStep } from '@vultisig/sdk'
import { FileStorage } from './storage.js'
import * as path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const VAULT_DATA_DIR = path.join(__dirname, '..', 'vault-data')

/**
 * Result of vault creation initiation
 */
export interface CreateVaultResult {
  success: boolean
  qrPayload?: string        // QR payload for user to scan with mobile
  vaultId?: string
  address?: string          // Solana address (available after mobile joins)
  error?: string
  status: string
}

/**
 * Progress callback during vault creation
 */
export type ProgressCallback = (status: string, devicesJoined?: number, devicesRequired?: number) => void

/**
 * Create a new 2-of-2 secure vault
 * 
 * @param name - Vault name
 * @param password - Encryption password for the vault shard
 * @param onProgress - Callback for status updates
 * @returns QR payload for mobile to scan, plus vault info after completion
 */
export async function createVault(
  name: string,
  password: string,
  onProgress?: ProgressCallback
): Promise<CreateVaultResult> {
  
  const storage = new FileStorage(VAULT_DATA_DIR)
  
  let sdk: Vultisig
  let qrPayload: string | null = null
  
  try {
    onProgress?.('Initializing SDK...')
    
    sdk = new Vultisig({
      storage,
      onPasswordRequired: async () => {
        // Return the password provided at creation time
        return password
      },
    })
    
    await sdk.initialize()
    onProgress?.('SDK initialized')
    
    onProgress?.('Starting vault creation...')
    
    const result = await sdk.createSecureVault({
      name,
      password,
      devices: 2, // 2-of-2 threshold
      
      onProgress: (step: VaultCreationStep) => {
        onProgress?.(step.message)
      },
      
      onQRCodeReady: (payload: string) => {
        qrPayload = payload
        onProgress?.('QR code ready - waiting for mobile to scan')
      },
      
      onDeviceJoined: (deviceId: string, totalJoined: number, required: number) => {
        onProgress?.(`Device joined: ${totalJoined}/${required}`, totalJoined, required)
      },
    })
    
    // Get Solana address
    const solanaAddress = await result.vault.address('Solana')
    
    onProgress?.('Vault created successfully!')
    
    return {
      success: true,
      qrPayload: qrPayload || undefined,
      vaultId: result.vaultId,
      address: solanaAddress,
      status: 'Vault created successfully',
    }
    
  } catch (error: any) {
    return {
      success: false,
      qrPayload: qrPayload || undefined,
      error: error.message,
      status: `Vault creation failed: ${error.message}`,
    }
  }
}
