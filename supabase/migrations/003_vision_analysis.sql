-- Add vision analysis columns to deck_slides table
-- This enables multimodal analysis of slide images for design quality and visual feedback

ALTER TABLE deck_slides ADD COLUMN IF NOT EXISTS vision_analysis JSONB;
ALTER TABLE deck_slides ADD COLUMN IF NOT EXISTS image_suggestions JSONB;
ALTER TABLE deck_slides ADD COLUMN IF NOT EXISTS fact_checks JSONB;
ALTER TABLE deck_slides ADD COLUMN IF NOT EXISTS vision_analyzed_at TIMESTAMP WITH TIME ZONE;

-- Add index for querying analyzed slides efficiently
CREATE INDEX IF NOT EXISTS idx_deck_slides_vision_analyzed
ON deck_slides(deck_id, vision_analyzed_at);

-- Add index for fact-checked slides
CREATE INDEX IF NOT EXISTS idx_deck_slides_fact_checked
ON deck_slides(deck_id)
WHERE fact_checks IS NOT NULL;

-- Add comments for documentation
COMMENT ON COLUMN deck_slides.vision_analysis IS 'Multimodal vision analysis of slide image (visual hierarchy, readability, chart quality)';
COMMENT ON COLUMN deck_slides.image_suggestions IS 'Unsplash API image suggestions (only when slide has no/poor images)';
COMMENT ON COLUMN deck_slides.fact_checks IS 'Web search fact-checking results for metrics and claims';
COMMENT ON COLUMN deck_slides.vision_analyzed_at IS 'Timestamp when vision analysis was last run (for caching)';
