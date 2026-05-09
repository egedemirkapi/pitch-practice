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

    const { data: deck, error } = await supabase
      .from('decks')
      .select('*')
      .eq('id', deckId)
      .single()

    if (error || !deck) {
      return NextResponse.json({ error: 'Deck not found' }, { status: 404 })
    }

    // Generate signed URL for PDF file (bucket is private)
    if (deck.file_url) {
      const { data: signedData, error: signError } = await supabase.storage
        .from('pitch-decks')
        .createSignedUrl(deck.file_url, 3600) // 1 hour expiry
      if (signedData?.signedUrl) {
        deck.public_pdf_url = signedData.signedUrl
      } else {
        console.error('Failed to create signed URL:', signError)
        deck.public_pdf_url = null
      }
    }

    return NextResponse.json(deck)

  } catch (error: any) {
    console.error('Fetch deck error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to fetch deck' },
      { status: 500 }
    )
  }
}
