import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@deepgram/sdk'

const deepgram = createClient(process.env.DEEPGRAM_API_KEY!)

export async function POST(req: NextRequest) {
  try {
    const { text, voice } = await req.json()

    if (!text) {
      return NextResponse.json({ error: 'Text is required' }, { status: 400 })
    }

    // Deepgram TTS - using aura-asteria-en (warm, conversational female voice)
    // For Coach Marcus, we'll use aura-angus-en (authoritative male voice)
    const selectedVoice = voice || 'aura-angus-en'

    // 10s timeout to prevent hanging
    const ttsPromise = (async () => {
      const response = await deepgram.speak.request(
        { text },
        {
          model: selectedVoice,
          encoding: 'linear16',
          container: 'wav',
        }
      )

      const stream = await response.getStream()
      if (!stream) {
        throw new Error('No audio stream received')
      }

      const chunks: Uint8Array[] = []
      const reader = stream.getReader()
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (value) chunks.push(value)
      }

      return Buffer.concat(chunks)
    })()

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('TTS timeout after 10s')), 10000)
    )

    const audioBuffer = await Promise.race([ttsPromise, timeoutPromise])

    // Return audio as response
    return new NextResponse(audioBuffer, {
      headers: {
        'Content-Type': 'audio/wav',
        'Content-Length': audioBuffer.length.toString(),
      },
    })

  } catch (error: any) {
    console.error('Deepgram TTS error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to synthesize speech' },
      { status: 500 }
    )
  }
}
