-- Theme editor: App areas (header, cards) and full dark-mode colors.
-- All nullable text colors (hex or "H S% L%"); null means "use the built-in token".
alter table public.white_label_configs
  add column if not exists header_background text,
  add column if not exists header_foreground text,
  add column if not exists header_border text,
  add column if not exists card_background text,
  add column if not exists dark_foreground_color text,
  add column if not exists dark_border_color text,
  add column if not exists dark_secondary_color text,
  add column if not exists dark_header_background text,
  add column if not exists dark_header_foreground text,
  add column if not exists dark_header_border text,
  add column if not exists dark_card_background text;

notify pgrst, 'reload schema';
