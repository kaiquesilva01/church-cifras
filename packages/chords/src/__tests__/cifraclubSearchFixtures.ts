// Payload RSC sintético, na escapagem real (o array `songs` dentro de uma string JS). Nomes inventados.
export function rscSearchPage(songs: unknown[]): string {
  const inner = JSON.stringify({ songs });            // {"songs":[...]}
  const escaped = JSON.stringify(inner).slice(1, -1); // {\"songs\":[...]} (corpo de string JS)
  return `<html><body><script>self.__next_f.push([1,"${escaped}"])</script></body></html>`;
}

export const SONG_A = {
  id: 1,
  name: 'Canção Inventada',
  url: 'cancao-inventada',
  artist: { id: 10, name: 'Banda Fictícia', url: 'banda-ficticia' },
};
export const SONG_B = {
  id: 2,
  name: 'Outra Faixa',
  url: 'outra-faixa',
  artist: { id: 11, name: 'Grupo Imaginário', url: 'grupo-imaginario' },
};
export const SONG_BAD_SLUG = {
  id: 3,
  name: 'Faixa Torta',
  url: 'faixa torta', // espaço: fora do padrão de slug, descartada
  artist: { id: 12, name: 'Banda Fictícia', url: 'banda-ficticia' },
};
