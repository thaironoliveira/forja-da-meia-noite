-- Forja da Meia-Noite: nome e WhatsApp são opcionais no site, mas a tabela antiga
-- os exigia. Quem entrava sem WhatsApp (sempre o caso com o Google) ficava sem perfil,
-- sem ver os créditos e sem conseguir comprar. Segura para rodar mais de uma vez.
alter table public.usuarios alter column whatsapp drop not null;
alter table public.usuarios alter column nome drop not null;
