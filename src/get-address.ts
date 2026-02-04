import { Vultisig } from '@vultisig/sdk'
import type { SecureVault } from '@vultisig/sdk'
import { FileStorage } from './storage.js'
import * as path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const VAULT_DATA_DIR = path.join(__dirname, '..', 'vault-data')

/**
 * Result of get address operation
 */
export interface AddressResult {
  success: boolean
  address?: string
  vaultName?: string
  error?: string
}

/**
 * Get the Solana address for the current vault
 * 
 * @param password - Vault encryption password
 * @returns Solana address
 */
export async function getAddress(password: string): Promise<AddressResult> {
  
  const storage = new FileStorage(VAULT_DATA_DIR)
  
  try {
    const sdk = new Vultisig({
      storage,
      onPasswordRequired: async () => password,
    })
    
    await sdk.initialize()
    
    // Get existing vault
    const vaults = await sdk.listVaults()
    const secureVaults = vaults.filter(v => v.type === 'secure')
    
    if (secureVaults.length === 0) {
      return {
        success: false,
        error: 'No vault found. Create a wallet first.',
      }
    }
    
    const vault = secureVaults[0] as SecureVault
    const solanaAddress = await vault.address('Solana')
    
    return {
      success: true,
      address: solanaAddress,
      vaultName: vault.name,
    }
    
  } catch (error: any) {
    return {
      success: false,
      error: error.message,
    }
  }
}
