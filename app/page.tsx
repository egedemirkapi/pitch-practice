'use client'

import { SignedIn, SignedOut, SignInButton, UserButton } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

export default function LandingPage() {
  const router = useRouter()
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 })
  const [scrollY, setScrollY] = useState(0)

  useEffect(() => {
    const handleMouse = (e: MouseEvent) => {
      setMousePos({ x: e.clientX, y: e.clientY })
    }
    const handleScroll = () => {
      setScrollY(window.scrollY)
    }
    window.addEventListener('mousemove', handleMouse)
    window.addEventListener('scroll', handleScroll)
    return () => {
      window.removeEventListener('mousemove', handleMouse)
      window.removeEventListener('scroll', handleScroll)
    }
  }, [])

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white overflow-x-hidden">
      {/* Animated background elements */}
      <div className="fixed inset-0 pointer-events-none">
        <div
          className="absolute w-96 h-96 bg-orange-500/10 rounded-full blur-3xl"
          style={{
            left: `${mousePos.x - 192}px`,
            top: `${mousePos.y - 192}px`,
            transition: 'all 0.3s ease-out'
          }}
        />
        <div
          className="absolute w-[500px] h-[500px] bg-blue-600/5 rounded-full blur-3xl"
          style={{
            right: '10%',
            top: `${100 + scrollY * 0.5}px`,
          }}
        />
      </div>

      {/* Header */}
      <header className="relative z-10 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-orange-500 flex items-center justify-center text-black font-bold text-sm">
              PP
            </div>
            <span className="font-semibold text-lg">PitchPractice</span>
          </div>
          <div className="flex items-center gap-6">
            <SignedOut>
              <SignInButton mode="modal">
                <button className="text-sm text-gray-400 hover:text-white transition-colors">
                  Sign in
                </button>
              </SignInButton>
              <SignInButton mode="modal">
                <button className="text-sm px-5 py-2.5 bg-orange-500 text-black font-medium hover:bg-orange-400 transition-all">
                  Get started
                </button>
              </SignInButton>
            </SignedOut>
            <SignedIn>
              <button
                onClick={() => router.push('/dashboard')}
                className="text-sm text-gray-400 hover:text-white transition-colors"
              >
                Dashboard
              </button>
              <UserButton />
            </SignedIn>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative z-10 pt-32 pb-20 px-6">
        <div className="max-w-5xl mx-auto">
          <div
            className="inline-block mb-6 px-4 py-2 border border-orange-500/30 text-orange-500 text-xs font-medium uppercase tracking-wider"
            style={{
              transform: `translateY(${Math.max(0, 20 - scrollY * 0.1)}px)`,
              opacity: Math.max(0, 1 - scrollY * 0.002)
            }}
          >
            Voice AI Pitch Coach
          </div>

          <h1
            className="text-7xl md:text-8xl font-bold mb-8 leading-[0.9] tracking-tight"
            style={{
              transform: `translateY(${scrollY * 0.15}px)`,
            }}
          >
            Practice your pitch.
            <br />
            <span className="text-gray-500">Before it matters.</span>
          </h1>

          <p
            className="text-xl text-gray-400 max-w-2xl mb-12 leading-relaxed"
            style={{
              transform: `translateY(${scrollY * 0.2}px)`,
            }}
          >
            Upload your deck. Get real-time voice feedback from an AI coach who knows your business. Fix what doesn't work before you pitch to investors.
          </p>

          <div className="flex items-center gap-4">
            <SignedOut>
              <SignInButton mode="modal">
                <button className="px-8 py-4 bg-orange-500 text-black font-semibold hover:bg-orange-400 transition-all text-lg">
                  Start practicing
                </button>
              </SignInButton>
            </SignedOut>
            <SignedIn>
              <button
                onClick={() => router.push('/dashboard')}
                className="px-8 py-4 bg-orange-500 text-black font-semibold hover:bg-orange-400 transition-all text-lg"
              >
                Go to dashboard
              </button>
            </SignedIn>
            <div className="text-sm text-gray-500">
              <span className="text-white font-medium">Voice-first.</span> No forms, no scripts.
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="relative z-10 py-32 px-6">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-12">
            How it works
          </h2>

          <div className="grid md:grid-cols-2 gap-px bg-white/10">
            {[
              {
                num: '01',
                title: 'Upload your deck',
                desc: 'PDF upload. We analyze your business model, extract slides, and prep coaching context.',
                color: 'orange'
              },
              {
                num: '02',
                title: 'Voice session begins',
                desc: 'Coach Marcus introduces each slide, teaches fundamentals, asks questions, evaluates your pitch.',
                color: 'blue'
              },
              {
                num: '03',
                title: 'Real-time feedback',
                desc: 'Mic stays on. You speak naturally. Coach interrupts when you are wrong, guides you to fix it.',
                color: 'green'
              },
              {
                num: '04',
                title: 'Quiz to lock it in',
                desc: 'After all slides, test your knowledge with a multiple-choice quiz based on your deck.',
                color: 'purple'
              }
            ].map((item, idx) => (
              <div
                key={idx}
                className="bg-[#0a0a0a] p-10 border border-white/10 hover:border-white/20 transition-all group"
                style={{
                  transform: `translateY(${Math.max(0, (idx * 20) - scrollY * 0.05)}px)`,
                }}
              >
                <div className="text-5xl font-bold text-gray-800 mb-4 group-hover:text-gray-700 transition-colors">
                  {item.num}
                </div>
                <h3 className="text-2xl font-semibold mb-3">{item.title}</h3>
                <p className="text-gray-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* What makes it different */}
      <section className="relative z-10 py-32 px-6 border-t border-white/10">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-4xl font-bold mb-16">
            Not another pitch deck tool
          </h2>

          <div className="space-y-8">
            {[
              {
                title: 'Real conversation',
                desc: 'No transcripts to review. No buttons between turns. Mic stays on. You speak like you are in front of a VC.'
              },
              {
                title: 'Interrupts when needed',
                desc: 'If you are saying something off-brand or missing the point, Coach Marcus stops you mid-sentence and corrects it.'
              },
              {
                title: 'Knows your business',
                desc: 'Reads your deck, understands your metrics, revenue model, and stage. Coaching is specific to your company.'
              },
              {
                title: 'Structured flow',
                desc: 'Intro → Question → Practice → Feedback → Retry until perfect. Then advances to next slide.'
              }
            ].map((item, idx) => (
              <div
                key={idx}
                className="pb-8 border-b border-white/10 last:border-0"
              >
                <h3 className="text-xl font-semibold mb-2 text-orange-500">{item.title}</h3>
                <p className="text-gray-400 leading-relaxed text-lg">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative z-10 py-32 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-5xl font-bold mb-6">
            Ready to practice?
          </h2>
          <p className="text-xl text-gray-400 mb-12">
            Start your first voice coaching session in under 2 minutes.
          </p>
          <SignedOut>
            <SignInButton mode="modal">
              <button className="px-10 py-5 bg-orange-500 text-black font-semibold hover:bg-orange-400 transition-all text-xl">
                Get started free
              </button>
            </SignInButton>
          </SignedOut>
          <SignedIn>
            <button
              onClick={() => router.push('/dashboard')}
              className="px-10 py-5 bg-orange-500 text-black font-semibold hover:bg-orange-400 transition-all text-xl"
            >
              Go to dashboard
            </button>
          </SignedIn>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/10 py-12 px-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between text-sm text-gray-500">
          <div>
            Built for founders preparing investor pitches.
          </div>
          <div className="flex items-center gap-6">
            <span>Deepgram STT/TTS</span>
            <span>•</span>
            <span>Cohere AI</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
