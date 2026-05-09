import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseAdminClient } from '@/lib/db/supabase'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ deckId: string }> }
) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { deckId } = await params
    const supabase = createSupabaseAdminClient()

    // Get slides
    const { data: slides, error } = await supabase
      .from('deck_slides')
      .select('*')
      .eq('deck_id', deckId)
      .order('slide_number', { ascending: true })

    if (error || !slides) {
      return NextResponse.json({ error: 'Slides not found' }, { status: 404 })
    }

    return NextResponse.json({ slides })

  } catch (error: any) {
    console.error('Fetch slides error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to fetch slides' },
      { status: 500 }
    )
  }
}
