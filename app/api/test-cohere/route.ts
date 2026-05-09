import { NextRequest, NextResponse } from 'next/server'
import { CohereClient } from 'cohere-ai'

const cohere = new CohereClient({
  token: process.env.COHERE_API_KEY!,
})

export async function GET(req: NextRequest) {
  try {
    console.log('Testing Cohere API...')

    const response = await cohere.chat({
      model: 'command-r-plus-08-2024',
      message: 'Say hello and return JSON with a "greeting" field',
      temperature: 0.7,
      responseFormat: { type: 'json_object' },
    })

    const responseText = (response as any).message?.content?.[0]?.text || response.text

    console.log('Cohere response:', responseText)

    return NextResponse.json({
      success: true,
      response: responseText,
      parsed: JSON.parse(responseText)
    })

  } catch (error: any) {
    console.error('Test error:', error)
    return NextResponse.json({
      success: false,
      error: error.message,
      details: JSON.stringify(error, null, 2)
    }, { status: 500 })
  }
}
