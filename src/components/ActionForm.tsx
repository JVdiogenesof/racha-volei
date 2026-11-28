"use client";

import { actionErrorMessage } from "@/lib/userError";

import { useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "./Toast";

// Uma action pode devolver uma string pra sobrescrever o toast de sucesso
// padrão com um aviso específico do que aconteceu no servidor (ex.: "entrou
// como atacante, vagas de levantador já cheias") -- o `successMessage` fixo
// continua sendo o padrão quando a action não devolve nada.
type ActionFn = (formData: FormData) => Promise<void | string> | void | string;

/**
 * Wrapper de <form> que chama a Server Action diretamente no submit (em vez
 * de usar <form action={fn}> com useActionState — em produção isso não
 * disparava a ação de forma confiável quando a função vinha de uma prop/
 * import em vez de ser o valor exato ligado ao form). Mostra um toast de
 * sucesso, ou de erro se a ação falhar, e força os dados da página a
 * atualizar depois.
 */
export function ActionForm({
  action,
  successMessage,
  children,
  className,
  resetOnSuccess = false,
  onSuccess,
}: {
  action: ActionFn;
  successMessage: string | ((formData: FormData) => string);
  children: ReactNode;
  className?: string;
  /** Limpa os campos visíveis do form depois de uma ação bem-sucedida — só
   * faz sentido em forms de "criar novo item" (ex: publicar aviso). Forms
   * que editam/mostram um valor já salvo (perfil, notas, pesos) devem deixar
   * como está (padrão), senão o campo fica em branco em vez de mostrar o
   * valor que acabou de ser salvo. */
  resetOnSuccess?: boolean;
  /** Executa depois que o aviso de sucesso foi disparado. Útil para fechar
   * um editor sem desmontar o formulário antes do toast aparecer. */
  onSuccess?: () => void;
}) {
  const { showToast, showError } = useToast();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);

    startTransition(async () => {
      try {
        const result = await action(formData);
        showToast(result || (typeof successMessage === "function" ? successMessage(formData) : successMessage));
        if (resetOnSuccess) form.reset();
        router.refresh();
        onSuccess?.();
      } catch (err) {
        showError(actionErrorMessage(err, "Não foi possível concluir a ação."));
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className={className} aria-busy={isPending}>
      {children}
    </form>
  );
}
