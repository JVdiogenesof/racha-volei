-- Medalhas novas e cores acima do ouro (platina, diamante, rubi e lendária).
-- Aditiva: só amplia a lista de cores e inclui medalhas no catálogo.
alter table public.badges drop constraint if exists badges_color_check;
alter table public.badges add constraint badges_color_check
  check (color in ('amber', 'purple', 'sky', 'emerald', 'rose', 'fuchsia', 'orange', 'slate', 'platinum', 'diamond', 'ruby', 'legend'));

insert into public.badges (id, title, description, emoji, kind, color, sort_order) values
  ('mvp-copa-vpa', 'MVP da Copa VPA', 'Foi o grande nome de uma Copa VPA.', 'icon:gem', 'tournament', 'diamond', 13),
  ('campeao-invicto', 'Campeão Invicto', 'Levantou a taça de um torneio sem perder nenhum jogo.', 'icon:shield', 'tournament', 'ruby', 14),
  ('tricampeao-vpa', 'Tricampeão VPA', 'Conquistou três títulos em torneios do VPA.', 'icon:crown', 'tournament', 'legend', 15),
  ('terceiro-liga', 'Bronze na Liga VPA', 'Terminou uma Liga VPA em 3º lugar.', 'icon:medal', 'tournament', 'orange', 24),
  ('campeao-especial', 'Campeão de Racha Especial', 'Venceu um racha especial do VPA.', 'icon:star', 'tournament', 'platinum', 25),
  ('mvp-torneio', 'MVP do Torneio', 'Foi eleito o destaque de um torneio do VPA.', 'icon:trophy', 'tournament', 'amber', 31),
  ('melhor-levantamento', 'Mãos de Ouro', 'Melhor levantamento de um torneio.', 'icon:setter', 'tournament', 'amber', 32),
  ('melhor-ataque', 'Cortada Fatal', 'Melhor ataque de um torneio.', 'icon:spike', 'tournament', 'rose', 33),
  ('melhor-bloqueio', 'Paredão', 'Melhor bloqueio de um torneio.', 'icon:wall', 'tournament', 'sky', 34),
  ('melhor-defesa', 'Nada Cai', 'Melhor defesa de um torneio.', 'icon:shield', 'tournament', 'emerald', 35),
  ('melhor-saque', 'Saque Venenoso', 'Melhor saque de um torneio.', 'icon:ball', 'tournament', 'fuchsia', 36),
  ('aniversario-vpa', 'Aniversário VPA', 'Comemorou com a gente o aniversário do Vôlei por Amor.', 'icon:cake', 'event', 'fuchsia', 52),
  ('racha-de-natal', 'Racha de Natal', 'Jogou o racha de Natal.', 'icon:tree', 'event', 'emerald', 53),
  ('primeiro-do-ano', 'Primeiro Racha do Ano', 'Abriu o ano na quadra.', 'icon:rocket', 'event', 'sky', 54),
  ('racha-de-carnaval', 'Racha de Carnaval', 'Trocou o bloco pela quadra.', 'icon:mask', 'event', 'purple', 55),
  ('racha-sao-joao', 'Arraiá VPA', 'Jogou o racha de São João.', 'icon:flame', 'event', 'orange', 56),
  ('confraternizacao', 'Resenha de Fim de Ano', 'Esteve na confraternização do grupo.', 'icon:party', 'event', 'amber', 57),
  ('fair-play', 'Fair Play', 'Exemplo de respeito dentro e fora da quadra.', 'icon:handshake', 'special', 'diamond', 61),
  ('espirito-vpa', 'Espírito VPA', 'Joga por amor e deixa o racha melhor.', 'icon:heart', 'special', 'ruby', 62),
  ('acolhedor', 'Porta de Entrada', 'Recebe bem quem está chegando no grupo.', 'icon:users', 'special', 'emerald', 63),
  ('alma-da-resenha', 'Alma da Resenha', 'Ninguém anima a galera como essa pessoa.', 'icon:megaphone', 'special', 'fuchsia', 64),
  ('pontualidade', 'Relógio Suíço', 'Sempre na quadra antes do primeiro saque.', 'icon:clock', 'special', 'platinum', 65),
  ('camera-vpa', 'Câmera VPA', 'Registra os melhores momentos do grupo.', 'icon:camera', 'special', 'sky', 66),
  ('raca-e-garra', 'Raça e Garra', 'Não desiste de bola nenhuma.', 'icon:flame', 'special', 'ruby', 67),
  ('revelacao', 'Revelação', 'Chegou há pouco e já mostrou a que veio.', 'icon:rise', 'special', 'platinum', 71),
  ('rede-de-ouro', 'Dono da Rede', 'Domina o jogo perto da rede.', 'icon:net', 'special', 'amber', 72),
  ('lenda-viva', 'Lenda Viva', 'A maior honra do VPA: faz parte da história do grupo.', 'icon:crown', 'special', 'legend', 99)
on conflict (id) do nothing;
