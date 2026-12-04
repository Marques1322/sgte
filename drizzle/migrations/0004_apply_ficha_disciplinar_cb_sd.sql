-- Reconcilia a estrutura da ficha disciplinar, inclusive se a migração pendente
-- 0003 for executada imediatamente antes desta.

CREATE TABLE IF NOT EXISTS public.militares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id uuid NOT NULL REFERENCES public.units(id),
  graduacao text NOT NULL CHECK (graduacao IN ('cb', 'sd')),
  nome_completo text NOT NULL CHECK (char_length(btrim(nome_completo)) BETWEEN 3 AND 160),
  nome_guerra text NOT NULL CHECK (char_length(btrim(nome_guerra)) BETWEEN 2 AND 60),
  numero text NOT NULL DEFAULT '' CHECK (char_length(numero) <= 20),
  identidade text NOT NULL DEFAULT '' CHECK (char_length(identidade) <= 30),
  subunidade text NOT NULL DEFAULT '' CHECK (char_length(subunidade) <= 80),
  data_praca date,
  comportamento text NOT NULL DEFAULT 'bom'
    CHECK (comportamento IN ('excepcional', 'otimo', 'bom', 'insuficiente', 'mau')),
  ativo boolean NOT NULL DEFAULT true,
  observacoes text NOT NULL DEFAULT '' CHECK (char_length(observacoes) <= 2000),
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS militares_unit_identidade_key ON public.militares(unit_id, identidade) WHERE identidade <> '';
CREATE INDEX IF NOT EXISTS militares_unit_nome ON public.militares(unit_id, nome_guerra);
COMMENT ON TABLE public.militares IS 'Cabos e soldados da unidade para a ficha disciplinar. Outras graduações não são aceitas.';
COMMENT ON COLUMN public.militares.comportamento IS 'Classificação de comportamento informada manualmente; não é recalculada automaticamente.';

CREATE TABLE IF NOT EXISTS public.ficha_disciplinar_registros (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id uuid NOT NULL REFERENCES public.units(id),
  militar_id uuid NOT NULL REFERENCES public.militares(id),
  tipo text NOT NULL CHECK (tipo IN (
    'advertencia', 'impedimento', 'repreensao', 'detencao', 'prisao', 'elogio', 'recompensa'
  )),
  data_fato date NOT NULL,
  dias integer CHECK (dias IS NULL OR dias BETWEEN 1 AND 30),
  descricao text NOT NULL CHECK (char_length(btrim(descricao)) BETWEEN 3 AND 2000),
  boletim text NOT NULL DEFAULT '' CHECK (char_length(boletim) <= 80),
  fatd_document_id uuid REFERENCES public.documents(id),
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ficha_registros_dias_check CHECK (
    (tipo IN ('impedimento', 'detencao', 'prisao') AND dias IS NOT NULL)
    OR (tipo NOT IN ('impedimento', 'detencao', 'prisao') AND dias IS NULL)
  )
);
CREATE INDEX IF NOT EXISTS ficha_registros_militar_data ON public.ficha_disciplinar_registros(militar_id, data_fato DESC);
CREATE INDEX IF NOT EXISTS ficha_registros_unit ON public.ficha_disciplinar_registros(unit_id);
COMMENT ON TABLE public.ficha_disciplinar_registros IS 'Punições, elogios e recompensas da ficha disciplinar de cabos e soldados.';
COMMENT ON COLUMN public.ficha_disciplinar_registros.dias IS 'Quantidade de dias; obrigatória apenas para impedimento, detenção e prisão.';

