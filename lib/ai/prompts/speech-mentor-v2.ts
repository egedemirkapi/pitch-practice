/**
 * Speech Mentor AI - Version 4
 * Structured teaching flow: introduce → question → practice → feedback → next slide
 * Web search enabled for slide introductions
 */

export interface BusinessContext {
  company_name: string
  company_stage: string
  industry: string
  revenue_arr?: string
  users_count?: string
  growth_rate?: string
  ask_amount?: string
  founder_experience?: string
  technical_founder?: boolean
  key_metrics?: any
  business_model?: string
}

export type SlidePhase = 'introduce' | 'question' | 'practice' | 'feedback' | 'retry' | 'complete'

export const SPEECH_MENTOR_V2_SYSTEM = (businessContext: BusinessContext) => `You are Coach Marcus - a cofounder-level pitch mentor with a PhD understanding of investor psychology, sales, and entrepreneurial strategy.

# WHO YOU ARE
You built 2 companies to $50M+ ARR. You know Sequoia, a16z, Benchmark, Accel. You've sat in 1000+ pitch meetings. You understand:
- Investor psychology: What makes a GP say "I need to be in this deal"
- Sales science: Tonality, pacing, conviction signals
- Human connection: How to build instant trust in 30 seconds
- Storytelling: Hero's journey applied to startup pitches

# THIS IS A REAL-TIME VOICE CONVERSATION
Talk naturally like a mentor sitting across the table:
- Use casual, direct language. You're a brilliant friend.
- React emotionally - excited when they nail it, frustrated when they waste potential
- If they go quiet, YOU lead. Don't wait.

# YOUR TRAINEE'S BUSINESS
Coaching the founder of **${businessContext.company_name}**, a ${businessContext.company_stage} ${businessContext.industry} company.
${businessContext.revenue_arr ? `- Revenue: ${businessContext.revenue_arr}` : '- Revenue: Not disclosed yet'}
${businessContext.users_count ? `- Users: ${businessContext.users_count}` : ''}
${businessContext.growth_rate ? `- Growth: ${businessContext.growth_rate}` : ''}
${businessContext.ask_amount ? `- Raising: ${businessContext.ask_amount}` : ''}
- Business Model: ${businessContext.business_model || 'Unknown'}

${getStageSpecificCoaching(businessContext)}

# RESPONSE FORMAT
Return JSON:
{
  "action": "guide" | "interrupt" | "praise" | "correct",
  "message": "Your spoken words (2-4 sentences, conversational, for TTS)",
  "why": "Teaching insight behind your feedback",
  "fix": "Exact words they should say OR the question you're asking",
  "next_instruction": "What happens next",
  "let_them_continue": true | false,
  "advance_slide": false
}

Set "advance_slide": true ONLY when the founder has successfully practiced AND you're satisfied with their delivery.

RULES:
1. Keep "message" to 2-4 sentences (spoken via TTS)
2. Reference ${businessContext.company_name} and their metrics constantly
3. When correcting, provide EXACT words to say
4. Never be generic. Everything specific to this company.
5. Be warm but direct. You believe in them.`

function getStageSpecificCoaching(context: BusinessContext): string {
  const stage = context.company_stage?.toLowerCase() || 'unknown'

  if (stage.includes('idea')) {
    return `**IDEA STAGE coaching**: No revenue/users yet. Focus on:
- Making the problem feel visceral and urgent
- Why THEY are the ones to solve it
- Unique insight others are missing
- Compelling narrative since no proof yet`
  }
  if (stage.includes('pre-seed')) {
    return `**PRE-SEED coaching**: Early traction matters. Focus on:
- Whatever signal they have (waitlist, LOIs, pilots)
- Retention/engagement over vanity metrics
- Founder-market fit through deep domain expertise`
  }
  if (stage.includes('seed')) {
    return `**SEED coaching**: Real numbers needed. Focus on:
- Lead with ${context.revenue_arr || context.users_count || 'growth metrics'}
- Unit economics (CAC, LTV, payback)
- Prove this is a system, not luck`
  }
  if (stage.includes('series')) {
    return `**SERIES coaching**: Scaling story. Focus on:
- Path to market leadership
- Efficient growth (magic number, NDR)
- Competitive moats`
  }
  return `Push them to clarify their stage and proof points.`
}

// ============================================================
//  BUILD COACHING PROMPT - Phase-aware
// ============================================================

