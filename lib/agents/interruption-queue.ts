import { AgentThought } from './investor-agent'

export interface QueuedInterruption extends AgentThought {
  queuedAt: number
  priority: number // Calculated priority (urgency + other factors)
  delivered: boolean
}

export interface QueueConfig {
  maxQueueSize: number // Maximum pending interruptions
  minDeliveryGap: number // Minimum ms between deliveries
  urgencyDecayRate: number // How fast urgency decreases over time
  maxQueueTime: number // Max time an interruption can stay in queue (ms)
}

/**
 * InterruptionQueue - Priority-based queue for managing investor interruptions
 *
 * Features:
 * - Priority scoring based on urgency + timing + context
 * - Automatic decay of old interruptions
 * - Enforces minimum gap between interruptions
 * - Prevents queue overflow
 * - FIFO within same priority level
 */
export class InterruptionQueue {
  private queue: QueuedInterruption[] = []
  private lastDeliveryTime: number = 0
  private config: QueueConfig

  constructor(config: Partial<QueueConfig> = {}) {
    this.config = {
      maxQueueSize: 10,
      minDeliveryGap: 15000, // 15 seconds
      urgencyDecayRate: 0.1, // 10% decay per second
      maxQueueTime: 30000, // 30 seconds
      ...config
    }
  }

  /**
   * Add interruption(s) to the queue
   */
  add(interruptions: AgentThought | AgentThought[]): void {
    const items = Array.isArray(interruptions) ? interruptions : [interruptions]

    const timestamp = Date.now()

    for (const interruption of items) {
      // Only queue if should interrupt and has message
      if (!interruption.shouldInterrupt || !interruption.message) {
        continue
      }

      // Calculate priority
      const priority = this.calculatePriority(interruption, timestamp)

      const queued: QueuedInterruption = {
        ...interruption,
        queuedAt: timestamp,
        priority,
        delivered: false
      }

      this.queue.push(queued)
      console.log(`[InterruptionQueue] Queued interruption from ${interruption.investorName} (priority: ${priority.toFixed(2)})`)
    }

    // Enforce max queue size
    if (this.queue.length > this.config.maxQueueSize) {
      console.warn(`[InterruptionQueue] Queue overflow, dropping lowest priority items`)
      this.queue.sort((a, b) => b.priority - a.priority)
      this.queue = this.queue.slice(0, this.config.maxQueueSize)
    }
  }

  /**
   * Get next interruption to deliver
   * Returns null if no interruptions ready or minimum gap not satisfied
   */
  next(): QueuedInterruption | null {
    const now = Date.now()

    // Check if minimum gap satisfied
    const timeSinceLastDelivery = now - this.lastDeliveryTime
    if (this.lastDeliveryTime > 0 && timeSinceLastDelivery < this.config.minDeliveryGap) {
      console.log(`[InterruptionQueue] Minimum gap not satisfied (${timeSinceLastDelivery}ms < ${this.config.minDeliveryGap}ms)`)
      return null
    }

    // Apply decay and remove expired items
    this.applyDecay(now)
    this.removeExpired(now)

    if (this.queue.length === 0) {
      return null
    }

    // Sort by priority (descending)
    this.queue.sort((a, b) => b.priority - a.priority)

    // Get highest priority interruption
    const interruption = this.queue[0]

    // Check if priority is high enough to interrupt
    const MIN_PRIORITY_THRESHOLD = 5.0
    if (interruption.priority < MIN_PRIORITY_THRESHOLD) {
      console.log(`[InterruptionQueue] Highest priority (${interruption.priority.toFixed(2)}) below threshold (${MIN_PRIORITY_THRESHOLD})`)
      return null
    }

    // Remove from queue and mark as delivered
    this.queue.shift()
    interruption.delivered = true
    this.lastDeliveryTime = now

    console.log(`[InterruptionQueue] Delivering interruption from ${interruption.investorName} (priority: ${interruption.priority.toFixed(2)})`)

    return interruption
  }

  /**
   * Peek at next interruption without removing it
   */
  peek(): QueuedInterruption | null {
    if (this.queue.length === 0) {
      return null
    }

    this.queue.sort((a, b) => b.priority - a.priority)
    return this.queue[0]
  }

