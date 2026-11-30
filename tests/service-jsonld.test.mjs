import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getServicoJsonLd } from "../src/lib/service-jsonld.ts";
import { auditJsonLd } from "../scripts/jsonld-audit.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const origin = "https://autoescolaaptos.com.br";
const routes = ["inclusao-categoria", "reciclagem-cnh", "reteste-pratico", "aulas-praticas"];
const page = read("src/pages/Servico.tsx");
const catalog = read("src/data/servicosData.ts");
const app = read("src/App.tsx");

test("As quatro rotas reais reutilizam o componente e a fonte editorial compartilhada", () => {
  assert.deepEqual([...catalog.matchAll(/slug:\s*"([^"]+)"/g)].map((m) => m[1]), routes);
  for (const slug of routes) assert.ok(app.includes('path="/' + slug + '" element={<Servico />}'));
  assert.match(page, /getServicoJsonLd\(data\)/);
  assert.match(page, /data\.faqs\.map/);
  assert.match(page, /jsonLd=\{jsonLd\}/);
});

test("Service, FAQPage e BreadcrumbList: canonical e paridade sem rating/estoque inventado", () => {
  for (const slug of routes) {
    const data = { slug, badge: "Serviço", serviceType: "Serviço", metaDescription: "Descrição", faqs: [{ q: "Pergunta existente?", a: "Resposta editorial." }] };
    const graph = getServicoJsonLd(data);
    const url = origin + "/" + slug;
    const [service, faq, breadcrumb] = graph["@graph"];
    assert.equal(service["@id"], url + "#service");
    assert.equal(service.url, url);
    assert.equal(service.provider["@id"], origin + "/#business");
    assert.equal(service.description, data.metaDescription);
    assert.equal(faq["@id"], url + "#faq");
    assert.equal(faq.url, url);
    assert.deepEqual(faq.mainEntity.map((q) => ({ q: q.name, a: q.acceptedAnswer.text })), data.faqs);
    assert.equal(breadcrumb["@id"], url + "#breadcrumb");
    assert.deepEqual(breadcrumb.itemListElement.map((x) => [x.position, x.name, x.item]), [
      [1, "Início", origin + "/"],
      [2, "Autoescola SJP", origin + "/autoescola-sao-jose-dos-pinhais"],
      [3, data.badge, url],
    ]);
    assert.doesNotMatch(JSON.stringify(graph), /aggregateRating|reviewCount|ratingValue|InStock|"offers"|"price"/);
    assert.deepEqual(auditJsonLd('<script type="application/ld+json">' + JSON.stringify(graph) + '</script>', url).errors, []);
  }
});

test("Prova social dos serviços usa o bloco oficial, datado e com link direto à fonte", () => {
  const reviews = read("src/components/GoogleReviews.tsx");
  assert.match(page, /import GoogleReviews from "@\/components\/GoogleReviews"/);
  assert.match(page, /<GoogleReviews \/>/);
  assert.doesNotMatch(page, /SocialProof|DEFAULT_TESTIMONIALS/);
  assert.match(reviews, /Dados consultados em 16\/10\/2026/);
  assert.match(reviews, /Nota e quantidade podem mudar/);
  assert.match(reviews, /google\.com\/maps\/search/);
  assert.match(reviews, /Consultar avaliações no Google/);
});
