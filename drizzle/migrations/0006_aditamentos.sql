-- Aditamentos ao Boletim Interno da subunidade (escala de serviço e demais partes).
-- A numeração é sequencial por unidade dentro de cada ano.

CREATE TABLE IF NOT EXISTS public.aditamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id uuid NOT NULL REFERENCES public.units(id),
  numero integer NOT NULL CHECK (numero BETWEEN 1 AND 9999),
  ano integer NOT NULL CHECK (ano BETWEEN 2000 AND 2100),
  data date NOT NULL,
  conteudo jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT aditamentos_unit_ano_numero_key UNIQUE (unit_id, ano, numero),
  CONSTRAINT aditamentos_ano_data_check CHECK (ano = extract(year FROM data)::integer)
);
CREATE INDEX IF NOT EXISTS aditamentos_unit_data ON public.aditamentos(unit_id, data DESC);
COMMENT ON TABLE public.aditamentos IS 'Aditamentos ao Boletim Interno da subunidade; o conteúdo guarda a escala de serviço e as demais partes.';

REVOKE ALL ON TABLE public.aditamentos FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.aditamentos TO authenticated;
GRANT ALL ON TABLE public.aditamentos TO service_role;
ALTER TABLE public.aditamentos ENABLE ROW LEVEL SECURITY;

CREATE POLICY aditamentos_read ON public.aditamentos FOR SELECT TO authenticated
  USING (unit_id = public.my_unit());
CREATE POLICY aditamentos_insert ON public.aditamentos FOR INSERT TO authenticated
  WITH CHECK (unit_id = public.my_unit() AND created_by = auth.uid()
    AND public.has_unit_role(ARRAY['administrador','chefe','operador']::public.app_role[]));
CREATE POLICY aditamentos_update ON public.aditamentos FOR UPDATE TO authenticated
  USING (unit_id = public.my_unit()
    AND public.has_unit_role(ARRAY['administrador','chefe','operador']::public.app_role[]))
  WITH CHECK (unit_id = public.my_unit()
    AND public.has_unit_role(ARRAY['administrador','chefe','operador']::public.app_role[]));
CREATE POLICY aditamentos_delete ON public.aditamentos FOR DELETE TO authenticated
  USING (unit_id = public.my_unit()
    AND public.has_unit_role(ARRAY['administrador','chefe']::public.app_role[]));

CREATE OR REPLACE FUNCTION public.validate_aditamento() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (
    NEW.id IS DISTINCT FROM OLD.id OR NEW.unit_id IS DISTINCT FROM OLD.unit_id
    OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at IS DISTINCT FROM OLD.created_at
  ) THEN
    RAISE EXCEPTION 'Não é permitido transferir o aditamento de unidade ou alterar o autor';
  END IF;
  NEW.ano = extract(year FROM NEW.data)::integer;
  NEW.updated_at = now();
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validate_aditamento() FROM PUBLIC;
DROP TRIGGER IF EXISTS validate_aditamento ON public.aditamentos;
CREATE TRIGGER validate_aditamento BEFORE INSERT OR UPDATE ON public.aditamentos
  FOR EACH ROW EXECUTE FUNCTION public.validate_aditamento();

-- Auditoria (mesma função usada pela ficha disciplinar; sem documento vinculado).
DROP TRIGGER IF EXISTS record_aditamento ON public.aditamentos;
CREATE TRIGGER record_aditamento AFTER INSERT OR UPDATE OR DELETE ON public.aditamentos
  FOR EACH ROW EXECUTE FUNCTION public.record_ficha_disciplinar();
