import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseAdminClient } from '@/lib/db/supabase'

// WebSocket upgrade handler for real-time pitch meeting
// This endpoint manages bidirectional communication between the browser and our meeting orchestrator

interface WebSocketMessage {
  type: 'audio' | 'control' | 'transcript'
  data: any
  sessionId?: string
  timestamp: number
}

export async function GET(req: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Get session ID from query params
    const { searchParams } = new URL(req.url)
    const sessionId = searchParams.get('sessionId')

    if (!sessionId) {
      return NextResponse.json({ error: 'Session ID required' }, { status: 400 })
    }

    // Verify session exists and belongs to user
    const supabase = createSupabaseAdminClient()
    const { data: session, error: sessionError } = await supabase
      .from('pitch_sessions')
      .select('*')
      .eq('id', sessionId)
      .eq('user_id', userId)
      .single()

    if (sessionError || !session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    // Note: Next.js App Router doesn't natively support WebSocket upgrades
    // We'll use a different approach: Server-Sent Events (SSE) for server->client
    // and regular POST requests for client->server messages
    // Or we can use a dedicated WebSocket server on a different port

    // For now, return connection info
    return NextResponse.json({
      message: 'WebSocket endpoint ready',
      sessionId,
      userId,
      // Connection details for client
      wsUrl: process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:3001',
      usePolling: !process.env.NEXT_PUBLIC_WS_URL
    })

  } catch (error: any) {
    console.error('[PitchMeeting] Connection error:', error)
    return NextResponse.json(
      { error: error.message || 'Connection failed' },
      { status: 500 }
    )
  }
}

// Handle incoming messages from client (alternative to WebSocket)
export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const { sessionId, type, data } = body

    if (!sessionId) {
      return NextResponse.json({ error: 'Session ID required' }, { status: 400 })
    }

    // Verify session
    const supabase = createSupabaseAdminClient()
    const { data: session, error: sessionError } = await supabase
      .from('pitch_sessions')
      .select('*')
      .eq('id', sessionId)
      .eq('user_id', userId)
      .single()

    if (sessionError || !session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    console.log(`[PitchMeeting] Received ${type} message for session ${sessionId}`)

    // Route message based on type
    switch (type) {
      case 'start_meeting':
        // Initialize meeting orchestrator
        return await handleStartMeeting(sessionId, userId, data)

      case 'audio_chunk':
        // Process audio for STT
        return await handleAudioChunk(sessionId, data)

      case 'transcript':
        // Process user transcript
        return await handleTranscript(sessionId, data)

      case 'slide_change':
        // Update current slide
        return await handleSlideChange(sessionId, data)

      case 'pitched':
        // Transition to deliberation phase
        return await handlePitched(sessionId)

      case 'end_meeting':
        // Clean up and finalize
        return await handleEndMeeting(sessionId)

      default:
        return NextResponse.json({ error: 'Unknown message type' }, { status: 400 })
    }

  } catch (error: any) {
    console.error('[PitchMeeting] Message handling error:', error)
    return NextResponse.json(
      { error: error.message || 'Message handling failed' },
      { status: 500 }
    )
  }
}

// Handler functions (to be implemented)
async function handleStartMeeting(sessionId: string, userId: string, data: any) {
  // TODO: Initialize meeting orchestrator
  // TODO: Select investors based on settings
  // TODO: Start pre-meeting phase
  console.log('[PitchMeeting] Starting meeting:', sessionId)

  return NextResponse.json({
    success: true,
    phase: 'pre_meeting',
    message: 'Meeting initialized'
  })
}

async function handleAudioChunk(sessionId: string, data: any) {
  // TODO: Forward to Deepgram STT
  console.log('[PitchMeeting] Processing audio chunk')

  return NextResponse.json({
    success: true
  })
}

async function handleTranscript(sessionId: string, data: any) {
  // TODO: Pass to meeting orchestrator
  // TODO: Trigger investor thinking
  console.log('[PitchMeeting] Processing transcript:', data.text?.substring(0, 50))

  return NextResponse.json({
    success: true,
    // Return investor responses if any
    responses: []
  })
}

async function handleSlideChange(sessionId: string, data: any) {
  // TODO: Update orchestrator state
  console.log('[PitchMeeting] Slide changed to:', data.slideNumber)

  return NextResponse.json({
    success: true,
    slideNumber: data.slideNumber
  })
}

async function handlePitched(sessionId: string) {
  // TODO: Transition to deliberation phase
  console.log('[PitchMeeting] Pitch completed, starting deliberation')

  return NextResponse.json({
    success: true,
    phase: 'deliberation'
  })
}

async function handleEndMeeting(sessionId: string) {
  // TODO: Finalize session
  // TODO: Generate analytics
  console.log('[PitchMeeting] Ending meeting')

  return NextResponse.json({
    success: true,
    message: 'Meeting ended'
  })
}
