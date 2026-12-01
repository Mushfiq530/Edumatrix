-- Add rating column to courses table (used by views and frontend)
ALTER TABLE courses ADD COLUMN rating DECIMAL(3,1) DEFAULT 0.0;

-- Update existing ratings based on reviews
UPDATE courses c
SET c.rating = (
  SELECT COALESCE(ROUND(AVG(r.rating), 1), 0)
  FROM reviews r
  WHERE r.course_id = c.id
);
