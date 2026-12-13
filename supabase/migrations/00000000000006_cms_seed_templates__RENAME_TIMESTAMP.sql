-- Seeds the 4 built-in starter templates (workspace_id NULL = every
-- workspace sees these). Content mirrors
-- src/features/cms/templates/seed-templates.ts exactly, with static ids
-- here (that file generates ids at runtime for agent-built content; a
-- seed needs fixed ids instead). Run after 00000000000005_cms_templates.

INSERT INTO public.cms_template_categories (id, workspace_id, name, slug, sort_order) VALUES
  ('00000000-0000-0000-0000-00000000c001', NULL, 'Landing pages', 'landing-pages', 0),
  ('00000000-0000-0000-0000-00000000c002', NULL, 'Basics', 'basics', 1),
  ('00000000-0000-0000-0000-00000000c003', NULL, 'Newsletters', 'newsletters', 2)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.cms_templates (id, workspace_id, category_id, kind, name, description, builder_data, is_built_in) VALUES
(
  '00000000-0000-0000-0000-00000000t001', NULL, '00000000-0000-0000-0000-00000000c001', 'page',
  'Landing page — Hero + Features + CTA',
  'A complete 4-section landing page: hero, feature grid, call-to-action, footer.',
  '{
    "builder": "euromiles", "version": 1,
    "sections": [
      {"id":"sec_hero","name":"Hero","style":{"backgroundType":"color","backgroundColor":"#111827","paddingY":96},
       "columns":[{"id":"col_hero","spans":{"base":12},"widgets":[
          {"id":"w_hero_h","type":"heading","props":{"text":"Build pages your customers love","level":"h1","fontSize":44,"color":"#ffffff","align":"center"}},
          {"id":"w_hero_p","type":"rich_text","props":{"text":"A real starter section — edit every word, image, and button below.","color":"#d1d5db","align":"center"}},
          {"id":"w_hero_btn","type":"button","props":{"text":"Get started","url":"#","backgroundColor":"#2563eb","textColor":"#ffffff"}}
       ]}]},
      {"id":"sec_features","name":"Features","style":{"backgroundType":"color","backgroundColor":"#ffffff","paddingY":64},
       "columns":[{"id":"col_features","spans":{"base":12},"widgets":[
          {"id":"w_feat_h","type":"heading","props":{"text":"Everything you need","level":"h2","align":"center"}},
          {"id":"w_feat_grid","type":"grid","props":{"columns":3,"gap":24,"items":[{"text":"Fast setup"},{"text":"Fully customizable"},{"text":"Built-in AI assistant"}]}}
       ]}]},
      {"id":"sec_cta","name":"Call to action","style":{"backgroundType":"color","backgroundColor":"#2563eb","paddingY":64},
       "columns":[{"id":"col_cta","spans":{"base":12},"widgets":[
          {"id":"w_cta_h","type":"heading","props":{"text":"Ready to get started?","level":"h2","color":"#ffffff","align":"center"}},
          {"id":"w_cta_btn","type":"button","props":{"text":"Sign up free","url":"#","backgroundColor":"#ffffff","textColor":"#2563eb"}}
       ]}]},
      {"id":"sec_footer","name":"Footer","style":{"backgroundType":"color","backgroundColor":"#f9fafb","paddingY":32},
       "columns":[{"id":"col_footer","spans":{"base":12},"widgets":[{"id":"w_footer_c","type":"copyright","props":{}}]}]}
    ]
  }'::jsonb, true
),
(
  '00000000-0000-0000-0000-00000000t002', NULL, '00000000-0000-0000-0000-00000000c002', 'page',
  'Blank page', 'An empty page with just a footer — start from scratch.',
  '{"builder":"euromiles","version":1,"sections":[
      {"id":"sec_footer2","name":"Footer","style":{"backgroundType":"color","backgroundColor":"#f9fafb","paddingY":32},
       "columns":[{"id":"col_footer2","spans":{"base":12},"widgets":[{"id":"w_footer_c2","type":"copyright","props":{}}]}]}
  ]}'::jsonb, true
),
(
  '00000000-0000-0000-0000-00000000t003', NULL, '00000000-0000-0000-0000-00000000c003', 'email',
  'Simple newsletter',
  'Logo header, one content block with a merge-tag greeting, footer with unsubscribe link.',
  '{"builder":"euromiles","version":1,"sections":[
      {"id":"sec_eh","name":"Header","style":{"backgroundType":"color","backgroundColor":"#ffffff","paddingY":24},
       "columns":[{"id":"col_eh","spans":{"base":12},"widgets":[{"id":"w_logo","type":"logo","props":{"src":"","alt":"Logo"}}]}]},
      {"id":"sec_eb","name":"Body","style":{"backgroundType":"color","backgroundColor":"#ffffff","paddingY":32},
       "columns":[{"id":"col_eb","spans":{"base":12},"widgets":[
          {"id":"w_greet","type":"heading","props":{"text":"Hi {{first_name}},","level":"h2"}},
          {"id":"w_body","type":"rich_text","props":{"text":"Write your newsletter content here."}},
          {"id":"w_read","type":"button","props":{"text":"Read more","url":"#"}}
       ]}]},
      {"id":"sec_ef","name":"Footer","style":{"backgroundType":"color","backgroundColor":"#f3f4f6","paddingY":24},
       "columns":[{"id":"col_ef","spans":{"base":12},"widgets":[
          {"id":"w_copy","type":"copyright","props":{}},
          {"id":"w_unsub","type":"link","props":{"text":"Unsubscribe","url":"{{unsubscribe_url}}"}}
       ]}]}
  ]}'::jsonb, true
),
(
  '00000000-0000-0000-0000-00000000t004', NULL, '00000000-0000-0000-0000-00000000c002', 'email',
  'Blank email', 'Just a footer with the required unsubscribe link — build the rest yourself.',
  '{"builder":"euromiles","version":1,"sections":[
      {"id":"sec_ef2","name":"Footer","style":{"backgroundType":"color","backgroundColor":"#f3f4f6","paddingY":24},
       "columns":[{"id":"col_ef2","spans":{"base":12},"widgets":[
          {"id":"w_copy2","type":"copyright","props":{}},
          {"id":"w_unsub2","type":"link","props":{"text":"Unsubscribe","url":"{{unsubscribe_url}}"}}
       ]}]}
  ]}'::jsonb, true
)
ON CONFLICT (id) DO NOTHING;
