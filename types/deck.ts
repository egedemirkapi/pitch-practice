export interface Deck {
  id: string
  user_id: string
  file_url: string
  file_name: string
  file_size: number
  num_slides: number

  // Extracted information
  company_name: string | null
  company_stage: CompanyStage | null
  industry: string | null
  business_model: string | null

  // Traction data
  revenue_arr: string | null
  users_count: string | null
  growth_rate: string | null

  // Ask
  ask_amount: string | null
  ask_purpose: string | null

  // Founder info
  founder_names: string[] | null
  founder_experience: FounderExperience | null
  technical_founder: boolean | null

  // Analysis
  analysis_complete: boolean
  business_report: BusinessReport | null
  user_confirmed: boolean
  user_edits: Record<string, any> | null

  created_at: string
  updated_at: string
}

export type CompanyStage = 'idea' | 'pre-seed' | 'seed' | 'series-a' | 'series-b+'

export type FounderExperience = 'first-time' | 'experienced' | 'serial'

export interface BusinessReport {
  company_name: string
  tagline: string
  company_stage: CompanyStage
  industry: string
  business_model: string
  revenue_arr: string
  users_count: string
  growth_rate: string
  ask_amount: string
  ask_purpose: string
  founder_names: string[]
  founder_backgrounds: string
  technical_founder: boolean
  founder_experience: FounderExperience
  problem_statement: string
  solution: string
  target_market: string
  tam_sam_som: string
  competitors: string[]
  competitive_advantage: string
  go_to_market: string
  key_risks_identified: string[]
}

export interface DeckSlide {
  id: string
  deck_id: string
  slide_number: number
  slide_image_url: string | null
  extracted_text: string | null
  slide_title: string | null
  key_points: string[] | null
  created_at: string
}
