-- O "mini torneio" passa a se chamar Liga VPA. Só muda o texto das duas
-- conquistas; os identificadores e a coluna is_mini_torneio continuam os mesmos.
update public.badges set title = 'Campeão da Liga VPA', description = 'Venceu uma Liga VPA.' where id = 'campeao-mini-torneio';
update public.badges set title = 'Vice da Liga VPA', description = 'Chegou à final de uma Liga VPA.' where id = 'vice-mini-torneio';
