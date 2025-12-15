// Utility helpers for computing lightweight similarity scores without external ML deps
// Provides string similarity (Dice coefficient) and numeric proximity scoring.

function normalize(str) {
  if (!str) return ''
  return String(str).trim().toLowerCase()
}

function bigrams(str) {
  const normalized = normalize(str)
  if (!normalized) return []
  if (normalized.length < 2) return [normalized]
  const grams = []
  for (let i = 0; i < normalized.length - 1; i += 1) {
    grams.push(normalized.slice(i, i + 2))
  }
  return grams
}

function stringSimilarity(a, b) {
  const gramsA = bigrams(a)
  const gramsB = bigrams(b)
  if (!gramsA.length || !gramsB.length) {
    return normalize(a) && normalize(b) && normalize(a) === normalize(b) ? 1 : 0
  }

  const counts = new Map()
  gramsA.forEach((gram) => {
    counts.set(gram, (counts.get(gram) || 0) + 1)
  })

  let intersection = 0
  gramsB.forEach((gram) => {
    const current = counts.get(gram) || 0
    if (current > 0) {
      counts.set(gram, current - 1)
      intersection += 1
    }
  })

  return (2 * intersection) / (gramsA.length + gramsB.length)
}

function numericCloseness(a, b) {
  const numA = Number(a)
  const numB = Number(b)
  if (!Number.isFinite(numA) || !Number.isFinite(numB)) {
    return 0
  }
  if (numA === 0 && numB === 0) return 1
  const scale = Math.max(Math.abs(numA), Math.abs(numB), 1)
  const diff = Math.abs(numA - numB)
  const ratio = diff / scale
  return Math.max(0, 1 - ratio)
}

module.exports = {
  stringSimilarity,
  numericCloseness,
}