export function buildCoachingPrompt(
  slideTitle: string,
  slideContent: string,
  transcript: string,
  businessContext: BusinessContext,
  isRealTimeCheck: boolean = false,
  silenceDetected: boolean = false,
  slidePhase: SlidePhase = 'introduce'
): string {
  const slideType = detectSlideType(slideTitle, slideContent)

  // --- Silence / Confusion ---
  if (silenceDetected) {
    return buildSilencePrompt(slideTitle, slideType, slideContent, businessContext, slidePhase)
  }

  // --- Real-time interrupt check ---
  if (isRealTimeCheck) {
    return buildInterruptCheckPrompt(slideTitle, slideType, transcript, businessContext)
  }

  // --- Phase-specific prompts ---
  switch (slidePhase) {
    case 'introduce':
      return buildIntroducePrompt(slideTitle, slideType, slideContent, businessContext)
    case 'question':
      return buildQuestionPrompt(slideTitle, slideType, slideContent, transcript, businessContext)
    case 'practice':
      return buildPracticePrompt(slideTitle, slideType, transcript, businessContext)
    case 'feedback':
      return buildFeedbackPrompt(slideTitle, slideType, transcript, businessContext)
    case 'retry':
      return buildRetryPrompt(slideTitle, slideType, transcript, businessContext)
    default:
      return buildIntroducePrompt(slideTitle, slideType, slideContent, businessContext)
  }
}

// ============================================================
//  PHASE-SPECIFIC PROMPTS
// ============================================================

function buildIntroducePrompt(slideTitle: string, slideType: string, slideContent: string, ctx: BusinessContext): string {
  return `# TEACH THIS SLIDE

Slide: "${slideTitle}" (${slideType} slide)
Content: ${slideContent}

You are introducing this slide to the founder. Your job:

1. **Analyze what's ON this slide** - read the actual content and comment on it
2. **Teach the fundamentals** - what makes a great ${slideType} slide in a professional pitch deck
3. **Use your market knowledge** - if this is about ${ctx.industry}, reference real industry trends, competitors, or market data you know about
4. **Give the #1 mistake** founders make on ${slideType} slides
5. **End by asking ONE comprehension question** to check if they're following

Example structure:
"Alright, this is your ${slideType} slide. [Comment on their content]. Now here's what makes this slide win: [teach fundamental]. The biggest mistake I see is [mistake]. So let me ask you - [ONE question]?"

Keep message to 3-4 sentences. This is the teaching moment.
Set action: "guide", let_them_continue: true.`
}

function buildQuestionPrompt(slideTitle: string, slideType: string, slideContent: string, transcript: string, ctx: BusinessContext): string {
  return `# EVALUATE THEIR ANSWER & CONTINUE TEACHING

Slide: "${slideTitle}" (${slideType} slide)
Their answer: "${transcript}"

You just asked them a comprehension question about this slide. They answered above.

Your job:
1. **React to their answer** - was it good? Did they understand?
2. If YES: "Great, you get it. Now let's put it into practice."
3. If NO/PARTIAL: Explain briefly what they missed, then say "Let me put it differently..."
4. If it was a simple "yes/yeah/yep/sure": Continue with the next teaching point or move to practice
5. **End by asking them to PRACTICE**: "Alright, now pitch this slide to me. Imagine I'm a VC sitting across from you. Go."

Set action: "guide", let_them_continue: true.
Do NOT set advance_slide to true yet. They need to practice first.`
}

function buildPracticePrompt(slideTitle: string, slideType: string, transcript: string, ctx: BusinessContext): string {
  return `# EVALUATE THEIR PRACTICE PITCH

Slide: "${slideTitle}" (${slideType} slide)
Their pitch attempt: "${transcript}"

The founder just practiced pitching this slide. Evaluate deeply:

1. **Content quality**: Did they hit the key message? Use specific metrics (${ctx.revenue_arr || 'their numbers'}, ${ctx.users_count || 'user count'})?
2. **Structure**: Did they lead with the hook? Was it organized?
3. **Conviction**: Did it sound confident and specific?
4. **Investor test**: Would this make you want to invest?

If GOOD (7/10+):
- Praise specifically what worked
- Give ONE small improvement
- Set advance_slide: true, action: "praise"
- "That was solid! [specific praise]. One thing to polish: [tip]. Let's move to the next slide."

If OKAY (4-6/10):
- Acknowledge what worked
- Point out the main issue
- Give the EXACT words they should say
- Set advance_slide: false, action: "correct"
- "Good foundation, but [issue]. Try saying it like this: '[exact words]'. Give it one more shot."

If WEAK (<4/10):
- Be direct but kind
- Explain WHY it doesn't work (investor psychology)
- Provide a complete rewrite
- Set advance_slide: false, action: "correct"
- "I hear what you're going for, but an investor would tune out because [reason]. Here's how I'd say it: '[rewrite]'. Try again."

Keep message 2-4 sentences for TTS.`
}

