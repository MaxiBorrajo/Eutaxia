import { assert, assertEquals } from "@std/assert";
import { lexicalCoverage } from "../../../../core/retrieval/lexical.ts";

const slides = [
  "Semáforos fuertes: cuando hay más de dos procesos puede haber starvation; se soluciona con una cola.",
  "Si el sem´aforo usa un conjunto (d´ebil) este programa tiene starvation.",
  "Un semáforo es un tipo abstracto de datos con acquire y release.",
  "Los monitores tienen variables de condición con wait y notify.",
  "Programación concurrente: trazas e interleaving.",
];

Deno.test("lexicalCoverage - the rare words of the question find the slide, without accents or plurals", () => {
  const [strong, weak, plain, monitors] = lexicalCoverage(
    "que es un semaforo fuerte? que lo diferencia de uno debil?",
    slides,
  );

  assert(strong >= 0.5, `strong: ${strong}`);
  // "d´ebil" as a LaTeX PDF writes it counts as "débil".
  assert(weak >= 0.5, `weak: ${weak}`);
  assert(plain < strong && plain < weak, "a slide that only says 'semáforo' is behind");
  assertEquals(monitors, 0);
});

Deno.test("lexicalCoverage - a question about something the material lacks stays far from a match", () => {
  const coverage = lexicalCoverage("¿Qué es el algoritmo de Dijkstra para semáforos?", slides);
  assert(Math.max(...coverage) < 0.5, `max: ${Math.max(...coverage)}`);
  assertEquals(lexicalCoverage("¿Cuál es la receta del flan?", slides), [0, 0, 0, 0, 0]);
});

Deno.test("lexicalCoverage - how a question is phrased about the course does not count", () => {
  assertEquals(
    lexicalCoverage("en la materia, explicame la diferencia", slides),
    [0, 0, 0, 0, 0],
  );
});
