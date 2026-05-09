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
    const { searchParams } = new URL(req.url)
    const since = searchParams.get('since')

    const supabase = createSupabaseAdminClient()

    // Verify session belongs to user
    const { data: session, error: sessionError } = await supabase
      .from('pitch_sessions')
      .select('id, meeting_phase')
      .eq('id', sessionId)
      .eq('user_id', userId)
      .single()

    if (sessionError || !session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    // Build query for messages
    let query = supabase
      .from('pitch_messages')
      .select('*, investors(name)')
      .eq('pitch_session_id', sessionId)
      .not('investor_id', 'is', null) // Only investor messages (not user messages)
      .order('timestamp', { ascending: true })

    // Filter by timestamp if provided
    if (since) {
      const sinceDate = new Date(parseInt(since))
      query = query.gte('timestamp', sinceDate.toISOString())
    }

    const { data: messages, error: messagesError } = await query

    if (messagesError) {
      console.error('[PitchMessages] Query error:', messagesError)
      return NextResponse.json({ error: 'Failed to fetch messages' }, { status: 500 })
    }

    // Transform messages to expected format
    const formattedMessages = messages?.map(msg => ({
      investorId: msg.investor_id,
      investorName: (msg.investors as any)?.name || 'Unknown Investor',
      message: msg.message,
      audioUrl: msg.audio_url,
      duration: msg.duration || 10, // Fallback duration
      timestamp: new Date(msg.timestamp).getTime(),
      type: msg.message_type || 'question'
    })) || []

    return NextResponse.json({
      messages: formattedMessages,
      phase: session.meeting_phase,
      count: formattedMessages.length
    })

  } catch (error: any) {
    console.error('[PitchMessages] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to fetch messages' },
      { status: 500 }
    )
  }
}
