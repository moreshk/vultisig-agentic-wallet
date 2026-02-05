import QRCode from 'qrcode'
import * as fs from 'fs/promises'
import * as path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const QR_OUTPUT_DIR = path.join(__dirname, '..', 'qr-output')

/**
 * QR Code generation result with multiple format options
 */
export interface QRCodeResult {
  /** Base64 data URL - can be embedded directly in HTML/Markdown */
  dataUrl: string
  
  /** ASCII art representation - for terminal display */
  ascii: string
  
  /** Path to saved PNG file (if saved) */
  filePath?: string
  
  /** Raw payload that was encoded */
  payload: string
  
  /** Markdown-ready image tag */
  markdown: string
}

/**
 * Options for QR code generation
 */
export interface QRCodeOptions {
  /** Width in pixels (default: 400) */
  width?: number
  
  /** Save to file (default: true) */
  saveToFile?: boolean
  
  /** Custom filename (default: auto-generated) */
  filename?: string
  
  /** QR code type label for filename */
  type?: 'keygen' | 'signing' | 'generic'
}

/**
 * Generate a QR code from a payload string
 * Returns multiple formats for flexible display in OpenClaw
 * 
 * @param payload - The string to encode in the QR code
 * @param options - Generation options
 * @returns QR code in multiple formats
 */
export async function generateQRCode(
  payload: string,
  options: QRCodeOptions = {}
): Promise<QRCodeResult> {
  const {
    width = 400,
    saveToFile = true,
    filename,
    type = 'generic'
  } = options

  // Generate base64 data URL
  const dataUrl = await QRCode.toDataURL(payload, {
    width,
    margin: 2,
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
  })

  // Generate ASCII art for terminal display
  const ascii = await QRCode.toString(payload, {
    type: 'terminal',
    small: true,
  })

  let filePath: string | undefined

  // Save to file if requested
  if (saveToFile) {
    await fs.mkdir(QR_OUTPUT_DIR, { recursive: true })
    
    const timestamp = Date.now()
    const finalFilename = filename || `qr-${type}-${timestamp}.png`
    filePath = path.join(QR_OUTPUT_DIR, finalFilename)
    
    await QRCode.toFile(filePath, payload, {
      width,
      margin: 2,
    })
  }

  // Create markdown-ready image
  const markdown = filePath 
    ? `![QR Code](${filePath})`
    : `![QR Code](${dataUrl})`

  return {
    dataUrl,
    ascii,
    filePath,
    payload,
    markdown,
  }
}

/**
 * Generate a QR code for vault creation (keygen)
 * Includes helpful context for the agent to display
 */
export async function generateKeygenQR(
  payload: string,
  vaultName: string
): Promise<QRCodeResult & { displayMessage: string }> {
  const qr = await generateQRCode(payload, { type: 'keygen' })
  
  const displayMessage = `
## 🔐 Scan to Create Vault: "${vaultName}"

Scan this QR code with your **Vultisig mobile app** to join the vault creation:

${qr.markdown}

**Instructions:**
1. Open Vultisig app on your phone
2. Tap "Join Vault" or scan QR
3. Wait for the MPC keygen to complete

*Both devices must stay connected during vault creation.*
`.trim()

  return {
    ...qr,
    displayMessage,
  }
}

/**
 * Generate a QR code for transaction signing
 * Includes transaction details for the agent to display
 */
export async function generateSigningQR(
  payload: string,
  txDetails: {
    amount: string
    token: string
    toAddress: string
    fromAddress?: string
  }
): Promise<QRCodeResult & { displayMessage: string }> {
  const qr = await generateQRCode(payload, { type: 'signing' })
  
  const displayMessage = `
## ✍️ Approve Transaction

Scan this QR code with your **Vultisig mobile app** to review and approve:

${qr.markdown}

**Transaction Details:**
| Field | Value |
|-------|-------|
| Amount | ${txDetails.amount} ${txDetails.token} |
| To | \`${txDetails.toAddress}\` |
${txDetails.fromAddress ? `| From | \`${txDetails.fromAddress}\` |` : ''}

**Instructions:**
1. Open Vultisig app on your phone
2. Scan the QR code
3. Review the transaction details carefully
4. Tap "Approve" to sign

⚠️ *Only approve if the details are correct!*
`.trim()

  return {
    ...qr,
    displayMessage,
  }
}

/**
 * Clean up old QR code files
 * Call periodically to prevent accumulation
 */
export async function cleanupOldQRCodes(maxAgeMs: number = 3600000): Promise<number> {
  try {
    const files = await fs.readdir(QR_OUTPUT_DIR)
    const now = Date.now()
    let deleted = 0

    for (const file of files) {
      if (!file.endsWith('.png')) continue
      
      const filePath = path.join(QR_OUTPUT_DIR, file)
      const stats = await fs.stat(filePath)
      
      if (now - stats.mtimeMs > maxAgeMs) {
        await fs.unlink(filePath)
        deleted++
      }
    }

    return deleted
  } catch (error: any) {
    if (error.code === 'ENOENT') return 0
    throw error
  }
}

/**
 * Get the display-ready ASCII QR for terminal/text output
 * Useful when image display isn't available
 */
export async function getAsciiQR(payload: string): Promise<string> {
  return QRCode.toString(payload, {
    type: 'terminal',
    small: true,
  })
}
