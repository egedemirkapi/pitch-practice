# PitchPractice.ai - AI-Powered Pitch Simulation Platform

Practice your pitch with brutally honest AI investors who interrupt, challenge, and ask the tough questions real VCs ask.

## 🚀 Day 1-2 Progress: Foundation Complete!

✅ Next.js 14 project initialized with TypeScript
✅ All dependencies installed (Clerk, Supabase, Cohere, Deepgram)
✅ Complete folder structure created
✅ Database schema defined
✅ Type definitions created

## 📋 Next Steps: Complete Setup

### 1. Add Your API Keys

Open `.env.local` and replace the placeholder values with your actual API keys:

```env
# Clerk Authentication
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...

# Supabase
DATABASE_URL=postgresql://...
NEXT_PUBLIC_SUPABASE_URL=https://...supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGci...
SUPABASE_SERVICE_KEY=eyJhbGci...

# AI Services
COHERE_API_KEY=your_cohere_api_key

# Voice Services
DEEPGRAM_API_KEY=your_deepgram_api_key
NEXT_PUBLIC_DEEPGRAM_API_KEY=your_deepgram_api_key
```

### 2. Run Database Migration

1. Go to your Supabase project dashboard
2. Click on "SQL Editor" in the left sidebar
3. Click "New Query"
4. Copy the contents of `supabase/migrations/001_initial_schema.sql`
5. Paste it into the SQL editor
6. Click "Run" to execute the migration
7. Verify all tables were created successfully

### 3. Create Storage Buckets in Supabase

1. Go to "Storage" in your Supabase dashboard
2. Create these 3 buckets:
   - `pitch-decks` (for PDF files) - Make it private
   - `deck-slides` (for slide images) - Make it public
   - `audio-recordings` (for pitch audio) - Make it private

### 4. Test the Setup

Run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. You should see the landing page!

## 🏗️ Project Structure

```
pitch-practice/
├── app/                      # Next.js App Router
│   ├── (auth)/              # Authentication pages
│   ├── (onboarding)/        # Onboarding flow
│   ├── (dashboard)/         # Dashboard pages
│   │   ├── deck-analyzer/
│   │   ├── pitch/
│   │   ├── investors/
│   │   └── settings/
│   └── api/                 # API routes
│       ├── deck/
│       ├── pitch/
│       ├── voice/
│       ├── investors/
│       └── feedback/
├── components/              # React components
│   ├── landing/
│   ├── onboarding/
│   ├── dashboard/
│   ├── pitch/
│   ├── investors/
│   └── feedback/
├── lib/                     # Utilities and configs
│   ├── ai/                  # AI prompt engineering
│   ├── voice/               # Deepgram integration
│   ├── pdf/                 # PDF parsing
│   └── db/                  # Database queries
├── types/                   # TypeScript definitions
├── supabase/migrations/     # Database migrations
└── public/                  # Static assets
```

## 📅 14-Day Roadmap

### ✅ Days 1-2: Foundation (COMPLETED)
- Project setup
- Dependencies installed
- Database schema created
- Folder structure ready

### 🔜 Days 3-4: Deck Upload & Analysis (NEXT)
- Build deck upload UI
- Implement PDF parsing
- AI deck analysis with Cohere
- Business report generation

### Days 5: Dashboard & Investor Setup
- Dashboard UI
- Seed investor personas
- Investor selection interface

### Days 6-7: Pitch Interface
- Slide viewer
- Investor panel
- Transcript display

### Days 8-9: AI Integration
- Context builder
- Investor prompts
- Cohere integration
- Interrupt detection

### Days 10-11: Voice Integration
- Deepgram TTS (investors speak)
- Deepgram STT (founder speaks)
- Audio playback

### Day 12: Feedback System
- Post-pitch analysis
- Feedback report generation
- Scores and recommendations

### Day 13: Polish & Optimization
- Bug fixes
- UI improvements
- Cost optimization

### Day 14: Launch Prep
- Landing page
- Demo video
- Deploy to Vercel

## 🎯 Key Features to Build

1. **Deck Upload & Analysis** - AI extracts company info from pitch decks
2. **AI Investor Panel** - 5 unique investors with distinct personalities
3. **Pitch Simulation** - Real-time conversation with voice
4. **Brutal Feedback** - Honest analysis of pitch performance

## 📚 Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **Auth**: Clerk
- **Database**: Supabase (PostgreSQL)
- **AI**: Cohere (Command-R+)
- **Voice**: Deepgram (TTS + STT)
- **PDF**: pdf-lib, pdfjs-dist
- **Animations**: Framer Motion

## 💡 Development Tips

1. **Start the dev server**: `npm run dev`
2. **Test incrementally**: Make sure each feature works before moving on
3. **Use Claude Code**: Ask for help when stuck
4. **Check the plan**: Refer to `.claude/plans/scalable-sauteeing-sun.md` for detailed architecture
5. **Focus on AI quality**: Spend extra time on prompts - this is what makes it special

## 🔗 Useful Commands

```bash
# Development server
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Run linter
npm run lint

# Install a new package
npm install <package-name>
```

## 🐛 Troubleshooting

### "Module not found" errors
- Run `npm install` to ensure all dependencies are installed

### Environment variable errors
- Make sure all API keys are added to `.env.local`
- Restart the dev server after adding env vars

### Database connection errors
- Verify Supabase credentials in `.env.local`
- Check that database migration ran successfully

### Build errors
- Run `npm run build` to see detailed error messages
- Check TypeScript errors with `npm run lint`

## 📖 Next Steps After Setup

Once you've completed the setup steps above:

1. ✅ Verify the dev server runs (`npm run dev`)
2. ✅ Check that you can access http://localhost:3000
3. ✅ Verify database tables exist in Supabase
4. ✅ Confirm storage buckets are created
5. 🚀 Ready to start building Day 3-4 features!

## 🎬 Demo Video Strategy

When you're ready to launch:
- Record yourself uploading a deck
- Show the AI analysis
- Demonstrate a live pitch with brutal AI investors
- Show the feedback report
- Keep it under 90 seconds
- Add captions for key moments

## 🚀 Let's Build This!

You have 14 days to create something incredible. The foundation is set. Now it's time to bring the AI investors to life and create a pitch simulation that feels brutally real.

Remember: The goal isn't perfection. It's a working demo that shows the vision and gets people excited.

**Let's make this go viral!** 🔥

---

Built by Ege, 15-year-old entrepreneur from Istanbul.
