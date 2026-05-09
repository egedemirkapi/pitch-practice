import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseAdminClient } from '@/lib/db/supabase'

export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const formData = await req.formData()
    const file = formData.get('file') as File

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    const supabase = createSupabaseAdminClient()

    // Create or get user in database
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id')
      .eq('clerk_id', userId)
      .single()

    let dbUserId: string

    if (userError || !user) {
      // Create user
      const { data: newUser, error: createError } = await supabase
        .from('users')
        .insert({
          clerk_id: userId,
          email: formData.get('email')?.toString() || '',
        })
        .select('id')
        .single()

      if (createError || !newUser) {
        throw new Error('Failed to create user')
      }

      dbUserId = newUser.id
    } else {
      dbUserId = user.id
    }

    // Upload PDF to Supabase Storage
    const fileName = `${userId}/${Date.now()}-${file.name}`
    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('pitch-decks')
      .upload(fileName, buffer, {
        contentType: 'application/pdf',
        upsert: false,
      })

    if (uploadError) {
      console.error('Supabase storage error:', uploadError)
      throw new Error(`Failed to upload file to storage: ${uploadError.message}`)
    }

    // Get public URL
    const { data: { publicUrl } } = supabase.storage
      .from('pitch-decks')
      .getPublicUrl(fileName)

    // Create deck record in database - store BOTH public URL and storage path
    const { data: deck, error: deckError } = await supabase
      .from('decks')
      .insert({
        user_id: dbUserId,
        file_url: fileName, // Store the storage path for downloading
        file_name: file.name,
        file_size: file.size,
        analysis_complete: false,
      })
      .select('id')
      .single()

    if (deckError || !deck) {
      throw new Error('Failed to create deck record')
    }

    // Update user's upload status
    await supabase
      .from('users')
      .update({ has_uploaded_deck: true })
      .eq('id', dbUserId)

    return NextResponse.json({
      deckId: deck.id,
      message: 'Deck uploaded successfully',
    })

  } catch (error: any) {
    console.error('Upload error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to upload deck' },
      { status: 500 }
    )
  }
}
