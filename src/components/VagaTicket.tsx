import { ChevronDown, Ticket } from "lucide-react";
import { anton } from "@/lib/displayFont";
import { rachaDayParts } from "@/lib/rachaDates";
import { rachaHour } from "@/lib/receiptFormat";
import css from "./VagaTicket.module.css";

export type VagaTicketData = {
  playerName: string;
  /** AAAA-MM-DD */
  date: string;
  time: string | null;
  location: string | null;
  position: number | null;
  total: number;
  paid: boolean;
};

export function VolleyballArt({ className }: { className?: string }) {
  return (
    <svg viewBox="-50 -50 100 100" className={className} aria-hidden="true" fill="none" stroke="#5a30d6" strokeWidth="4" strokeLinecap="round">
      <circle r="47" fill="#fff" />
      <path d="M0 0C-4-20 6-38 22-41M0 0C18-10 38-4 45 11M0 0C-14 14-15 34-3 47M0 0C-20 4-38-4-44-17M-9-17C-22-26-28-34-29-37M19-7C22-24 34-32 37-29M-8 17C-24 16-36 24-38 28M8 9C12 24 24 32 34 33" />
    </svg>
  );
}

/** A vaga em formato de ingresso. Só mostra dados que podem aparecer num story. */
export function VagaTicket({ ticket }: { ticket: VagaTicketData }) {
  const day = rachaDayParts(ticket.date);
  const hour = rachaHour(ticket.time);
  return (
    <div className={css.ticket}>
      <div className={css.top}>
        <VolleyballArt className={css.ball} />
        <p className={css.brand}>Vôlei por Amor</p>
        <p className={`${css.title} ${anton.className}`}>Minha<br />vaga</p>
      </div>
      <dl className={css.body}>
        <div className={css.wide}>
          <dt>Jogador(a)</dt>
          <dd className={anton.className}>{ticket.playerName}</dd>
        </div>
        <div>
          <dt className="capitalize">{day.weekdayLong}</dt>
          <dd className={anton.className}>{day.day} {day.monthShort}</dd>
        </div>
        <div>
          <dt>Horário</dt>
          <dd className={anton.className}>{hour ?? "A definir"}</dd>
        </div>
        <div>
          <dt>Vaga</dt>
          <dd className={anton.className}>{ticket.position ? <>{ticket.position}º <small>de {ticket.total}</small></> : "Na lista"}</dd>
        </div>
        <div>
          <dt>Local</dt>
          <dd className={css.place}>{ticket.location ?? "A definir"}</dd>
        </div>
      </dl>
      <div className={css.stub}>
        <p className={`${anton.className} ${ticket.paid ? "" : css.pending}`}>{ticket.paid ? "Vaga garantida" : "Falta pagar"}</p>
        <span className={css.bars} aria-hidden />
      </div>
    </div>
  );
}

/** Barra que abre o ingresso na tela da lista. */
export function VagaTicketSummary({ paid, position }: { paid: boolean; position: number | null }) {
  return (
    <summary className={css.summary}>
      <Ticket className="h-6 w-6 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">
        <strong className={anton.className}>Minha vaga</strong>
        <span>{[position ? `${position}º da lista` : null, paid ? "paga" : "falta pagar"].filter(Boolean).join(", ")}</span>
      </span>
      <ChevronDown className="h-5 w-5 shrink-0 transition group-open:rotate-180" aria-hidden />
    </summary>
  );
}
