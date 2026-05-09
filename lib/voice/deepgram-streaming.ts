import { createClient, LiveTranscriptionEvents } from '@deepgram/sdk'

export interface TranscriptCallback {
  (text: string, isFinal: boolean): void
}

export interface SilenceCallback {
  (): void
}

export interface DeepgramStreamingConfig {
  apiKey: string
  model?: string
  language?: string
  interimResults?: boolean
  utteranceEndMs?: number // Milliseconds of silence before triggering utterance end event
  smartFormat?: boolean
  punctuate?: boolean
}

/**
 * DeepgramStreamingSTT - Real-time speech-to-text handler
 *
 * Features:
 * - WebSocket-based streaming for low latency
 * - Interim results for live captions
 * - Utterance end detection (6-second silence)
 * - VAD (Voice Activity Detection) events
 *
 * Usage:
 * const stt = new DeepgramStreamingSTT(config)
 * await stt.connect(onTranscript, onSilence)
 * stt.send(audioChunk)
 * stt.disconnect()
 */
export class DeepgramStreamingSTT {
  private deepgram: any
  private connection: any
  private isConnected: boolean = false
  private config: DeepgramStreamingConfig
  private onTranscriptCallback?: TranscriptCallback
  private onSilenceCallback?: SilenceCallback

  constructor(config: DeepgramStreamingConfig) {
    this.config = {
      model: 'nova-2',
      language: 'en-US',
      interimResults: true,
      utteranceEndMs: 6000, // 6 seconds of silence
      smartFormat: true,
      punctuate: true,
      ...config
    }

    this.deepgram = createClient(this.config.apiKey)
  }

  /**
   * Connect to Deepgram and start streaming
   */
  async connect(
    onTranscript: TranscriptCallback,
    onSilence: SilenceCallback
  ): Promise<void> {
    if (this.isConnected) {
      console.warn('[DeepgramSTT] Already connected')
      return
    }

    this.onTranscriptCallback = onTranscript
    this.onSilenceCallback = onSilence

    try {
      // Create live transcription connection
      this.connection = this.deepgram.listen.live({
        model: this.config.model,
        language: this.config.language,
        smart_format: this.config.smartFormat,
        punctuate: this.config.punctuate,
        interim_results: this.config.interimResults,
        utterance_end_ms: this.config.utteranceEndMs,
        vad_events: true, // Voice Activity Detection
        encoding: 'linear16',
        sample_rate: 16000,
        channels: 1
      })

      // Set up event listeners
      this.connection.on(LiveTranscriptionEvents.Open, () => {
        console.log('[DeepgramSTT] Connection opened')
        this.isConnected = true
      })

      this.connection.on(LiveTranscriptionEvents.Close, () => {
        console.log('[DeepgramSTT] Connection closed')
        this.isConnected = false
      })

      this.connection.on(LiveTranscriptionEvents.Error, (error: any) => {
        console.error('[DeepgramSTT] Error:', error)
      })

      this.connection.on(LiveTranscriptionEvents.Transcript, (data: any) => {
        const transcript = data.channel?.alternatives?.[0]?.transcript

        if (transcript && transcript.length > 0) {
          const isFinal = data.is_final || false

          // Log for debugging
          if (isFinal) {
            console.log('[DeepgramSTT] Final transcript:', transcript)
          }

          // Call the callback
          if (this.onTranscriptCallback) {
            this.onTranscriptCallback(transcript, isFinal)
          }
        }
      })

      this.connection.on(LiveTranscriptionEvents.UtteranceEnd, () => {
        console.log('[DeepgramSTT] Utterance ended (silence detected)')

        // Trigger silence callback
        if (this.onSilenceCallback) {
          this.onSilenceCallback()
        }
      })

      // VAD (Voice Activity Detection) events
      this.connection.on(LiveTranscriptionEvents.SpeechStarted, () => {
        console.log('[DeepgramSTT] Speech started')
      })

      console.log('[DeepgramSTT] Connecting to Deepgram...')

    } catch (error) {
      console.error('[DeepgramSTT] Connection failed:', error)
      throw error
    }
  }

  /**
   * Send audio chunk to Deepgram
   * @param audioData - Raw audio data (Buffer or ArrayBuffer)
   */
  send(audioData: Buffer | ArrayBuffer): void {
    if (!this.isConnected || !this.connection) {
      console.warn('[DeepgramSTT] Not connected, cannot send audio')
      return
    }

    try {
      this.connection.send(audioData)
    } catch (error) {
      console.error('[DeepgramSTT] Error sending audio:', error)
    }
  }

  /**
   * Disconnect from Deepgram
   */
  disconnect(): void {
    if (this.connection) {
      console.log('[DeepgramSTT] Disconnecting...')
      this.connection.finish()
      this.connection = null
      this.isConnected = false
    }
  }

  /**
   * Check if connected
   */
  get connected(): boolean {
    return this.isConnected
  }
}

/**
 * Helper function to convert audio blob to PCM format for Deepgram
 */
export async function convertAudioToPCM(audioBlob: Blob): Promise<ArrayBuffer> {
  // This would typically use Web Audio API on the client side
  // For server-side, we'd use a library like ffmpeg or similar
  // For now, assume audio is already in correct format
  return await audioBlob.arrayBuffer()
}

/**
 * Helper to create a streaming STT instance with environment config
 */
export function createDeepgramSTT(): DeepgramStreamingSTT {
  const apiKey = process.env.DEEPGRAM_API_KEY

  if (!apiKey) {
    throw new Error('DEEPGRAM_API_KEY environment variable is required')
  }

  return new DeepgramStreamingSTT({
    apiKey,
    model: 'nova-2',
    language: 'en-US',
    interimResults: true,
    utteranceEndMs: 6000, // 6 seconds
    smartFormat: true,
    punctuate: true
  })
}
