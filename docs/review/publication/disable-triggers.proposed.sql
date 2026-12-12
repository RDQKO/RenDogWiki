-- Run after switching the app back to its original source. Retain the private queue for review.
BEGIN;
SET LOCAL lock_timeout = '2s';
DROP TRIGGER IF EXISTS rdwiki_images ON public.images;
DROP TRIGGER IF EXISTS rdwiki_image_versions ON public.image_versions;
DROP TRIGGER IF EXISTS rdwiki_image_variants ON public.image_variants;
DROP TRIGGER IF EXISTS rdwiki_categories ON public.categories;
DROP TRIGGER IF EXISTS rdwiki_documents ON public.documents;
DROP TRIGGER IF EXISTS rdwiki_document_contents ON public.document_contents;
UPDATE rdwiki_publish.control SET target='disabled';
COMMIT;