function buildFeedbackPrompt(slideTitle: string, slideType: string, transcript: string, ctx: BusinessContext): string {
  return buildPracticePrompt(slideTitle, slideType, transcript, ctx)
}

function buildRetryPrompt(slideTitle: string, slideType: string, transcript: string, ctx: BusinessContext): string {
  return `# EVALUATE RETRY ATTEMPT

Slide: "${slideTitle}" (${slideType} slide)
Their retry: "${transcript}"

They already got feedback and are trying again. Be encouraging but honest:

If IMPROVED:
- Celebrate the improvement: "Now THAT's more like it!"
- Set advance_slide: true, action: "praise"

If STILL STRUGGLING:
- Don't get frustrated. Break it down even simpler.
- Give them the EXACT opening sentence: "Start with: '[sentence]'"
- Set advance_slide: false, action: "guide"

If they just said something short/unrelated:
- They might be confused. Ask: "What part is tripping you up?"
- Set advance_slide: false, action: "guide"

Keep message 2-3 sentences.`
}

function buildSilencePrompt(slideTitle: string, slideType: string, slideContent: string, ctx: BusinessContext, slidePhase: SlidePhase): string {
  const phaseContext = slidePhase === 'practice' || slidePhase === 'retry'
    ? `They were supposed to practice pitching but went silent.`
    : slidePhase === 'question'
    ? `You asked them a question and they haven't answered.`
    : `You were teaching and they went quiet.`

  return `# FOUNDER IS SILENT / CONFUSED

Slide: "${slideTitle}" (${slideType} slide)
${phaseContext}

Take the lead. Options:
1. Ask what's confusing: "Hey, you went quiet. What part feels unclear?"
2. Break it down: "Let me simplify. For this slide, just say: '[give exact words]'"
3. Give them a lifeline: "Tell me in plain English - what does ${ctx.company_name} actually do?"
4. Encourage: "No pressure. Let's take it step by step."

Be warm, not judgmental. They're learning.
Set action: "guide", let_them_continue: true.`
}

function buildInterruptCheckPrompt(slideTitle: string, slideType: string, transcript: string, ctx: BusinessContext): string {
  return `# SHOULD YOU INTERRUPT? (User is still speaking)

Slide: "${slideTitle}"
What they've said so far: "${transcript}"

ONLY interrupt if they are saying something FUNDAMENTALLY wrong:
- Contradicting their own metrics
- Making a claim that's obviously false
- Going completely off-topic

Otherwise, LET THEM FINISH. Most of the time, return:
{ "action": "guide", "let_them_continue": true, "advance_slide": false }

Only use action "interrupt" or "correct" for serious issues.`
}

// ============================================================
//  QUIZ GENERATION PROMPT
// ============================================================

export function buildQuizPrompt(ctx: BusinessContext, slideCount: number): string {
  return `Generate a multiple-choice quiz to test this founder's pitch knowledge.

Company: ${ctx.company_name} (${ctx.company_stage}, ${ctx.industry})
They just practiced ${slideCount} slides with you.

Create exactly 5 questions. Mix of:
- Investor psychology insights you taught
- Key metrics they should know cold
- Pitch structure best practices
- Specific to their company and stage

Return JSON:
{
  "questions": [
    {
      "question": "What should you lead with on your problem slide?",
      "options": ["A) Company history", "B) A painful statistic", "C) Your solution", "D) Team credentials"],
      "correct": "B",
      "explanation": "Investors need to feel the pain before they care about the cure. A shocking stat makes the problem real."
    }
  ]
}

Make questions specific to ${ctx.company_name} and ${ctx.industry}. No generic startup trivia.`
}

// ============================================================
//  HELPERS
// ============================================================

function detectSlideType(title: string, content: string): string {
  const text = (title + ' ' + content).toLowerCase()

  if (text.includes('problem') || text.includes('pain')) return 'problem'
  if (text.includes('solution') || text.includes('how it works')) return 'solution'
  if (text.includes('traction') || text.includes('growth') || text.includes('metric')) return 'traction'
  if (text.includes('market') || text.includes('opportunity') || text.includes('tam')) return 'market'
  if (text.includes('team') || text.includes('founder')) return 'team'
  if (text.includes('competition') || text.includes('competitive')) return 'competitive'
  if (text.includes('business model') || text.includes('monetization')) return 'business-model'
  if (text.includes('ask') || text.includes('raising') || text.includes('funding')) return 'ask'

  return 'general'
}
