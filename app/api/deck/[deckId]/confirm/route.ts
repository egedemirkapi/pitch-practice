import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseAdminClient } from '@/lib/db/supabase'

export async function POST(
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

    // Mark deck as confirmed and user onboarding as complete
    const { error: deckError } = await supabase
      .from('decks')
      .update({ user_confirmed: true })
      .eq('id', deckId)

    if (deckError) {
      throw new Error('Failed to confirm deck')
    }

    // Get user
    const { data: user } = await supabase
      .from('users')
      .select('id')
      .eq('clerk_id', userId)
      .single()

    if (user) {
      await supabase
        .from('users')
        .update({ onboarding_completed: true })
        .eq('id', user.id)
    }

    return NextResponse.json({ message: 'Report confirmed successfully' })

  } catch (error: any) {
    console.error('Confirm error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to confirm report' },
      { status: 500 }
    )
  }
}
