import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'

export async function GET(req: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Return the API key for client-side Deepgram connection
    return NextResponse.json({
      key: process.env.DEEPGRAM_API_KEY
    })

  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to get token' },
      { status: 500 }
    )
  }
}
