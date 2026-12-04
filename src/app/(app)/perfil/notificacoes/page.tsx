import { requireProfile } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { Bell } from "lucide-react";
import { PushOptIn } from "@/components/PushOptIn";

export default async function PerfilNotificacoesPage() {
  await requireProfile();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader eyebrow="Meu perfil" title="Notificações" description="Receba avisos direto no celular (racha novo, lista publicada, times prontos, etc.)." icon={<Bell className="h-5 w-5" />} backHref="/perfil" backLabel="Voltar para Meu perfil" />

      <div className="rounded-2xl border border-white/10 bg-white/[0.045] p-4">
        <PushOptIn />
      </div>
    </div>
  );
}