REVOKE ALL ON TABLE public.militares FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.ficha_disciplinar_registros FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.militares TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ficha_disciplinar_registros TO authenticated;
GRANT ALL ON TABLE public.militares TO service_role;
GRANT ALL ON TABLE public.ficha_disciplinar_registros TO service_role;
ALTER TABLE public.militares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ficha_disciplinar_registros ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'militares' AND policyname = 'militares_read') THEN
    CREATE POLICY militares_read ON public.militares FOR SELECT TO authenticated
      USING (unit_id = public.my_unit());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'militares' AND policyname = 'militares_insert') THEN
    CREATE POLICY militares_insert ON public.militares FOR INSERT TO authenticated
      WITH CHECK (unit_id = public.my_unit() AND created_by = auth.uid()
        AND public.has_unit_role(ARRAY['administrador','chefe','operador']::public.app_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'militares' AND policyname = 'militares_update') THEN
    CREATE POLICY militares_update ON public.militares FOR UPDATE TO authenticated
      USING (unit_id = public.my_unit()
        AND public.has_unit_role(ARRAY['administrador','chefe','operador']::public.app_role[]))
      WITH CHECK (unit_id = public.my_unit()
        AND public.has_unit_role(ARRAY['administrador','chefe','operador']::public.app_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'ficha_disciplinar_registros' AND policyname = 'ficha_registros_read') THEN
    CREATE POLICY ficha_registros_read ON public.ficha_disciplinar_registros FOR SELECT TO authenticated
      USING (unit_id = public.my_unit());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'ficha_disciplinar_registros' AND policyname = 'ficha_registros_insert') THEN
    CREATE POLICY ficha_registros_insert ON public.ficha_disciplinar_registros FOR INSERT TO authenticated
      WITH CHECK (unit_id = public.my_unit() AND created_by = auth.uid()
        AND public.has_unit_role(ARRAY['administrador','chefe','operador']::public.app_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'ficha_disciplinar_registros' AND policyname = 'ficha_registros_update') THEN
    CREATE POLICY ficha_registros_update ON public.ficha_disciplinar_registros FOR UPDATE TO authenticated
      USING (unit_id = public.my_unit()
        AND public.has_unit_role(ARRAY['administrador','chefe','operador']::public.app_role[]))
      WITH CHECK (unit_id = public.my_unit()
        AND public.has_unit_role(ARRAY['administrador','chefe','operador']::public.app_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'ficha_disciplinar_registros' AND policyname = 'ficha_registros_delete') THEN
    CREATE POLICY ficha_registros_delete ON public.ficha_disciplinar_registros FOR DELETE TO authenticated
      USING (unit_id = public.my_unit()
        AND public.has_unit_role(ARRAY['administrador','chefe']::public.app_role[]));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.validate_militar() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (
    NEW.id IS DISTINCT FROM OLD.id OR NEW.unit_id IS DISTINCT FROM OLD.unit_id
    OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at IS DISTINCT FROM OLD.created_at
  ) THEN
    RAISE EXCEPTION 'Não é permitido transferir o militar de unidade ou alterar o autor';
  END IF;
  NEW.nome_completo = btrim(NEW.nome_completo);
  NEW.nome_guerra = btrim(NEW.nome_guerra);
  NEW.updated_at = now();
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validate_militar() FROM PUBLIC;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'validate_militar' AND tgrelid = 'public.militares'::regclass) THEN
    CREATE TRIGGER validate_militar BEFORE INSERT OR UPDATE ON public.militares
      FOR EACH ROW EXECUTE FUNCTION public.validate_militar();
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.validate_ficha_registro() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE militar_unit uuid; fatd_type text; fatd_unit uuid;
BEGIN
  IF TG_OP = 'UPDATE' AND (
    NEW.id IS DISTINCT FROM OLD.id OR NEW.unit_id IS DISTINCT FROM OLD.unit_id
    OR NEW.militar_id IS DISTINCT FROM OLD.militar_id
    OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at IS DISTINCT FROM OLD.created_at
  ) THEN
    RAISE EXCEPTION 'Não é permitido transferir o registro para outro militar, unidade ou autor';
  END IF;
  SELECT unit_id INTO militar_unit FROM public.militares WHERE id = NEW.militar_id FOR SHARE;
  IF NOT FOUND OR militar_unit IS DISTINCT FROM NEW.unit_id THEN
    RAISE EXCEPTION 'O registro deve pertencer a um militar da mesma unidade';
  END IF;
  IF NEW.fatd_document_id IS NOT NULL THEN
    SELECT type_code, unit_id INTO fatd_type, fatd_unit FROM public.documents WHERE id = NEW.fatd_document_id FOR SHARE;
    IF NOT FOUND OR fatd_type IS DISTINCT FROM 'fatd' OR fatd_unit IS DISTINCT FROM NEW.unit_id THEN
      RAISE EXCEPTION 'A FATD vinculada deve ser da mesma unidade';
    END IF;
  END IF;
  NEW.updated_at = now();
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validate_ficha_registro() FROM PUBLIC;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'validate_ficha_registro' AND tgrelid = 'public.ficha_disciplinar_registros'::regclass) THEN
    CREATE TRIGGER validate_ficha_registro BEFORE INSERT OR UPDATE ON public.ficha_disciplinar_registros
      FOR EACH ROW EXECUTE FUNCTION public.validate_ficha_registro();
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.record_ficha_disciplinar() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE linked_document uuid;
BEGIN
  IF TG_TABLE_NAME = 'ficha_disciplinar_registros' THEN
    linked_document := CASE WHEN TG_OP = 'DELETE' THEN OLD.fatd_document_id ELSE NEW.fatd_document_id END;
  END IF;
  INSERT INTO public.audit_logs(unit_id, actor_id, document_id, action, old_data, new_data)
    VALUES (
      CASE WHEN TG_OP = 'DELETE' THEN OLD.unit_id ELSE NEW.unit_id END,
      auth.uid(), linked_document, TG_TABLE_NAME || ':' || TG_OP,
      CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END,
      CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END);
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.record_ficha_disciplinar() FROM PUBLIC;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'record_militar' AND tgrelid = 'public.militares'::regclass) THEN
    CREATE TRIGGER record_militar AFTER INSERT OR UPDATE ON public.militares
      FOR EACH ROW EXECUTE FUNCTION public.record_ficha_disciplinar();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'record_ficha_registro' AND tgrelid = 'public.ficha_disciplinar_registros'::regclass) THEN
    CREATE TRIGGER record_ficha_registro AFTER INSERT OR UPDATE OR DELETE ON public.ficha_disciplinar_registros
      FOR EACH ROW EXECUTE FUNCTION public.record_ficha_disciplinar();
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.guard_fatd_document_ficha() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (NEW.type_code IS DISTINCT FROM OLD.type_code OR NEW.unit_id IS DISTINCT FROM OLD.unit_id)
    AND EXISTS (SELECT 1 FROM public.ficha_disciplinar_registros WHERE fatd_document_id = OLD.id)
  THEN
    RAISE EXCEPTION 'FATD vinculada a ficha disciplinar não pode mudar de tipo ou unidade';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_fatd_document_ficha() FROM PUBLIC;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'guard_fatd_document_ficha' AND tgrelid = 'public.documents'::regclass) THEN
    CREATE TRIGGER guard_fatd_document_ficha BEFORE UPDATE OF type_code, unit_id ON public.documents
      FOR EACH ROW EXECUTE FUNCTION public.guard_fatd_document_ficha();
  END IF;
END $$;