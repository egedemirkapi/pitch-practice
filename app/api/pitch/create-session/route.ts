import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseAdminClient } from '@/lib/db/supabase'

export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { deckId, difficulty, investorIds } = await req.json()

    if (!deckId) {
      return NextResponse.json({ error: 'Deck ID required' }, { status: 400 })
    }

    if (!investorIds || investorIds.length < 3 || investorIds.length > 4) {
      return NextResponse.json({ error: '3-4 investors required' }, { status: 400 })
    }

    const supabase = createSupabaseAdminClient()

    // Verify deck belongs to user
    const { data: deck, error: deckError } = await supabase
      .from('decks')
      .select('id')
      .eq('id', deckId)
      .eq('user_id', userId)
      .single()

    if (deckError || !deck) {
      return NextResponse.json({ error: 'Deck not found' }, { status: 404 })
    }

    // Create pitch session
    const { data: session, error: sessionError } = await supabase
      .from('pitch_sessions')
      .insert({
        user_id: userId,
        deck_id: deckId,
        meeting_phase: 'pre_meeting',
        difficulty_level: difficulty || 'medium',
        selected_investors: investorIds,
        started_at: new Date().toISOString()
      })
      .select()
      .single()

    if (sessionError) {
      console.error('[CreateSession] Failed to create session:', sessionError)
      return NextResponse.json({ error: 'Failed to create session' }, { status: 500 })
    }

    console.log('[CreateSession] Created session:', session.id)

    return NextResponse.json({
      sessionId: session.id,
      session
    })

  } catch (error: any) {
    console.error('[CreateSession] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to create session' },
      { status: 500 }
    )
  }
}
