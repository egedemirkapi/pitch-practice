import { NextRequest } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/db/supabase'

export async function GET(req: NextRequest) {
  try {
    const supabase = createSupabaseAdminClient()

    // Check if deck-slides bucket exists
    const { data: buckets, error: listError } = await supabase
      .storage
      .listBuckets()

    if (listError) {
      return Response.json({
        exists: false,
        error: listError.message,
        action: 'Failed to list buckets. Check Supabase connection.'
      }, { status: 500 })
    }

    const deckSlidesBucket = buckets?.find(b => b.name === 'deck-slides')

    if (!deckSlidesBucket) {
      console.log('[Storage Check] deck-slides bucket does not exist. Attempting to create...')

      // Try to create it
      const { error: createError } = await supabase
        .storage
        .createBucket('deck-slides', {
          public: true,
          fileSizeLimit: 10485760, // 10MB
          allowedMimeTypes: ['image/png', 'image/jpeg', 'image/jpg']
        })

      if (createError) {
        console.error('[Storage Check] Failed to create bucket:', createError.message)
        return Response.json({
          exists: false,
          error: createError.message,
          action: 'Please create "deck-slides" bucket manually in Supabase Storage UI:\n1. Go to Storage in Supabase dashboard\n2. Click "New Bucket"\n3. Name: deck-slides\n4. Make it Public\n5. Set size limit to 10MB'
        }, { status: 500 })
      }

      console.log('[Storage Check] ✅ Successfully created deck-slides bucket')
      return Response.json({
        exists: true,
        created: true,
        message: 'Created deck-slides bucket successfully',
        bucket: {
          name: 'deck-slides',
          public: true,
          fileSizeLimit: 10485760
        }
      })
    }

    console.log('[Storage Check] ✅ deck-slides bucket exists')
    return Response.json({
      exists: true,
      created: false,
      bucket: {
        name: deckSlidesBucket.name,
        public: deckSlidesBucket.public,
        id: deckSlidesBucket.id
      }
    })

  } catch (error: any) {
    console.error('[Storage Check] Unexpected error:', error)
    return Response.json({
      exists: false,
      error: error.message,
      action: 'An unexpected error occurred. Check server logs.'
    }, { status: 500 })
  }
}
