"use client";

import NextLink from "next/link";
import { useState, type ComponentProps } from "react";

/**
 * Link do app. O padrão do Next busca no servidor cada link que aparece na tela
 * (dois pedidos por link, cada um passando pela conferência de login). Com a
 * lista abrindo e todo mundo recarregando junto, isso era a maior parte dos
 * pedidos ao banco. Aqui só é buscado antes o link em que o mouse para; no
 * celular a tela é buscada no toque.
 */
export default function AppLink({ prefetch, onPointerEnter, ...props }: ComponentProps<typeof NextLink>) {
  const [intent, setIntent] = useState(false);
  return (
    <NextLink
      {...props}
      prefetch={prefetch ?? (intent ? null : false)}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setIntent(true);
        onPointerEnter?.(event);
      }}
    />
  );
}
