import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseAdminClient } from '@/lib/db/supabase'

export async function GET(
  req: NextRequest,
  { params }: { params: { sessionId: string } }
) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const sessionId = params.sessionId
    const supabase = createSupabaseAdminClient()

    // Fetch session
    const { data: session, error: sessionError } = await supabase
      .from('pitch_sessions')
      .select('*')
      .eq('id', sessionId)
      .eq('user_id', userId)
      .single()

    if (sessionError || !session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    // Fetch deck details
    const { data: deck, error: deckError } = await supabase
      .from('decks')
      .select('*')
      .eq('id', session.deck_id)
      .single()

    if (deckError || !deck) {
      return NextResponse.json({ error: 'Deck not found' }, { status: 404 })
    }

    // Fetch slides
    const { data: slides, error: slidesError } = await supabase
      .from('slides')
      .select('*')
      .eq('deck_id', session.deck_id)
      .order('position')

    if (slidesError) {
      return NextResponse.json({ error: 'Failed to load slides' }, { status: 500 })
    }

    // Fetch investors for this session
    // TODO: This needs a junction table or session configuration
    // For now, return default investors
    const { data: investors, error: investorsError } = await supabase
      .from('investors')
      .select('*')
      .limit(4)

    if (investorsError) {
      return NextResponse.json({ error: 'Failed to load investors' }, { status: 500 })
    }

    return NextResponse.json({
      session,
      deck,
      slides: slides || [],
      investors: investors || []
    })

  } catch (error: any) {
    console.error('[PitchSession] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to load session' },
      { status: 500 }
    )
  }
}
