-- Storage policies for pitch-decks bucket
-- Run this in Supabase SQL Editor after creating the buckets

-- Allow authenticated users to upload to their own folder
CREATE POLICY "Users can upload their own decks"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'pitch-decks' AND (storage.foldername(name))[1] = auth.uid()::text);

-- Allow authenticated users to read their own decks
CREATE POLICY "Users can read their own decks"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'pitch-decks' AND (storage.foldername(name))[1] = auth.uid()::text);

-- Allow service role (admin) to do everything
CREATE POLICY "Service role can do everything"
ON storage.objects FOR ALL
TO service_role
USING (bucket_id = 'pitch-decks');

-- For deck-slides bucket (public)
CREATE POLICY "Anyone can view slides"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'deck-slides');

CREATE POLICY "Authenticated users can upload slides"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'deck-slides');

-- For audio-recordings bucket (private)
CREATE POLICY "Users can upload their own recordings"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'audio-recordings' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users can read their own recordings"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'audio-recordings' AND (storage.foldername(name))[1] = auth.uid()::text);
