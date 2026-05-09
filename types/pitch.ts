export interface PitchSession {
  id: string
  user_id: string
  deck_id: string

  // Session configuration
  selected_investors: string[] // Array of investor IDs
  session_type: SessionType

  // Session state
  status: SessionStatus
  current_slide: number

  // Timing
  started_at: string | null
  ended_at: string | null
  duration_seconds: number | null

  // Performance tracking
  founder_speech_time: number | null
  investor_speech_time: number | null
  num_interruptions: number
  num_questions: number

  created_at: string
  updated_at: string
}

export type SessionType = 'full-pitch' | 'qa-only' | 'practice'
export type SessionStatus = 'active' | 'completed' | 'abandoned'

export interface PitchMessage {
  id: string
  session_id: string

  // Message metadata
  speaker_type: SpeakerType
  speaker_id: string | null
  speaker_name: string

  // Content
  message_text: string
  audio_url: string | null

  // Context
  current_slide: number | null
  is_interruption: boolean
  interrupted_at_word: number | null

  // AI metadata
  ai_context_used: Record<string, any> | null
  ai_model_used: string | null
  ai_tokens_used: number | null

  timestamp: string
  sequence_number: number
}

export type SpeakerType = 'founder' | 'investor'
