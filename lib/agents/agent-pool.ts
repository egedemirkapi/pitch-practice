import { InvestorAgent, AgentThought, InvestorProfile, MeetingContext } from './investor-agent'

export interface PoolConfig {
  minInterruptionGap: number // Milliseconds between interruptions (default: 15000)
  maxInterruptionsPerInvestor: number // Per session (default: 5)
  speakingTimeBalanceThreshold: number // Max speaking time ratio (default: 2.5x)
}

export interface PoolStats {
  totalThoughts: number
  totalInterruptions: number
  speakingTimeByInvestor: Record<string, number>
  interruptionsByInvestor: Record<string, number>
}

/**
 * AgentPool - Coordinates multiple investor agents working in parallel
 *
 * Responsibilities:
 * - Manages 3-4 investor agents simultaneously
 * - Processes all agents in parallel when founder speaks
 * - Balances speaking time across investors
 * - Enforces interruption frequency limits
 * - Provides aggregate statistics
 */
export class AgentPool {
  private agents: Map<string, InvestorAgent> = new Map()
  private config: PoolConfig
  private stats: PoolStats
  private context: MeetingContext

  constructor(config: Partial<PoolConfig> = {}) {
    this.config = {
      minInterruptionGap: 15000, // 15 seconds
      maxInterruptionsPerInvestor: 5,
      speakingTimeBalanceThreshold: 2.5,
      ...config
    }

    this.stats = {
      totalThoughts: 0,
      totalInterruptions: 0,
      speakingTimeByInvestor: {},
      interruptionsByInvestor: {}
    }

    this.context = {} as MeetingContext
  }

  /**
   * Initialize pool with selected investors
   */
  async initialize(
    investorProfiles: InvestorProfile[],
    meetingContext: MeetingContext
  ): Promise<void> {
    if (investorProfiles.length < 3 || investorProfiles.length > 4) {
      throw new Error('Pool requires 3-4 investors')
    }

    this.context = meetingContext

    // Create agent for each investor
    for (const profile of investorProfiles) {
      const agent = new InvestorAgent(profile, meetingContext)
      this.agents.set(profile.id, agent)

      // Initialize stats
      this.stats.speakingTimeByInvestor[profile.id] = 0
      this.stats.interruptionsByInvestor[profile.id] = 0
    }

    console.log(`[AgentPool] Initialized with ${this.agents.size} investors`)
  }

  /**
   * Process transcript through all agents in parallel
   * Returns array of thoughts from each agent
   */
  async processAllAgents(
    transcript: string,
    slideNumber: number,
    isFinal: boolean = true
  ): Promise<AgentThought[]> {
    if (this.agents.size === 0) {
      throw new Error('Pool not initialized')
    }

    console.log(`[AgentPool] Processing transcript across ${this.agents.size} agents in parallel`)

    const startTime = Date.now()

    try {
      // Execute all agents in parallel
      const thoughtPromises = Array.from(this.agents.values()).map(agent =>
        agent.think(transcript, slideNumber, isFinal)
      )

      const thoughts = await Promise.all(thoughtPromises)

      const elapsedTime = Date.now() - startTime
      console.log(`[AgentPool] All agents processed in ${elapsedTime}ms`)

      // Update stats
      this.stats.totalThoughts += thoughts.length

      // Count interruptions
      const interruptions = thoughts.filter(t => t.shouldInterrupt)
      this.stats.totalInterruptions += interruptions.length

      // Update per-investor stats
      for (const thought of thoughts) {
        if (thought.shouldInterrupt) {
          this.stats.interruptionsByInvestor[thought.investorId]++
        }
      }

      return thoughts

    } catch (error) {
      console.error('[AgentPool] Processing error:', error)
      throw error
    }
  }

  /**
   * Call all agents' onSilence method
   * Returns array of willing questioners
   */
  async onSilenceDetected(slideNumber: number): Promise<AgentThought[]> {
    console.log('[AgentPool] Silence detected, querying all agents')

    const questionPromises = Array.from(this.agents.values()).map(agent =>
      agent.onSilence(slideNumber)
    )

    const responses = await Promise.all(questionPromises)

    // Filter out nulls (investors who don't want to speak)
    const willingQuestioners = responses.filter((r): r is AgentThought => r !== null)

    console.log(`[AgentPool] ${willingQuestioners.length} investors want to ask questions`)

    return willingQuestioners
  }

  /**
   * Select best investor to speak based on:
   * - Urgency score
   * - Speaking time balance
   * - Recent interruption timing
   */
  selectBestSpeaker(thoughts: AgentThought[]): AgentThought | null {
    if (thoughts.length === 0) {
      return null
    }

    // Filter out thoughts that shouldn't interrupt
    const candidates = thoughts.filter(t => t.shouldInterrupt || t.message !== null)

    if (candidates.length === 0) {
      return null
    }

    // Sort by urgency (descending)
    candidates.sort((a, b) => b.urgency - a.urgency)

    // Apply speaking time balance
    const balanced = this.applyBalancingHeuristic(candidates)

    console.log(`[AgentPool] Selected ${balanced.investorName} (urgency: ${balanced.urgency})`)

    return balanced
  }

