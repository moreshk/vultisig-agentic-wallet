/**
 * Custom error types for better error handling
 */

/**
 * Thrown when Solana blockhash expires before signing completes
 * Blockhashes expire after ~90 seconds
 */
export class BlockhashExpiredError extends Error {
  code = 'BLOCKHASH_EXPIRED'
  
  constructor(message?: string) {
    super(message || 'Blockhash expired - signing took too long. Please try again.')
    this.name = 'BlockhashExpiredError'
  }

  static isBlockhashError(error: any): boolean {
    const msg = error?.message?.toLowerCase() || ''
    return (
      msg.includes('blockhash') ||
      msg.includes('block height exceeded') ||
      msg.includes('transaction has already been processed') ||
      msg.includes('transaction simulation failed')
    )
  }
}

/**
 * Thrown when signing times out waiting for mobile approval
 */
export class SigningTimeoutError extends Error {
  code = 'SIGNING_TIMEOUT'
  timeoutMs: number
  
  constructor(timeoutMs: number) {
    super(`Signing timed out after ${timeoutMs / 1000} seconds. Mobile approval not received.`)
    this.name = 'SigningTimeoutError'
    this.timeoutMs = timeoutMs
  }
}

/**
 * Thrown when no vault is found
 */
export class NoVaultError extends Error {
  code = 'NO_VAULT'
  
  constructor() {
    super('No vault found. Create a wallet first.')
    this.name = 'NoVaultError'
  }
}

/**
 * Thrown when vault password is incorrect
 */
export class InvalidPasswordError extends Error {
  code = 'INVALID_PASSWORD'
  
  constructor() {
    super('Invalid vault password.')
    this.name = 'InvalidPasswordError'
  }
}

/**
 * Thrown when insufficient balance for transaction
 */
export class InsufficientBalanceError extends Error {
  code = 'INSUFFICIENT_BALANCE'
  required: bigint
  available: bigint
  
  constructor(required: bigint, available: bigint) {
    super(`Insufficient balance. Required: ${required}, Available: ${available}`)
    this.name = 'InsufficientBalanceError'
    this.required = required
    this.available = available
  }
}
