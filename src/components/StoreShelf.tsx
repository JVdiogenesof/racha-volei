"use client";

import Link from "@/components/AppLink";
import { useState } from "react";
import { Check, Eye, Frame, ImageIcon, Sparkles } from "lucide-react";
import { Avatar } from "./Avatar";
import { ConfirmActionButton } from "./ConfirmActionButton";
import { ProfileBannerArt } from "./ProfileBannerArt";
import { ProfileEffect } from "./ProfileEffect";
import { AVATAR_FRAMES } from "@/lib/avatarFrames";
import { PROFILE_BANNERS, PROFILE_EFFECTS, type CosmeticKind, type EffectId } from "@/lib/cosmetics";
import type { StoreItem } from "@/lib/store";

type Action = (formData: FormData) => Promise<string | void>;

const SECTIONS = [
  ["frame", "Molduras", Frame, AVATAR_FRAMES],
  ["banner", "Banners", ImageIcon, PROFILE_BANNERS],
  ["effect", "Efeitos", Sparkles, PROFILE_EFFECTS],
] as const;

/** Vitrine dos itens de visual exclusivos da Loja VPA. */
export function StoreShelf({
  items,
  balance,
  fullName,
  avatarUrl,
  buyAction,
  initialKind = "frame",
}: {
  items: StoreItem[];
  balance: number;
  fullName: string;
  avatarUrl: string | null;
  buyAction: Action;
  initialKind?: CosmeticKind;
}) {
  const [kind, setKind] = useState<CosmeticKind>(initialKind);
  const catalog: readonly { id: string; tagline: string }[] = SECTIONS.find(([id]) => id === kind)![3];

  return (
    <div className="space-y-2.5">
      <div role="tablist" aria-label="Tipo de item" className="grid grid-cols-3 gap-1 rounded-2xl border border-purple-300/20 bg-[#140c33]/80 p-1">
        {SECTIONS.map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={kind === id}
            onClick={() => setKind(id)}
            className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition ${kind === id ? "liga-neon" : "text-white/60 hover:bg-white/5"}`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden /> {label}
          </button>
        ))}
      </div>

      <ul className="space-y-2.5 pc:grid pc:grid-cols-2 pc:gap-2.5 pc:space-y-0">
        {items.filter((item) => item.kind === kind).map((item) => {
          const missing = Math.max(0, item.price - balance);
          const tagline = catalog.find((entry) => entry.id === item.refId)?.tagline;
          const tryHref = `/perfil/personalizar?testar=${item.kind}:${item.refId}`;
          return (
            <li key={item.id} className="overflow-hidden rounded-2xl border border-purple-300/25 bg-gradient-to-br from-[#2a1566]/80 to-[#150a34]">
              {item.kind === "banner" && <div className="relative aspect-[3/1]"><ProfileBannerArt id={item.refId as never} /></div>}
              {item.kind === "effect" && (
                <div className="relative isolate h-28 overflow-hidden bg-gradient-to-b from-[#3b1a7a] to-[#12082e]">
                  <div className="flex h-full items-center justify-center"><Avatar src={avatarUrl} name={fullName} size="lg" /></div>
                  <ProfileEffect id={item.refId as EffectId} />
                </div>
              )}
              <div className="flex items-center gap-3 p-3">
                {item.kind === "frame" && (
                  <div className="flex h-24 w-24 shrink-0 items-center justify-center pt-4">
                    <Avatar src={avatarUrl} name={fullName} size="lg" frame={item.refId} />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-black leading-tight text-white">{item.name}</h3>
                  {tagline && <p className="mt-0.5 text-[11px] leading-snug text-white/55">{tagline}</p>}
                  {!item.owned && (
                    <p className="mt-1 flex items-center gap-1 text-sm font-black tabular-nums text-amber-200">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/moeda-vpa-icone-v3.webp" alt="" width={18} height={18} /> {item.price}
                      {missing > 0 && <span className="ml-1 text-[11px] font-semibold text-white/45">faltam {missing}</span>}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {item.owned ? (
                      <>
                        <span className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-emerald-400/15 px-2.5 text-xs font-bold text-emerald-200"><Check className="h-3.5 w-3.5" strokeWidth={3} /> É seu</span>
                        <Link href={tryHref} className="inline-flex min-h-9 items-center rounded-lg bg-white px-3 text-xs font-black text-[#3b1975]">Usar</Link>
                      </>
                    ) : (
                      <>
                        {missing === 0 && (
                          <ConfirmActionButton
                            action={buyAction}
                            fields={{ itemId: item.id }}
                            confirmMessage={`Usar ${item.price} moedas para comprar "${item.name}"? A compra não pode ser desfeita.`}
                            successMessage="Item comprado!"
                            className="inline-flex min-h-9 items-center justify-center rounded-lg bg-amber-300 px-3 text-xs font-black text-amber-950 disabled:opacity-60"
                          >
                            Comprar
                          </ConfirmActionButton>
                        )}
                        <Link href={tryHref} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-white/20 px-3 text-xs font-bold text-white/85 hover:bg-white/10">
                          <Eye className="h-3.5 w-3.5" /> Experimentar
                        </Link>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
