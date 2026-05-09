export interface Investor {
  id: string
  name: string
  title: string
  firm: string | null

  // Persona characteristics
  personality_type: PersonalityType
  investment_thesis: string
  expertise_areas: string[]
  stage_preference: string[]

  // Voice settings
  deepgram_voice_id: string
  speaking_pace: SpeakingPace
  interrupt_tendency: number // 1-10

  // Behavioral traits
  challenge_level: number // 1-10
  follow_up_intensity: number // 1-10

  // System prompt components
  base_prompt_addition: string
  example_questions: string[]
  catchphrases: string[]

  is_default: boolean
  created_at: string
}

export type PersonalityType =
  | 'aggressive'
  | 'analytical'
  | 'skeptical'
  | 'visionary-but-demanding'
  | 'numbers-and-traction-focused'

export type SpeakingPace = 'fast' | 'moderate' | 'slow'

export interface UserInvestor {
  id: string
  user_id: string
  base_investor_id: string
  custom_name: string | null
  custom_settings: Record<string, any> | null
  is_active: boolean
  created_at: string
}
