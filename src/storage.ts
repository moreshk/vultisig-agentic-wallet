import * as fs from 'fs/promises'
import * as path from 'path'

/**
 * File-based storage adapter for Vultisig SDK
 * Replaces browser's IndexedDB with filesystem storage
 */
export class FileStorage {
  private baseDir: string

  constructor(baseDir: string) {
    this.baseDir = baseDir
  }

  private getFilePath(key: string): string {
    // Sanitize key to be filesystem-safe
    const safeKey = key.replace(/[^a-zA-Z0-9-_]/g, '_')
    return path.join(this.baseDir, `${safeKey}.json`)
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const filePath = this.getFilePath(key)
      const content = await fs.readFile(filePath, 'utf-8')
      return JSON.parse(content) as T
    } catch (error: any) {
      if (error.code === 'ENOENT') {
        return null
      }
      throw error
    }
  }

  async set<T>(key: string, value: T): Promise<void> {
    const filePath = this.getFilePath(key)
    
    // Ensure directory exists
    await fs.mkdir(path.dirname(filePath), { recursive: true })
    
    await fs.writeFile(filePath, JSON.stringify(value, null, 2), 'utf-8')
  }

  async remove(key: string): Promise<void> {
    try {
      const filePath = this.getFilePath(key)
      await fs.unlink(filePath)
    } catch (error: any) {
      if (error.code !== 'ENOENT') {
        throw error
      }
    }
  }

  async clear(): Promise<void> {
    try {
      const files = await fs.readdir(this.baseDir)
      await Promise.all(
        files
          .filter(f => f.endsWith('.json'))
          .map(f => fs.unlink(path.join(this.baseDir, f)))
      )
    } catch (error: any) {
      if (error.code !== 'ENOENT') {
        throw error
      }
    }
  }

  async list(): Promise<string[]> {
    try {
      const files = await fs.readdir(this.baseDir)
      return files
        .filter(f => f.endsWith('.json'))
        .map(f => f.replace('.json', ''))
    } catch (error: any) {
      if (error.code === 'ENOENT') {
        return []
      }
      throw error
    }
  }
}
