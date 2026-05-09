import { createClient } from '@deepgram/sdk'
import { createSupabaseAdminClient } from '@/lib/db/supabase'

// Deepgram Aura voice mappings for different investor personalities
export const INVESTOR_VOICES = {
  'sarah-chen': 'aura-asteria-en', // Strong, assertive female voice
  'david-park': 'aura-angus-en', // Calm, analytical male voice
  'marcus-thompson': 'aura-orion-en', // Authoritative, skeptical male voice
  'elena-rodriguez': 'aura-luna-en', // Warm, visionary female voice
  'james-liu': 'aura-arcas-en' // Measured, data-focused male voice
} as const

export type InvestorVoiceId = keyof typeof INVESTOR_VOICES

export interface TTSOptions {
  investorId: string
  message: string
  sessionId: string
  voiceId?: string
  speed?: number // 0.5 to 2.0
  encoding?: 'linear16' | 'mp3' | 'opus'
  container?: 'wav' | 'mp3' | 'ogg'
}

export interface TTSResult {
  audioUrl: string
  duration: number // in seconds
  voiceId: string
  investorId: string
}

/**
 * Generate speech for an investor using Deepgram TTS
 *
 * Features:
 * - Multiple distinct voices mapped to investor personalities
 * - Audio stored in Supabase storage
 * - Public URLs for browser playback
 * - Automatic cleanup of old audio files
 */
export async function generateInvestorSpeech(
  options: TTSOptions
): Promise<TTSResult> {
  const {
    investorId,
    message,
    sessionId,
    voiceId,
    speed = 1.0,
    encoding = 'linear16',
    container = 'wav'
  } = options

  // Get the appropriate voice for this investor
  const deepgramVoice = voiceId || INVESTOR_VOICES[investorId as InvestorVoiceId] || 'aura-asteria-en'

  console.log(`[InvestorTTS] Generating speech for ${investorId} using voice ${deepgramVoice}`)
  console.log(`[InvestorTTS] Message: "${message.substring(0, 100)}..."`)

  try {
    // Initialize Deepgram client
    const deepgram = createClient(process.env.DEEPGRAM_API_KEY!)

    // Generate speech
    const response = await deepgram.speak.request(
      { text: message },
      {
        model: deepgramVoice,
        encoding,
        container,
        sample_rate: 16000
      }
    )

    // Get audio stream
    const stream = await response.getStream()
    if (!stream) {
      throw new Error('No audio stream returned from Deepgram')
    }

    // Convert stream to buffer
    const audioBuffer = await streamToBuffer(stream)

    // Estimate duration (rough estimate based on text length)
    // Average speaking rate: ~150 words per minute = 2.5 words per second
    const wordCount = message.split(' ').length
    const estimatedDuration = Math.ceil(wordCount / 2.5)

    // Upload to Supabase storage
    const fileName = `pitch_${sessionId}_${investorId}_${Date.now()}.${container}`
    const supabase = createSupabaseAdminClient()

    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('pitch-audio')
      .upload(fileName, audioBuffer, {
        contentType: container === 'wav' ? 'audio/wav' : container === 'mp3' ? 'audio/mpeg' : 'audio/ogg',
        cacheControl: '3600',
        upsert: false
      })

    if (uploadError) {
      console.error('[InvestorTTS] Upload error:', uploadError)
      throw new Error(`Failed to upload audio: ${uploadError.message}`)
    }

    // Get public URL
    const { data: { publicUrl } } = supabase.storage
      .from('pitch-audio')
      .getPublicUrl(fileName)

    console.log(`[InvestorTTS] Audio generated successfully: ${publicUrl}`)

    return {
      audioUrl: publicUrl,
      duration: estimatedDuration,
      voiceId: deepgramVoice,
      investorId
    }

  } catch (error: any) {
    console.error('[InvestorTTS] Generation failed:', error)
    throw new Error(`TTS generation failed: ${error.message}`)
  }
}

/**
 * Generate speech for multiple investors in parallel
 * Useful for deliberation phase where multiple investors speak
 */
export async function generateMultipleInvestorSpeeches(
  speeches: Array<Omit<TTSOptions, 'sessionId'> & { sessionId: string }>
): Promise<TTSResult[]> {
  console.log(`[InvestorTTS] Generating ${speeches.length} speeches in parallel`)

  const results = await Promise.all(
    speeches.map(speech => generateInvestorSpeech(speech))
  )

  return results
}

