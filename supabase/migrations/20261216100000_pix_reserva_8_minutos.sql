-- A reserva da vaga durante o Pix passa de 5 para 8 minutos, para dar tempo
-- de o sistema conferir o pagamento. Reaproveita a definição atual da função.
do $$
declare
  v_old text := pg_get_functiondef('public.begin_event_payment_reservation(uuid)'::regprocedure);
  v_new text;
begin
  v_new := replace(v_old, 'now() + interval ''5 minutes''', 'now() + interval ''8 minutes''');
  if v_new = v_old then
    raise exception 'Trecho da reserva não encontrado; nada alterado.';
  end if;
  execute v_new;
end
$$;
