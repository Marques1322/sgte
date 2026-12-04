-- Ficha disciplinar completa: foto do militar, alterações do militar
-- (férias, cursos, missões etc.) e período (início/fim) em cada registro.

ALTER TABLE public.militares ADD COLUMN IF NOT EXISTS foto_path text;
ALTER TABLE public.militares ADD CONSTRAINT militares_foto_path_check
  CHECK (foto_path IS NULL OR foto_path LIKE unit_id::text || '/%');
COMMENT ON COLUMN public.militares.foto_path IS 'Caminho da foto no bucket privado militares-fotos, sempre dentro da pasta da unidade.';

ALTER TABLE public.ficha_disciplinar_registros DROP CONSTRAINT IF EXISTS ficha_disciplinar_registros_tipo_check;
ALTER TABLE public.ficha_disciplinar_registros ADD CONSTRAINT ficha_disciplinar_registros_tipo_check CHECK (tipo IN (
  'advertencia', 'impedimento', 'repreensao', 'detencao', 'prisao',
  'elogio', 'recompensa',
  'ferias', 'licenca', 'dispensa_medica', 'curso', 'missao', 'servico', 'movimentacao', 'promocao', 'outra'
));
ALTER TABLE public.ficha_disciplinar_registros ADD COLUMN IF NOT EXISTS data_fim date;
ALTER TABLE public.ficha_disciplinar_registros ADD CONSTRAINT ficha_registros_periodo_check
  CHECK (data_fim IS NULL OR data_fim >= data_fato);
COMMENT ON COLUMN public.ficha_disciplinar_registros.data_fato IS 'Data do fato ou início do período.';
COMMENT ON COLUMN public.ficha_disciplinar_registros.data_fim IS 'Fim do período (opcional), por exemplo término de férias, curso ou missão.';
COMMENT ON TABLE public.ficha_disciplinar_registros IS 'Histórico do militar: punições, elogios, recompensas e demais alterações.';

-- Bucket privado das fotos. Caminho: <unit_id>/<militar_id>-<timestamp>.jpg
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('militares-fotos', 'militares-fotos', false, 3145728, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY militares_fotos_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'militares-fotos' AND (storage.foldername(name))[1] = public.my_unit()::text);
CREATE POLICY militares_fotos_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'militares-fotos' AND (storage.foldername(name))[1] = public.my_unit()::text
    AND public.has_unit_role(ARRAY['administrador','chefe','operador']::public.app_role[]));
CREATE POLICY militares_fotos_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'militares-fotos' AND (storage.foldername(name))[1] = public.my_unit()::text
    AND public.has_unit_role(ARRAY['administrador','chefe','operador']::public.app_role[]))
  WITH CHECK (bucket_id = 'militares-fotos' AND (storage.foldername(name))[1] = public.my_unit()::text);
CREATE POLICY militares_fotos_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'militares-fotos' AND (storage.foldername(name))[1] = public.my_unit()::text
    AND public.has_unit_role(ARRAY['administrador','chefe','operador']::public.app_role[]));
