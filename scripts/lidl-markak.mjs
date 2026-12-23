/** Kisbetűs, ékezet nélküli, kötőjeles alak, ahogy az Open Food Facts címkéi. */
export const toTag = (text) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/^[a-z]{2}:/, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')

/** A Lidl saját márkái. */
export const OWN_BRANDS = new Set([
  'golden-sun', 'combino', 'milbona', 'pilos', 'dulano', 'fin-carre', 'j-d-gross', 'crownfield', 'alesto',
  'vemondo', 'italiamo', 'freeway', 'solevita', 'saskia', 'freshona', 'vitasia', 'snack-day', 'bellarom',
  'sondey', 'tastino', 'mcennedy', 'nixe', 'ocean-sea', 'culinea', 'chef-select', 'maribel', 'mister-choc',
  'favorina', 'deluxe-lidl', 'bio-organic', 'harvest-basket', 'metzgerfrisch', 'kania', 'baresa', 'lord-nelson',
  'gelatelli', 'trattoria-alfredo', 'el-tequito', 'eridanous', 'sol-mar', 'grafschafter', 'belbake', 'w5-food',
  'pikok', 'pikok-pure', 'simply-lidl', 'envia', 'primadonna', 'way-to-go', 'choco-nussa', 'bon-gelati',
  'landjunker', 'birchwood', 'oaklands', 'rowan-hill', 'realvalle', 'hatherwood',
  'linessa', 'lidl',
])
