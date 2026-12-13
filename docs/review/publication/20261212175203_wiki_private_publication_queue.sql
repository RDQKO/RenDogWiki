-- REVIEW ONLY. Apply once, in a transaction, as the server's owner role.
-- No S3 access in triggers. Separate Preview and Production databases are required.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';
CREATE SCHEMA rdwiki_publish;
REVOKE ALL ON SCHEMA rdwiki_publish FROM PUBLIC;
CREATE TABLE rdwiki_publish.control (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  bucket text,
  wiki_enabled boolean NOT NULL DEFAULT false,
  CHECK (target = 'disabled' OR (bucket IS NOT NULL AND length(bucket) BETWEEN 3 AND 63)),
  target text NOT NULL DEFAULT 'disabled' CHECK (target IN ('disabled','preview','production'))
);
INSERT INTO rdwiki_publish.control DEFAULT VALUES;
CREATE TABLE rdwiki_publish.jobs (
  kind text NOT NULL CHECK (kind IN ('images','catalog','document')),
  part integer NOT NULL CHECK (
    (kind = 'images' AND part BETWEEN 0 AND 7) OR
    (kind = 'catalog' AND part = 0) OR
    (kind = 'document' AND part > 0)
  ),
  version bigint NOT NULL DEFAULT 1,
  published bigint NOT NULL DEFAULT 0,
  digest text,
  changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  published_at timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  retry_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(kind,part)
);
CREATE INDEX jobs_pending_idx ON rdwiki_publish.jobs(retry_at, changed_at)
  WHERE published <> version;
ALTER TABLE rdwiki_publish.jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE rdwiki_publish.control ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA rdwiki_publish FROM PUBLIC;

-- The writer and the index change commit together. Superseded writes collapse into one row.
CREATE FUNCTION rdwiki_publish.mark(p_kind text, p_part int) RETURNS void
LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  INSERT INTO rdwiki_publish.jobs AS j(kind,part) VALUES (p_kind,p_part)
  ON CONFLICT(kind,part) DO UPDATE SET version = j.version + 1,
    attempts = 0, retry_at = now(), changed_at = clock_timestamp();
$$;

CREATE FUNCTION rdwiki_publish.capture() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  item int;
BEGIN
  IF TG_TABLE_NAME IN ('images','image_versions','image_variants') THEN
    IF TG_TABLE_NAME = 'images' THEN
      item := CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END;
    ELSE
      item := CASE WHEN TG_OP = 'DELETE' THEN OLD.image_id ELSE NEW.image_id END;
      IF TG_OP = 'UPDATE' AND OLD.image_id <> NEW.image_id THEN
        PERFORM rdwiki_publish.mark('images', OLD.image_id % 8);
      END IF;
    END IF;
    PERFORM rdwiki_publish.mark('images', item % 8);
  ELSIF TG_TABLE_NAME = 'categories' THEN
    PERFORM rdwiki_publish.mark('catalog',0);
  ELSIF TG_TABLE_NAME = 'documents' THEN
    -- Category management rewrites is_featured for a whole folder. It is not a body field.
    IF TG_OP = 'UPDATE' THEN
      IF (OLD.id,OLD.title,OLD.path,OLD.icon,OLD.tags,OLD.created_at,OLD.updated_at,OLD.special,OLD."order")
          IS NOT DISTINCT FROM
         (NEW.id,NEW.title,NEW.path,NEW.icon,NEW.tags,NEW.created_at,NEW.updated_at,NEW.special,NEW."order") THEN
        IF OLD.is_featured IS DISTINCT FROM NEW.is_featured THEN
          PERFORM rdwiki_publish.mark('catalog',0);
        END IF;
        RETURN NULL;
      END IF;
      IF OLD.id <> NEW.id THEN
        PERFORM rdwiki_publish.mark('document', OLD.id);
      END IF;
    END IF;
    item := CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END;
    PERFORM rdwiki_publish.mark('catalog',0);
    PERFORM rdwiki_publish.mark('document', item);
  ELSIF TG_TABLE_NAME = 'document_contents' THEN
    item := CASE WHEN TG_OP = 'DELETE' THEN OLD.document_id ELSE NEW.document_id END;
    IF TG_OP = 'UPDATE' AND OLD.document_id <> NEW.document_id THEN
      PERFORM rdwiki_publish.mark('document', OLD.document_id);
    END IF;
    PERFORM rdwiki_publish.mark('document', item);
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA rdwiki_publish FROM PUBLIC;
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON SCHEMA rdwiki_publish FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA rdwiki_publish FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA rdwiki_publish FROM %I', r);
    END IF;
  END LOOP;
END $$;

-- A plain upload has no replacement record. First assignment inserts a version.
CREATE TRIGGER rdwiki_images AFTER UPDATE OF s3_key,url OR DELETE ON public.images
  FOR EACH ROW EXECUTE FUNCTION rdwiki_publish.capture();
CREATE TRIGGER rdwiki_image_versions AFTER INSERT OR UPDATE OR DELETE ON public.image_versions
  FOR EACH ROW EXECUTE FUNCTION rdwiki_publish.capture();
CREATE TRIGGER rdwiki_image_variants AFTER INSERT OR UPDATE OR DELETE ON public.image_variants
  FOR EACH ROW EXECUTE FUNCTION rdwiki_publish.capture();
CREATE TRIGGER rdwiki_categories AFTER INSERT OR UPDATE OR DELETE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION rdwiki_publish.capture();
CREATE TRIGGER rdwiki_documents AFTER INSERT OR UPDATE OR DELETE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION rdwiki_publish.capture();
CREATE TRIGGER rdwiki_document_contents AFTER INSERT OR UPDATE OR DELETE ON public.document_contents
  FOR EACH ROW EXECUTE FUNCTION rdwiki_publish.capture();

INSERT INTO rdwiki_publish.jobs(kind,part) SELECT 'images', n FROM generate_series(0,7) AS n;
INSERT INTO rdwiki_publish.jobs(kind,part) VALUES ('catalog',0);
INSERT INTO rdwiki_publish.jobs(kind,part) SELECT 'document', id FROM public.documents;
COMMIT;
