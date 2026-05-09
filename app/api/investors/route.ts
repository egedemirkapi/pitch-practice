import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseAdminClient } from '@/lib/db/supabase'

export async function GET(req: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = createSupabaseAdminClient()

    // Get all default investor personas
    const { data: investors, error } = await supabase
      .from('investors')
      .select('*')
      .eq('is_default', true)
      .order('created_at', { ascending: true })

    if (error) {
      console.error('Fetch investors error:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ investors })

  } catch (error: any) {
    console.error('Investors API error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to fetch investors' },
      { status: 500 }
    )
  }
}
