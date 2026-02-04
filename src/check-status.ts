import { Vultisig } from '@vultisig/sdk'
import { FileStorage } from './storage.js'
import * as path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const VAULT_DATA_DIR = path.join(__dirname, '..', 'vault-data')

/**
 * Vault status information
 */
export interface VaultStatus {
  exists: boolean
  vaultId?: string
  vaultName?: string
  vaultType?: string
  createdAt?: number
  error?: string
}

/**
 * Check if a vault exists and get basic info
 * Does not require password (just checks existence)
 */
export async function checkStatus(): Promise<VaultStatus> {
  
  const storage = new FileStorage(VAULT_DATA_DIR)
  
  try {
    const sdk = new Vultisig({
      storage,
      // No password callback needed for just listing
      onPasswordRequired: async () => {
        throw new Error('Password not available for status check')
      },
    })
    
    await sdk.initialize()
    
    // List vaults (doesn't require unlocking)
    const vaults = await sdk.listVaults()
    const secureVaults = vaults.filter(v => v.type === 'secure')
    
    if (secureVaults.length === 0) {
      return {
        exists: false,
      }
    }
    
    const vault = secureVaults[0]
    
    return {
      exists: true,
      vaultId: vault.id,
      vaultName: vault.name,
      vaultType: vault.type,
      createdAt: vault.createdAt,
    }
    
  } catch (error: any) {
    return {
      exists: false,
      error: error.message,
    }
  }
}
