import { joinSplitAccents } from "./extraction/pdf-cleanup.ts";

// Words that say nothing about the topic: grammar, and how people phrase a
// question about their course ("en la materia", "explicame la diferencia").
// A word that is not in the material counts against a match, so these have
// to be left out or every conversational question would look unrelated.
const STOPWORDS = new Set(
  (
    "a al algo algun alguna algunas alguno algunos ante antes aqui asi cada como con contra cual cuales " +
    "cuando cuanta cuantas cuanto cuantos de del desde donde dos durante el ella ellas ellos en entre era " +
    "eres es esa esas ese eso esos esta estan estas este esto estos fue fueron ha han hay hace hacen la las " +
    "le les lo los mas me mi mis mucho muy nada ni no nos nosotros o otra otras otro otros para pero poco " +
    "por porque puede pueden que quien quienes se sea segun ser si sin sobre son su sus tal tambien te " +
    "tiene tienen todo todos tu tus un una uno unos unas usa usan usamos uso vez y ya yo " +
    "materia clase clases material materiales apunte apuntes profe profesor explica explicame explicar " +
    "decime dime contame quiero queria saber necesito ayuda pregunta consulta vemos vimos dice " +
    "diferencia diferencias diferenciar distingue comparar ejemplo ejemplos concepto definicion define " +
    "significa funciona sirve usar utiliza expresa expresamos llama llamamos " +
    "about and are can does explain difference between example for from how into the this that what " +
    "when where which who why with you your"
  ).split(" "),
);

/** Accent- and case-blind words, singular and plural alike ("débiles" and "debil"). */
function terms(text: string): string[] {
  return joinSplitAccents(text)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 2 && !STOPWORDS.has(word))
    .map((word) => word.replace(/e?s$/, "").replace(/e$/, ""));
}

/**
 * For each text, the share of the query's weight it contains, from 0 to 1.
 * A word weighs more the fewer texts have it, so "fuerte" counts and
 * "concurrente", which is everywhere, barely does. A query word that no text
 * has weighs the most: a question about something the material lacks
 * stays far from a match.
 */
export function lexicalCoverage(query: string, texts: string[]): number[] {
  const queryTerms = [...new Set(terms(query))];
  if (queryTerms.length === 0) return texts.map(() => 0);
  const textTerms = texts.map((text) => new Set(terms(text)));
  const weight = (term: string) => {
    const containing = textTerms.filter((t) => t.has(term)).length;
    return Math.log((texts.length + 1) / (containing + 0.5));
  };
  const weights = new Map(queryTerms.map((term) => [term, weight(term)]));
  const total = [...weights.values()].reduce((sum, w) => sum + w, 0);
  if (total <= 0) return texts.map(() => 0);
  return textTerms.map((has) =>
    queryTerms.reduce((sum, term) => sum + (has.has(term) ? weights.get(term)! : 0), 0) / total
  );
}