/**
 * Clean up old audio files for a session
 * Call this after a session ends to free up storage
 */
export async function cleanupSessionAudio(sessionId: string): Promise<void> {
  try {
    const supabase = createSupabaseAdminClient()

    // List all files for this session
    const { data: files, error: listError } = await supabase.storage
      .from('pitch-audio')
      .list('', {
        search: `pitch_${sessionId}_`
      })

    if (listError) {
      console.error('[InvestorTTS] Cleanup list error:', listError)
      return
    }

    if (!files || files.length === 0) {
      console.log('[InvestorTTS] No audio files to clean up')
      return
    }

    // Delete all files
    const fileNames = files.map(f => f.name)
    const { error: deleteError } = await supabase.storage
      .from('pitch-audio')
      .remove(fileNames)

    if (deleteError) {
      console.error('[InvestorTTS] Cleanup delete error:', deleteError)
      return
    }

    console.log(`[InvestorTTS] Cleaned up ${fileNames.length} audio files for session ${sessionId}`)

  } catch (error) {
    console.error('[InvestorTTS] Cleanup failed:', error)
  }
}

/**
 * Pre-generate common phrases for faster response times
 * These can be cached and reused across sessions
 */
export const COMMON_PHRASES = {
  interruptions: [
    "Let me stop you there.",
    "Hold on a second.",
    "Can I jump in here?",
    "Wait, can you clarify that?",
    "I have a question about that."
  ],
  acknowledgments: [
    "Okay, continue.",
    "Got it.",
    "I see.",
    "Fair enough.",
    "Interesting."
  ],
  challenges: [
    "I'm not convinced.",
    "That doesn't add up.",
    "Can you back that up with data?",
    "I've heard that before, but...",
    "What's your evidence for that?"
  ]
}

/**
 * Pre-cache common phrases for all investor voices
 * Run this during application startup or in a background job
 */
export async function precacheCommonPhrases(): Promise<void> {
  console.log('[InvestorTTS] Pre-caching common phrases...')

  const phrases = [
    ...COMMON_PHRASES.interruptions,
    ...COMMON_PHRASES.acknowledgments,
    ...COMMON_PHRASES.challenges
  ]

  const investors = Object.keys(INVESTOR_VOICES) as InvestorVoiceId[]

  // Generate all combinations (this will create many audio files)
  // Consider doing this sparingly or on-demand
  const tasks: Array<Omit<TTSOptions, 'sessionId'> & { sessionId: string }> = []

  for (const investor of investors) {
    for (const phrase of phrases.slice(0, 5)) { // Limit to 5 phrases per investor
      tasks.push({
        investorId: investor,
        message: phrase,
        sessionId: 'cache'
      })
    }
  }

  // Generate in batches to avoid overwhelming the API
  const batchSize = 5
  for (let i = 0; i < tasks.length; i += batchSize) {
    const batch = tasks.slice(i, i + batchSize)
    await generateMultipleInvestorSpeeches(batch)
    // Small delay between batches
    await new Promise(resolve => setTimeout(resolve, 1000))
  }

  console.log('[InvestorTTS] Pre-caching complete')
}

/**
 * Helper: Convert readable stream to buffer
 */
async function streamToBuffer(stream: ReadableStream): Promise<Buffer> {
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (value) {
      chunks.push(value)
    }
  }

  // Calculate total length
  const totalLength = chunks.reduce((acc, chunk) => acc + chunk.length, 0)

  // Merge chunks into single buffer
  const result = new Uint8Array(totalLength)
  let offset = 0
  for (const chunk of chunks) {
    result.set(chunk, offset)
    offset += chunk.length
  }

  return Buffer.from(result)
}

/**
 * Get investor voice description for UI display
 */
export function getInvestorVoiceDescription(investorId: string): string {
  const descriptions: Record<string, string> = {
    'sarah-chen': 'Strong, assertive female voice',
    'david-park': 'Calm, analytical male voice',
    'marcus-thompson': 'Authoritative, skeptical male voice',
    'elena-rodriguez': 'Warm, visionary female voice',
    'james-liu': 'Measured, data-focused male voice'
  }

  return descriptions[investorId] || 'Professional voice'
}
