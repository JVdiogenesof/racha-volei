/**
 * Faixa de patrocinadores para fundo escuro (login e cadastro).
 * A Calcinha Preta ainda não está no arquivo da faixa: entra escrita no mesmo
 * branco até chegar a logo oficial.
 */
export function SponsorStrip({ className = "" }: { className?: string }) {
  return (
    <footer className={`mx-auto w-full max-w-md ${className}`}>
      <div className="flex items-center justify-center gap-3 text-[9px] font-black uppercase tracking-[0.32em] text-white/60">
        <span className="h-px flex-1 bg-gradient-to-r from-transparent to-white/30" />
        Patrocinadores
        <span className="h-px flex-1 bg-gradient-to-l from-transparent to-white/30" />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/vpa-patrocinadores.png" alt="Patrocinadores do Vôlei Por Amor" width={2160} height={153} className="mt-3 h-auto w-full opacity-90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]" />
      <p className="mt-2 text-center text-[15px] font-black uppercase italic leading-none tracking-[0.06em] text-white/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]">Calcinha Preta</p>
      <p className="mt-3 text-center text-[9px] font-bold uppercase tracking-[0.28em] text-white/45">Vôlei Por Amor · Fortaleza · desde 2024</p>
    </footer>
  );
}
