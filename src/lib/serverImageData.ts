import "server-only";

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

async function fetchImageOnce(url: string, timeoutMs: number): Promise<string | null> {
  const response = await fetch(url, {
    cache: "force-cache",
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      Accept: "image/avif,image/webp,image/png,image/jpeg",
      // Fotos do Google (login com Google) costumam recusar pedidos de servidor sem cara de navegador.
      "User-Agent": "Mozilla/5.0 (compatible; RachaVoleiArt/1.0)",
    },
  });
  if (!response.ok) {
    console.warn(`[avatar] ${response.status} ao baixar foto (${new URL(url).host})`);
    return null;
  }

  const contentType = response.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
  if (!contentType.startsWith("image/")) return null;

  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) return null;
  return `data:${contentType};base64,${bytes.toString("base64")}`;
}

/**
 * Fotos do Google (login com Google) vêm pequenas (96 px) e, em algumas contas,
 * em WebP, formato que o gerador de imagem não desenha (a bolinha sai vazia).
 * Pedimos a mesma foto em JPEG e maior, o que o Google aceita no próprio endereço.
 */
function googlePhotoAsJpeg(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== "lh3.googleusercontent.com" || !/=s\d+(-c)?$/.test(url)) return null;
    return url.replace(/=s\d+(-c)?$/, "=s400-c-rj");
  } catch {
    return null;
  }
}

export async function imageUrlToDataUrl(url: string | null | undefined): Promise<string | null> {
  if (!url || !/^https?:\/\//i.test(url)) return null;

  // Se o endereço em JPEG falhar, volta ao original. Uma segunda tentativa cobre falha passageira.
  const jpeg = googlePhotoAsJpeg(url);
  const candidates = jpeg ? [jpeg, url] : [url];
  for (const candidate of candidates) {
    for (const timeoutMs of [5_000, 8_000]) {
      try {
        const data = await fetchImageOnce(candidate, timeoutMs);
        if (data) return data;
      } catch (error) {
        console.warn(`[avatar] falha ao baixar foto: ${error instanceof Error ? error.message : "erro"}`);
      }
    }
  }
  return null;
}

export async function embedAvatarUrls<T extends { avatarUrl: string | null }>(items: T[]): Promise<T[]> {
  const uniqueUrls = [...new Set(items.map((item) => item.avatarUrl).filter((url): url is string => Boolean(url)))];
  const resolved = new Map(
    await Promise.all(uniqueUrls.map(async (url) => [url, await imageUrlToDataUrl(url)] as const)),
  );
  return items.map((item) => ({ ...item, avatarUrl: item.avatarUrl ? (resolved.get(item.avatarUrl) ?? null) : null }));
}
