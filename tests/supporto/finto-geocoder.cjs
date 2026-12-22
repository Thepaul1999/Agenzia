// Caricato nel server di prova: risponde al posto di OpenStreetMap, così i test non escono in rete.
const vero = globalThis.fetch
globalThis.fetch = async (input, init) => {
  const url = String(input?.url ?? input)
  if (!url.startsWith('https://nominatim.openstreetmap.org/')) return vero(input, init)
  return Response.json([{ lat: '45.123456', lon: '8.654321', display_name: 'Indirizzo di prova' }])
}
