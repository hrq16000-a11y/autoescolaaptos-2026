import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { auditJsonLd } from "../scripts/jsonld-audit.mjs";

const canonical = "https://autoescolaaptos.com.br/perguntas-frequentes";
const schemaContext = "https://schema.org";
const html = (...data) => data.map(value => '<script type="application/ld+json">' + JSON.stringify(value) + '</script>').join("");
const question = { "@type": "Question", name: "Pergunta?", acceptedAnswer: { "@type": "Answer", text: "Resposta editorial." } };
const faq = { "@type": "FAQPage", "@id": canonical + "#faq", url: canonical, mainEntity: [question] };
const breadcrumb = { "@type": "BreadcrumbList", "@id": canonical + "#breadcrumb", itemListElement: [
  { "@type": "ListItem", position: 1, name: "Início", item: "https://autoescolaaptos.com.br/" },
  { "@type": "ListItem", position: 2, name: "Perguntas Frequentes", item: canonical },
] };
const graph = (...nodes) => ({ "@context": schemaContext, "@graph": nodes });

test("HTML inicial publicado preserva grafo institucional válido", () => {
  const initial = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const result = auditJsonLd(initial, "https://autoescolaaptos.com.br/");
  assert.equal(result.scripts, 1);
  assert.equal(result.nodes, 1);
  assert.deepEqual(result.errors, []);
});

test("FAQ e breadcrumb podem coexistir em um grafo sem duplicar schema", () => {
  assert.deepEqual(auditJsonLd(html(graph(faq, breadcrumb)), canonical), { scripts: 1, nodes: 2, errors: [] });
  // O último item também pode omitir item quando representa a página atual.
  const withoutLastUrl = { ...breadcrumb, itemListElement: [breadcrumb.itemListElement[0], { "@type": "ListItem", position: 2, name: "Perguntas Frequentes" }] };
  assert.deepEqual(auditJsonLd(html(graph(faq, withoutLastUrl)), canonical).errors, []);
});

test("falha em JSON inválido, contexto ausente, duplicatas e links divergentes", () => {
  assert.match(auditJsonLd('<script type="application/ld+json">{</script>', canonical).errors.join(" "), /JSON inválido/);
  assert.match(auditJsonLd(html(faq), canonical).errors.join(" "), /@context/);
  assert.match(auditJsonLd(html(graph(faq), graph(faq)), canonical).errors.join(" "), /@id duplicado.*FAQPage duplicado/);
  assert.match(auditJsonLd(html(graph({ ...breadcrumb, itemListElement: [breadcrumb.itemListElement[0], { ...breadcrumb.itemListElement[1], item: "https://example.com/other" }] })), canonical).errors.join(" "), /breadcrumb final diverge/);
});

test("falha em pergunta sem resposta, posição inválida e artigo sem metadados", () => {
  assert.match(auditJsonLd(html(graph({ ...faq, mainEntity: [null, { ...question, acceptedAnswer: null }] })), canonical).errors.join(" "), /pergunta\/resposta/);
  assert.match(auditJsonLd(html(graph({ ...breadcrumb, itemListElement: [breadcrumb.itemListElement[0], { ...breadcrumb.itemListElement[1], position: 3 }] })), canonical).errors.join(" "), /item de navegação inválido/);
  assert.match(auditJsonLd(html(graph({ "@type": "Article" })), canonical).errors.join(" "), /Article sem headline/);
  assert.equal(auditJsonLd(html(graph({ "@type": "BlogPosting", headline: "Guia", datePublished: "2026-11-28", url: canonical })), canonical).errors.length, 0);
});

test("rota FAQ reaproveita perguntas editoriais e canonical no breadcrumb", () => {
  const source = readFileSync(new URL("../src/pages/FAQ.tsx", import.meta.url), "utf8");
  assert.match(source, /"@type": "FAQPage"[\s\S]*?faqData\.map\(item/);
  assert.match(source, /"@type": "BreadcrumbList"[\s\S]*?position: 2, name: "Perguntas Frequentes", item: faqCanonical/);
  assert.match(source, /canonical=\{faqCanonical\}/);
  assert.match(source, /filteredFAQ\.map/);
});
