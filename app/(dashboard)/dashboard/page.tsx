import { auth } from '@clerk/nextjs/server'
import { UserButton } from '@clerk/nextjs'
import Link from 'next/link'
import { createSupabaseAdminClient } from '@/lib/db/supabase'

export default async function DashboardPage() {
  const { userId } = await auth()

  if (!userId) {
    return <div>Unauthorized</div>
  }

  const supabase = createSupabaseAdminClient()

  // Get user's most recent deck
  const { data: user } = await supabase
    .from('users')
    .select('id')
    .eq('clerk_id', userId)
    .single()

  let latestDeck = null
  if (user) {
    const { data: deck } = await supabase
      .from('decks')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .single()

    latestDeck = deck
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      {/* Header */}
      <header className="border-b border-white/10">
        <div className="max-w-7xl mx-auto px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-orange-500 flex items-center justify-center text-black font-bold text-sm">
              PP
            </div>
            <span className="font-semibold text-lg">PitchPractice</span>
          </div>
          <UserButton afterSignOutUrl="/" />
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-6 py-12">
        {/* Current Deck Info */}
        {latestDeck ? (
          <div className="mb-16">
            <div className="flex items-end justify-between mb-6">
              <div>
                <p className="text-sm text-gray-500 uppercase tracking-wider mb-2">Current deck</p>
                <h1 className="text-5xl font-bold">{latestDeck.company_name || 'Unnamed Company'}</h1>
                <p className="text-gray-400 mt-2">
                  {latestDeck.num_slides} slides • {latestDeck.company_stage} stage
                </p>
              </div>
              <Link
                href="/upload-deck"
                className="px-5 py-2.5 border border-white/20 text-sm font-medium hover:border-white/40 transition-all"
              >
                Upload new deck
              </Link>
            </div>
          </div>
        ) : (
          <div className="mb-16 border border-orange-500/30 p-8">
            <h2 className="text-2xl font-semibold mb-3">No deck uploaded</h2>
            <p className="text-gray-400 mb-6 leading-relaxed">
              Upload your pitch deck to get started with voice coaching, slide analysis, and investor practice sessions.
            </p>
            <Link
              href="/upload-deck"
              className="inline-block px-6 py-3 bg-orange-500 text-black font-semibold hover:bg-orange-400 transition-all"
            >
              Upload your deck
            </Link>
          </div>
        )}

        {/* Action Cards */}
        <div className="mb-16">
          <h2 className="text-sm text-gray-500 uppercase tracking-wider mb-6">Practice modes</h2>
          <div className="grid md:grid-cols-3 gap-6">
            {/* Speech Mentor */}
            <Link href={latestDeck ? `/speech-mentor?deckId=${latestDeck.id}` : '/upload-deck'}>
              <div className="group border border-white/10 p-8 hover:border-orange-500/50 transition-all bg-[#0a0a0a] relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-orange-500/5 rounded-full blur-2xl group-hover:bg-orange-500/10 transition-all" />
                <div className="relative">
                  <h3 className="text-2xl font-semibold mb-3">Voice Coach</h3>
                  <p className="text-gray-400 mb-6 leading-relaxed">
                    1-on-1 voice coaching with Coach Marcus. Real-time feedback on every slide.
                  </p>
                  <div className="text-sm font-medium text-orange-500">
                    Start session →
                  </div>
                </div>
              </div>
            </Link>

            {/* Deck Analyzer */}
            <Link href={latestDeck ? `/deck-analyzer?deckId=${latestDeck.id}` : '/upload-deck'}>
              <div className="group border border-white/10 p-8 hover:border-blue-500/50 transition-all bg-[#0a0a0a] relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 rounded-full blur-2xl group-hover:bg-blue-500/10 transition-all" />
                <div className="relative">
                  <h3 className="text-2xl font-semibold mb-3">Deck Analyzer</h3>
                  <p className="text-gray-400 mb-6 leading-relaxed">
                    Slide-by-slide analysis trained on 1000+ funded decks. Written feedback.
                  </p>
                  <div className="text-sm font-medium text-blue-500">
                    Analyze deck →
                  </div>
                </div>
              </div>
            </Link>

            {/* Pitch Practice */}
            <Link href={latestDeck ? `/pitch?deckId=${latestDeck.id}` : '/upload-deck'}>
              <div className="group border border-white/10 p-8 hover:border-green-500/50 transition-all bg-[#0a0a0a] relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-green-500/5 rounded-full blur-2xl group-hover:bg-green-500/10 transition-all" />
                <div className="relative">
                  <h3 className="text-2xl font-semibold mb-3">Investor Practice</h3>
                  <p className="text-gray-400 mb-6 leading-relaxed">
                    Practice with AI investors who ask tough questions like real VCs.
                  </p>
                  <div className="text-sm font-medium text-green-500">
                    Start pitching →
                  </div>
                </div>
              </div>
            </Link>
          </div>
        </div>

        {/* Stats */}
        <div>
          <h2 className="text-sm text-gray-500 uppercase tracking-wider mb-6">Progress</h2>
          <div className="grid md:grid-cols-4 gap-6">
            <div className="border border-white/10 p-6">
              <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">Sessions</p>
              <p className="text-4xl font-bold">0</p>
            </div>
            <div className="border border-white/10 p-6">
              <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">Avg score</p>
              <p className="text-4xl font-bold text-gray-600">—</p>
            </div>
            <div className="border border-white/10 p-6">
              <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">Practice time</p>
              <p className="text-4xl font-bold">0<span className="text-2xl text-gray-600">m</span></p>
            </div>
            <div className="border border-white/10 p-6">
              <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">Improvement</p>
              <p className="text-4xl font-bold text-gray-600">—</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
