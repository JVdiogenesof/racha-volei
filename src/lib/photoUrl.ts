/**
 * As fotos do Google vêm pequenas (96 px) e borram quando aparecem grandes. O
 * mesmo endereço aceita outro tamanho no final; as outras fotos ficam como estão.
 */
export function largePhoto(url: string | null, size = 400) {
  if (!url) return null;
  return /^https:\/\/lh\d+\.googleusercontent\.com\//.test(url) ? url.replace(/=s\d+(-c)?$/, `=s${size}-c`) : url;
}