  /**
   * Calculate priority score
   * Higher score = more likely to interrupt
   */
  private calculatePriority(interruption: AgentThought, currentTime: number): number {
    let priority = interruption.urgency // Base: 0-10

    // Bonus for critical triggers
    if (interruption.triggers.dodgingQuestion) {
      priority += 3
    }
    if (interruption.triggers.contradictsPrevious) {
      priority += 2
    }

    // Small penalty for recent speaker (avoid domination)
    // This would require tracking recent speakers, simplified for now

    // Time-based urgency boost (more urgent if just detected)
    const age = currentTime - interruption.timestamp
    if (age < 2000) {
      priority += 1 // Fresh detection bonus
    }

    return priority
  }

  /**
   * Apply decay to all queued interruptions
   * Older interruptions become less urgent
   */
  private applyDecay(currentTime: number): void {
    for (const interruption of this.queue) {
      const age = (currentTime - interruption.queuedAt) / 1000 // Age in seconds
      const decay = age * this.config.urgencyDecayRate

      interruption.priority = Math.max(0, interruption.priority - decay)
    }
  }

  /**
   * Remove expired interruptions
   * Items that have been in queue too long
   */
  private removeExpired(currentTime: number): void {
    const before = this.queue.length

    this.queue = this.queue.filter(interruption => {
      const age = currentTime - interruption.queuedAt
      const expired = age > this.config.maxQueueTime

      if (expired) {
        console.log(`[InterruptionQueue] Removing expired interruption from ${interruption.investorName}`)
      }

      return !expired
    })

    const removed = before - this.queue.length
    if (removed > 0) {
      console.log(`[InterruptionQueue] Removed ${removed} expired interruptions`)
    }
  }

  /**
   * Clear all queued interruptions
   */
  clear(): void {
    console.log(`[InterruptionQueue] Clearing ${this.queue.length} interruptions`)
    this.queue = []
  }

  /**
   * Get queue statistics
   */
  getStats(): {
    queueSize: number
    timeSinceLastDelivery: number
    canDeliverNow: boolean
    highestPriority: number | null
  } {
    const now = Date.now()
    const timeSinceLastDelivery = now - this.lastDeliveryTime
    const canDeliverNow = this.lastDeliveryTime === 0 || timeSinceLastDelivery >= this.config.minDeliveryGap

    const highestPriority = this.queue.length > 0
      ? Math.max(...this.queue.map(i => i.priority))
      : null

    return {
      queueSize: this.queue.length,
      timeSinceLastDelivery,
      canDeliverNow,
      highestPriority
    }
  }

  /**
   * Get all queued interruptions (for debugging)
   */
  getAll(): QueuedInterruption[] {
    return [...this.queue].sort((a, b) => b.priority - a.priority)
  }

  /**
   * Check if queue has interruptions ready to deliver
   */
  hasReady(): boolean {
    const now = Date.now()
    const timeSinceLastDelivery = now - this.lastDeliveryTime

    if (this.lastDeliveryTime > 0 && timeSinceLastDelivery < this.config.minDeliveryGap) {
      return false
    }

    if (this.queue.length === 0) {
      return false
    }

    // Check if highest priority exceeds threshold
    this.queue.sort((a, b) => b.priority - a.priority)
    return this.queue[0].priority >= 5.0
  }

  /**
   * Get size of queue
   */
  get size(): number {
    return this.queue.length
  }

  /**
   * Check if queue is empty
   */
  get isEmpty(): boolean {
    return this.queue.length === 0
  }

  /**
   * Check if queue is full
   */
  get isFull(): boolean {
    return this.queue.length >= this.config.maxQueueSize
  }

  /**
   * Force set last delivery time (e.g., for testing or manual control)
   */
  setLastDeliveryTime(timestamp: number): void {
    this.lastDeliveryTime = timestamp
  }
}

/**
 * Helper function to select best interruption from multiple sources
 * Useful when you have thoughts from multiple agents
 */
export function selectBestInterruption(
  thoughts: AgentThought[],
  speakingBalance?: Record<string, number>
): AgentThought | null {
  const candidates = thoughts.filter(t => t.shouldInterrupt && t.message)

  if (candidates.length === 0) {
    return null
  }

  // Simple selection: highest urgency
  // Could be enhanced with speaking balance consideration
  candidates.sort((a, b) => b.urgency - a.urgency)

  return candidates[0]
}
