import { assertEquals } from "@std/assert";
import {
  joinSplitAccents,
  repeatedPages,
  stripRunningLines,
} from "../../../../../core/retrieval/extraction/pdf-cleanup.ts";

Deno.test("joinSplitAccents - joins the accents LaTeX leaves apart", () => {
  assertEquals(
    joinSplitAccents("Si el sem´aforo usa un conjunto (d´ebil) este programa tiene starvation."),
    "Si el semáforo usa un conjunto (débil) este programa tiene starvation.",
  );
  // A dotless i carries the accent; a tilde over n is an ñ.
  assertEquals(joinSplitAccents("Caracter´ısticas del dise˜no"), "Características del diseño");
  assertEquals(joinSplitAccents("Exclusi´ on mutua"), "Exclusión mutua");
});

Deno.test("joinSplitAccents - leaves an apostrophe and already joined accents alone", () => {
  assertEquals(joinSplitAccents("it´s don´t"), "it´s don´t");
  assertEquals(joinSplitAccents("Programación concurrente"), "Programación concurrente");
});

Deno.test("stripRunningLines - removes the footline every slide ends with, and page numbers", () => {
  const pages = [
    "Semáforos\nProgramación concurrente Semáforos",
    "Semáforo\nUn tipo abstracto de datos\nProgramación concurrente Semáforos",
    "Acquire\nConsume un permiso\n3 / 25\nProgramación concurrente Semáforos",
    "Release\nDevuelve un permiso\nProgramación concurrente Semáforos\nPágina 4",
  ];

  assertEquals(stripRunningLines(pages), [
    "Semáforos",
    "Semáforo\nUn tipo abstracto de datos",
    "Acquire\nConsume un permiso",
    "Release\nDevuelve un permiso",
  ]);
});

Deno.test("stripRunningLines - keeps headings that only number differs in, lines half the pages share, and short documents", () => {
  const exercises = ["Ejercicio 1\nA", "Ejercicio 2\nB", "Ejercicio 3\nC", "Ejercicio 4\nD"];
  assertEquals(stripRunningLines(exercises), exercises);
  const pages = ["Intro\nA", "Tema\nB", "Tema\nC", "Final\nD"];
  assertEquals(stripRunningLines(pages), pages);
  assertEquals(stripRunningLines(["X\nfooter", "Y\nfooter"]), ["X\nfooter", "Y\nfooter"]);
});

Deno.test("repeatedPages - finds the overlay steps a slide is shown in before its last", () => {
  const pages = [
    "Semáforo\n• acquire",
    "Semáforo\n• acquire\n• release",
    "Semáforo\n• acquire\n• release\n• conjunto: procesos",
    "Acquire\nConsume un permiso",
  ];

  assertEquals([...repeatedPages(pages)], [0, 1]);
});
