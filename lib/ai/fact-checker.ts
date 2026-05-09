export interface FactCheck {
  claim: string
  slide_number: number
  verification_status: 'verified' | 'questionable' | 'unverifiable' | 'false'
  sources: string[]
  fact_check_notes: string
  suggested_correction?: string
}

/**
 * Extracts verifiable claims from slide text (metrics, market stats, user counts)
 */
function extractVerifiableClaims(text: string): Array<{ text: string; type: string }> {
  const claims: Array<{ text: string; type: string }> = []

  // Market size patterns: "$5B market", "$100M TAM"
  const marketRegex = /\$[\d,.]+[BMK]?\s+(market|TAM|SAM|SOM)/gi
  const markets = text.match(marketRegex) || []
  markets.forEach(m => claims.push({ text: m, type: 'market_size' }))

  // Growth patterns: "500% growth", "40% YoY"
  const growthRegex = /\d+%\s+(growth|increase|YoY|MoM|annually)/gi
  const growth = text.match(growthRegex) || []
  growth.forEach(g => claims.push({ text: g, type: 'metric' }))

  // User counts: "10,000 users", "500+ companies"
  const userRegex = /[\d,]+\+?\s+(users|customers|companies|subscribers)/gi
  const users = text.match(userRegex) || []
  users.forEach(u => claims.push({ text: u, type: 'metric' }))

  // Revenue/MRR: "$10K MRR", "$1M ARR"
  const revenueRegex = /\$[\d,.]+[KMB]?\s+(MRR|ARR|revenue)/gi
  const revenue = text.match(revenueRegex) || []
  revenue.forEach(r => claims.push({ text: r, type: 'revenue' }))

  return claims
}

/**
 * Fact-checks a single slide's claims
 * Note: In production, this would use WebSearch tool or Tavily API
 * For now, returns a structured response for testing
 */
export async function factCheckSlide(
  slideText: string,
  slideNumber: number,
  companyName: string
): Promise<FactCheck[]> {
  const claims = extractVerifiableClaims(slideText)

  if (claims.length === 0) {
    return []
  }

  const factChecks: FactCheck[] = []

  for (const claim of claims) {
    // In production, you would call WebSearch or Tavily API here
    // For MVP, we'll mark claims as needing verification
    factChecks.push({
      claim: claim.text,
      slide_number: slideNumber,
      verification_status: 'unverifiable',
      sources: [],
      fact_check_notes: `Claim extracted but not yet verified. Manual fact-checking recommended for: ${claim.text}`,
      suggested_correction: undefined
    })
  }

  return factChecks
}

/**
 * Fact-checks multiple slides in parallel
 */
export async function factCheckMultipleSlides(
  slides: Array<{ text: string; number: number; companyName: string }>
): Promise<FactCheck[][]> {
  const checksPromises = slides.map(slide =>
    factCheckSlide(slide.text, slide.number, slide.companyName)
  )

  return Promise.all(checksPromises)
}
