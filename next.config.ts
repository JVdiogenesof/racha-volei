import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/camisas/video": ["./src/private-assets/camisas/modelos-vpa.mp4.enc"],
  },
  async headers() {
    // Logos e fotos estáticas mudam raramente: o navegador guarda por 1 dia e
    // revalida em segundo plano, em vez de baixar de novo a cada visita.
    const cache = [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }];
    // Proteções padrão do navegador, em todas as páginas: ninguém consegue
    // abrir o site dentro de outro (clique enganoso), o tipo dos arquivos não é
    // adivinhado, o endereço completo não vaza para outros sites e câmera,
    // microfone e localização ficam desligados (o app não usa nenhum dos três).
    const security = [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ];
    return [
      { source: "/:path*", headers: security },
      { source: "/times/:path*", headers: cache },
      // Trocou a imagem? Troque também o nome do arquivo (ex.: -v3 para -v4), senão
      // quem já abriu o site continua vendo a antiga pelo cache.
      // Logos, ícones, fontes e fotos da pasta public: sem isso a Vercel manda
      // "max-age=0" e o celular pergunta ao servidor por cada imagem a cada tela.
      { source: "/fonts/:path*", headers: cache },
      { source: "/camisas/:path*", headers: cache },
      { source: "/:file(logo[^/]*\\.(?:png|jpg|webp))", headers: cache },
      { source: "/:file(vpa-[^/]*\\.(?:png|jpg|webp))", headers: cache },
      { source: "/:file(moeda-[^/]*\\.(?:png|webp))", headers: cache },
      { source: "/:file(pwa-icon[^/]*\\.png)", headers: cache },
      { source: "/:file(apple-touch-icon[^/]*\\.png)", headers: cache },
      { source: "/login-vpa-art.jpg", headers: cache },
      { source: "/nr-sport-training-logo.jpg", headers: cache },
    ];
  },
  experimental: {
    // Tela já aberta há menos de 20 segundos volta na hora, sem ir ao servidor.
    // O que a própria pessoa muda atualiza na hora (revalidatePath limpa isso).
    staleTimes: { dynamic: 20 },
    serverActions: {
      // Padrão do Next é 1MB, pequeno demais pra foto tirada direto do
      // celular — estourava com "Load failed" ao publicar aviso com imagem.
      bodySizeLimit: "10mb",
    },
  },
};

export default nextConfig;
