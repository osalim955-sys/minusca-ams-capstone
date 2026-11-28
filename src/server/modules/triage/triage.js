'use strict';
// M5 Triage Advisor — advisory suggestions only; a technician always confirms (FR-09)
// TF-IDF weighting with cosine similarity retrieves the most similar resolved cases.

const STOPWORDS = new Set(['the', 'a', 'an', 'is', 'and', 'of', 'to', 'not', 'le', 'la', 'les', 'de', 'et', 'ne', 'pas']);

function tokenize(text) {
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

function buildIndex(cases) {
  const df = new Map();
  const docs = cases.map((c) => {
    const tokens = tokenize(c.description);
    new Set(tokens).forEach((t) => df.set(t, (df.get(t) || 0) + 1));
    return { ...c, tokens };
  });
  const n = docs.length;
  const idf = (t) => Math.log((n + 1) / ((df.get(t) || 0) + 1)) + 1;
  const vectorize = (tokens) => {
    const tf = new Map();
    tokens.forEach((t) => tf.set(t, (tf.get(t) || 0) + 1));
    const v = new Map();
    tf.forEach((count, t) => v.set(t, (count / tokens.length) * idf(t)));
    return v;
  };
  return { docs: docs.map((d) => ({ ...d, vec: vectorize(d.tokens) })), vectorize };
}

function cosine(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  a.forEach((w, t) => {
    na += w * w;
    if (b.has(t)) dot += w * b.get(t);
  });
  b.forEach((w) => {
    nb += w * w;
  });
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

function suggest(index, description, k = 3) {
  const q = index.vectorize(tokenize(description));
  const ranked = index.docs
    .map((d) => ({ sr: d.sr, faultClass: d.faultClass, priority: d.priority, score: cosine(q, d.vec) }))
    .sort((x, y) => y.score - x.score)
    .slice(0, k);
  const top = ranked[0];
  return {
    advisory: true,
    suggestedFaultClass: top && top.score > 0 ? top.faultClass : null,
    suggestedPriority: top && top.score > 0 ? top.priority : null,
    similarCases: ranked,
  };
}

module.exports = { tokenize, buildIndex, suggest };
