-- Pernoite diário da 1ª Cia: quem pernoita em serviço, outros destinos e punidos.
-- Um pernoite por unidade e por dia; o conteúdo vem da escala do aditamento e pode ser ajustado.

CREATE TABLE IF NOT EXISTS public.pernoites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id uuid NOT NULL REFERENCES public.units(id),
  data date NOT NULL,
  conteudo jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pernoites_unit_data_key UNIQUE (unit_id, data)
);
CREATE INDEX IF NOT EXISTS pernoites_unit_data ON public.pernoites(unit_id, data DESC);
COMMENT ON TABLE public.pernoites IS 'Pernoite diário da subunidade, montado a partir da escala de serviço do aditamento.';

REVOKE ALL ON TABLE public.pernoites FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pernoites TO authenticated;
GRANT ALL ON TABLE public.pernoites TO service_role;
ALTER TABLE public.pernoites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pernoites_read ON public.pernoites;
CREATE POLICY pernoites_read ON public.pernoites FOR SELECT TO authenticated
  USING (unit_id = public.my_unit());
DROP POLICY IF EXISTS pernoites_insert ON public.pernoites;
CREATE POLICY pernoites_insert ON public.pernoites FOR INSERT TO authenticated
  WITH CHECK (unit_id = public.my_unit() AND created_by = auth.uid()
    AND public.has_unit_role(ARRAY['administrador','chefe','operador']::public.app_role[]));
DROP POLICY IF EXISTS pernoites_update ON public.pernoites;
CREATE POLICY pernoites_update ON public.pernoites FOR UPDATE TO authenticated
  USING (unit_id = public.my_unit()
    AND public.has_unit_role(ARRAY['administrador','chefe','operador']::public.app_role[]))
  WITH CHECK (unit_id = public.my_unit()
    AND public.has_unit_role(ARRAY['administrador','chefe','operador']::public.app_role[]));
DROP POLICY IF EXISTS pernoites_delete ON public.pernoites;
CREATE POLICY pernoites_delete ON public.pernoites FOR DELETE TO authenticated
  USING (unit_id = public.my_unit()
    AND public.has_unit_role(ARRAY['administrador','chefe']::public.app_role[]));

CREATE OR REPLACE FUNCTION public.validate_pernoite() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (
    NEW.id IS DISTINCT FROM OLD.id OR NEW.unit_id IS DISTINCT FROM OLD.unit_id
    OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at IS DISTINCT FROM OLD.created_at
  ) THEN
    RAISE EXCEPTION 'Não é permitido transferir o pernoite de unidade ou alterar o autor';
  END IF;
  NEW.updated_at = now();
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validate_pernoite() FROM PUBLIC;
DROP TRIGGER IF EXISTS validate_pernoite ON public.pernoites;
CREATE TRIGGER validate_pernoite BEFORE INSERT OR UPDATE ON public.pernoites
  FOR EACH ROW EXECUTE FUNCTION public.validate_pernoite();

DROP TRIGGER IF EXISTS record_pernoite ON public.pernoites;
CREATE TRIGGER record_pernoite AFTER INSERT OR UPDATE OR DELETE ON public.pernoites
  FOR EACH ROW EXECUTE FUNCTION public.record_ficha_disciplinar();
