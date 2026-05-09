export interface PitchFeedback {
  id: string
  session_id: string
  user_id: string

  // Overall scores (1-10)
  overall_score: number
  clarity_score: number
  confidence_score: number
  preparedness_score: number
  question_handling_score: number

  // Detailed analysis
  strengths: string[]
  weaknesses: string[]
  missed_opportunities: string[]
  red_flags: string[]

  // Question analysis
  questions_asked: QuestionAnalysis[]
  unanswered_questions: string[]
  weak_answers: string[]

  // Recommendations
  improvement_areas: string[]
  specific_advice: string[]

  // Slide-specific feedback
  slide_feedback: Record<number, SlideFeedback>

  // Generated report
  full_report: string

  created_at: string
}

export interface QuestionAnalysis {
  question: string
  slide: number
  quality_of_answer: AnswerQuality
  reasoning: string
}

export type AnswerQuality = 'strong' | 'adequate' | 'weak' | 'dodged'

export interface SlideFeedback {
  went_well: string
  could_improve: string
}
