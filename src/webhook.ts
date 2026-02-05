/**
 * Webhook notification system for real-time transaction updates
 * Allows OpenClaw agents to receive instant notifications
 */

/**
 * Event types that can be sent via webhook
 */
export type WebhookEvent = 
  | 'qr-ready'          // QR code generated, waiting for scan
  | 'device-joined'     // A device joined the signing session
  | 'signing-complete'  // All devices signed, about to broadcast
  | 'broadcast'         // Transaction broadcast initiated
  | 'success'           // Transaction confirmed
  | 'error'             // An error occurred
  | 'retry'             // Retrying due to blockhash expiration
  | 'vault-created'     // Vault creation completed

/**
 * Webhook payload sent to the configured URL
 */
export interface WebhookPayload {
  /** Event type */
  event: WebhookEvent
  
  /** Unique transaction/operation ID */
  txId: string
  
  /** Unix timestamp in milliseconds */
  timestamp: number
  
  /** Event-specific data */
  data: Record<string, any>
}

/**
 * Webhook configuration options
 */
export interface WebhookOptions {
  /** Webhook URL to POST notifications to */
  webhookUrl?: string
  
  /** Unique transaction ID (auto-generated if not provided) */
  txId?: string
  
  /** Which events to send (default: all) */
  webhookEvents?: WebhookEvent[]
}

/**
 * Generate a simple unique ID
 */
export function generateTxId(): string {
  return `tx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

/**
 * Send a webhook notification
 * Non-blocking and non-fatal - failures are logged but don't stop the transaction
 * 
 * @param url - Webhook URL
 * @param payload - Payload to send
 * @param allowedEvents - Optional filter for which events to send
 */
export async function notifyWebhook(
  url: string | undefined,
  payload: WebhookPayload,
  allowedEvents?: WebhookEvent[]
): Promise<void> {
  // Skip if no URL configured
  if (!url) return
  
  // Skip if event not in allowed list
  if (allowedEvents && !allowedEvents.includes(payload.event)) return
  
  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 5000)
    
    await fetch(url, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'X-Vultisig-Event': payload.event,
        'X-Vultisig-TxId': payload.txId,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
    
    clearTimeout(timeoutId)
  } catch (error: any) {
    // Non-fatal: log but don't fail the transaction
    console.warn(`Webhook notification failed for ${payload.event}:`, error.message)
  }
}

/**
 * Helper to create a webhook notifier function with preset config
 */
export function createWebhookNotifier(options: WebhookOptions) {
  const txId = options.txId || generateTxId()
  
  return async (event: WebhookEvent, data: Record<string, any> = {}) => {
    await notifyWebhook(
      options.webhookUrl,
      {
        event,
        txId,
        timestamp: Date.now(),
        data,
      },
      options.webhookEvents
    )
  }
}
