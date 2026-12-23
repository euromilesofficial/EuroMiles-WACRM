-- Refresh curated chat model catalog for OpenAI (GPT-6 series) and Gemini
-- (Gemini 4 Hydrogen, Neon, Argon, Carbon + latest transitional 3.8 Flash).

delete from public.ai_models m
using public.ai_providers p
where m.provider_id = p.id
  and p.kind = 'openai'
  and m.model_id not in (
    'gpt-6-luna', 'gpt-5.6-luna', 'gpt-6.1-terra',
    'gpt-6.2-sol', 'gpt-5.6-sol', 'gpt-6.2-astra'
  );

delete from public.ai_models m
using public.ai_providers p
where m.provider_id = p.id
  and p.kind = 'gemini'
  and m.model_id not in (
    'gemini-4-hydrogen', 'gemini-3.8-flash',
    'gemini-4-neon', 'gemini-4-argon', 'gemini-4-carbon'
  );

insert into public.ai_models
  (provider_id, model_id, display_name, enabled, is_default, sort_order,
   input_cost_per_1k, output_cost_per_1k)
select p.id, catalog.model_id, catalog.display_name, true, catalog.is_default,
  catalog.sort_order, catalog.input_cost, catalog.output_cost
from public.ai_providers p
cross join (values
  ('gpt-6-luna', 'GPT-6 Luna · Budget', true, 0, 0.000100, 0.000500),
  ('gpt-5.6-luna', 'GPT-5.6 Luna · Budget', false, 10, 0.000200, 0.001200),
  ('gpt-6.1-terra', 'GPT-6.1 Terra · Balanced', false, 20, 0.001000, 0.005000),
  ('gpt-6.2-sol', 'GPT-6.2 Sol · Balanced', false, 30, 0.002000, 0.010000),
  ('gpt-5.6-sol', 'GPT-5.6 Sol · Premium', false, 40, 0.004000, 0.020000),
  ('gpt-6.2-astra', 'GPT-6.2 Astra · Premium', false, 50, 0.008000, 0.040000)
) as catalog(model_id, display_name, is_default, sort_order, input_cost, output_cost)
where p.kind = 'openai'
on conflict (provider_id, model_id) do update set
  display_name = excluded.display_name,
  enabled = true,
  is_default = excluded.is_default,
  sort_order = excluded.sort_order,
  input_cost_per_1k = excluded.input_cost_per_1k,
  output_cost_per_1k = excluded.output_cost_per_1k;

insert into public.ai_models
  (provider_id, model_id, display_name, enabled, is_default, sort_order,
   input_cost_per_1k, output_cost_per_1k)
select p.id, catalog.model_id, catalog.display_name, true, catalog.is_default,
  catalog.sort_order, catalog.input_cost, catalog.output_cost
from public.ai_providers p
cross join (values
  ('gemini-4-hydrogen', 'Gemini 4 Hydrogen · Budget', true, 0, 0.001500, 0.007500),
  ('gemini-3.8-flash', 'Gemini 3.8 Flash · Budget', false, 10, 0.000750, 0.003750),
  ('gemini-4-neon', 'Gemini 4 Neon · Balanced', false, 20, 0.003000, 0.015000),
  ('gemini-4-argon', 'Gemini 4 Argon · Balanced', false, 30, 0.002000, 0.010000),
  ('gemini-4-carbon', 'Gemini 4 Carbon · Premium', false, 40, 0.004000, 0.020000)
) as catalog(model_id, display_name, is_default, sort_order, input_cost, output_cost)
where p.kind = 'gemini'
on conflict (provider_id, model_id) do update set
  display_name = excluded.display_name,
  enabled = true,
  is_default = excluded.is_default,
  sort_order = excluded.sort_order,
  input_cost_per_1k = excluded.input_cost_per_1k,
  output_cost_per_1k = excluded.output_cost_per_1k;

-- Clear retired default_model overrides so workspaces cleanly inherit Auto / new default
update public.ai_settings s
set default_model = null,
    updated_at = now()
where s.default_provider_id is null
   or s.default_model in (
     'gemini-3.1-flash-lite',
     'gemini-3.5-flash-lite',
     'gemini-3.6-flash',
     'gemini-3.5-flash',
     'gpt-5.4-mini',
     'gpt-5.6-terra',
     'gpt-5.5'
   );