  /**
   * Apply speaking time balance heuristic
   * Prefer investors who have spoken less
   */
  private applyBalancingHeuristic(candidates: AgentThought[]): AgentThought {
    // Get speaking times
    const speakingTimes = candidates.map(c => ({
      thought: c,
      speakingTime: this.stats.speakingTimeByInvestor[c.investorId] || 0
    }))

    // Calculate average speaking time
    const avgSpeakingTime = speakingTimes.reduce((sum, st) => sum + st.speakingTime, 0) / speakingTimes.length

    // If someone has spoken much more than others, deprioritize them
    const balanced = speakingTimes.map(st => {
      let adjustedUrgency = st.thought.urgency

      // If this investor has spoken 2.5x more than average, reduce their urgency
      if (st.speakingTime > avgSpeakingTime * this.config.speakingTimeBalanceThreshold) {
        adjustedUrgency *= 0.5
        console.log(`[AgentPool] Deprioritizing ${st.thought.investorName} due to speaking time balance`)
      }

      return {
        ...st.thought,
        urgency: adjustedUrgency
      }
    })

    // Sort by adjusted urgency
    balanced.sort((a, b) => b.urgency - a.urgency)

    return balanced[0]
  }

  /**
   * Record that an investor spoke
   * Update speaking time stats
   */
  recordSpeech(investorId: string, duration: number): void {
    if (!this.stats.speakingTimeByInvestor[investorId]) {
      this.stats.speakingTimeByInvestor[investorId] = 0
    }

    this.stats.speakingTimeByInvestor[investorId] += duration

    console.log(`[AgentPool] Recorded ${duration}s speech for investor ${investorId}`)
    console.log(`[AgentPool] Total speaking time: ${JSON.stringify(this.stats.speakingTimeByInvestor)}`)
  }

  /**
   * Update context for all agents
   * Call this when slide changes or other context updates
   */
  updateContext(updates: Partial<MeetingContext>): void {
    this.context = {
      ...this.context,
      ...updates
    }

    // Update each agent's context
    for (const agent of this.agents.values()) {
      // Note: Would need to add updateContext method to InvestorAgent
      // For now, agents get context in constructor
    }

    console.log('[AgentPool] Context updated:', updates)
  }

  /**
   * Get current statistics
   */
  getStats(): PoolStats {
    return { ...this.stats }
  }

  /**
   * Get detailed stats for reporting
   */
  getDetailedStats(): any {
    const agents = Array.from(this.agents.entries()).map(([id, agent]) => ({
      id,
      name: agent.profile_info.name,
      interruptionHistory: agent.interruptionHistory
    }))

    return {
      ...this.stats,
      agents,
      config: this.config
    }
  }

  /**
   * Reset stats (e.g., between phases)
   */
  resetStats(): void {
    this.stats = {
      totalThoughts: 0,
      totalInterruptions: 0,
      speakingTimeByInvestor: {},
      interruptionsByInvestor: {}
    }

    // Re-initialize investor keys
    for (const investorId of this.agents.keys()) {
      this.stats.speakingTimeByInvestor[investorId] = 0
      this.stats.interruptionsByInvestor[investorId] = 0
    }

    console.log('[AgentPool] Stats reset')
  }

  /**
   * Get agent by ID
   */
  getAgent(investorId: string): InvestorAgent | undefined {
    return this.agents.get(investorId)
  }

  /**
   * Get all agent profiles
   */
  getAllProfiles(): InvestorProfile[] {
    return Array.from(this.agents.values()).map(agent => agent.profile_info)
  }

  /**
   * Check if pool is initialized
   */
  get isInitialized(): boolean {
    return this.agents.size > 0
  }

  /**
   * Get number of active agents
   */
  get size(): number {
    return this.agents.size
  }
}

/**
 * Helper function to create a balanced investor panel
 * Ensures diversity in personalities and expertise
 */
export function selectBalancedInvestorPanel(
  availableInvestors: InvestorProfile[],
  count: 3 | 4 = 4
): InvestorProfile[] {
  if (availableInvestors.length < count) {
    throw new Error(`Need at least ${count} investors available`)
  }

  // Ensure we have a mix of personalities
  const personalities = ['aggressive', 'analytical', 'skeptical', 'visionary']
  const selected: InvestorProfile[] = []

  // First, try to get one of each personality type
  for (const personality of personalities) {
    const investor = availableInvestors.find(
      inv => inv.personality_type === personality && !selected.includes(inv)
    )
    if (investor && selected.length < count) {
      selected.push(investor)
    }
  }

  // Fill remaining slots randomly
  while (selected.length < count) {
    const remaining = availableInvestors.filter(inv => !selected.includes(inv))
    if (remaining.length === 0) break

    const randomIndex = Math.floor(Math.random() * remaining.length)
    selected.push(remaining[randomIndex])
  }

  console.log(`[AgentPool] Selected balanced panel: ${selected.map(s => s.name).join(', ')}`)

  return selected
}
