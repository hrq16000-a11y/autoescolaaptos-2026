/**
 * Validate JSON-LD already present in HTML. No network, hydration, or fabricated
 * schema: SPA route-specific JSON-LD requires independent rendered-page QA.
 */
const nonEmpty = (value) => typeof value === "string" && value.trim().length > 0;
const httpsUrl = (value) => {
  try { return typeof value === "string" && new URL(value).protocol === "https:"; }
  catch { return false; }
};
const normalizeUrl = (value) => {
  const url = new URL(value);
  if (url.pathname === "/" && !url.search && !url.hash) return url.origin;
  return url.href;
};
const types = (node) => Array.isArray(node?.["@type"]) ? node["@type"] : [node?.["@type"]];

export function auditJsonLd(html, canonical) {
  const errors = [];
  const nodes = [];
  const ids = new Set();
  const singularTypes = new Set();
  const contexts = new Set(["https://schema.org", "https://schema.org/", "http://schema.org", "http://schema.org/"]);
  let scripts = 0;
  const visit = (value, context, label) => {
    if (Array.isArray(value)) {
      if (!value.length) errors.push(label + ": lista vazia.");
      value.forEach((item, index) => visit(item, context, label + "[" + index + "]"));
      return;
    }
    if (!value || typeof value !== "object") {
      errors.push(label + ": esperado objeto JSON-LD.");
      return;
    }
    const effectiveContext = value["@context"] ?? context;
    if (!contexts.has(effectiveContext)) errors.push(label + ": @context Schema.org ausente ou inválido.");
    if (Object.hasOwn(value, "@graph")) {
      if (!Array.isArray(value["@graph"]) || !value["@graph"].length) errors.push(label + ": @graph inválido ou vazio.");
      else visit(value["@graph"], effectiveContext, label + ".@graph");
      return;
    }
    nodes.push(value);
    const nodeTypes = types(value);
    if (!nodeTypes.length || nodeTypes.some((type) => !nonEmpty(type))) errors.push(label + ": @type ausente ou inválido.");
    if (value["@id"] !== undefined) {
      const id = value["@id"];
      if (!httpsUrl(id)) errors.push(label + ": @id deve ser URL HTTPS absoluta.");
      else if (ids.has(id)) errors.push(label + ": @id duplicado: " + id);
      else ids.add(id);
    }
    if (value.url !== undefined && !httpsUrl(value.url)) errors.push(label + ": url deve ser HTTPS absoluta.");
    for (const type of ["FAQPage", "BreadcrumbList"]) {
      if (!nodeTypes.includes(type)) continue;
      if (singularTypes.has(type)) errors.push(label + ": " + type + " duplicado.");
      singularTypes.add(type);
      if (value.url && httpsUrl(value.url) && httpsUrl(canonical) && normalizeUrl(value.url) !== normalizeUrl(canonical))
        errors.push(label + ": url diverge do canonical.");
    }
    if (nodeTypes.some((type) => ["Article", "BlogPosting", "NewsArticle"].includes(type))) {
      if (!nonEmpty(value.headline) || !nonEmpty(value.datePublished) || Number.isNaN(Date.parse(value.datePublished)))
        errors.push(label + ": Article sem headline ou data de publicação válida.");
      if (value.url && httpsUrl(value.url) && httpsUrl(canonical) && normalizeUrl(value.url) !== normalizeUrl(canonical))
        errors.push(label + ": Article url diverge do canonical.");
    }
    if (nodeTypes.includes("FAQPage")) {
      const names = new Set();
      if (!Array.isArray(value.mainEntity) || !value.mainEntity.length) errors.push(label + ": FAQPage sem perguntas.");
      else for (const question of value.mainEntity) {
        if (!types(question).includes("Question") || !nonEmpty(question?.name) || !types(question?.acceptedAnswer).includes("Answer") || !nonEmpty(question?.acceptedAnswer?.text)) {
          errors.push(label + ": pergunta/resposta FAQPage inválida.");
          continue;
        }
        const key = question.name.trim().toLocaleLowerCase("pt-BR");
        if (names.has(key)) errors.push(label + ": pergunta FAQPage duplicada.");
        names.add(key);
      }
    }
    if (nodeTypes.includes("BreadcrumbList")) {
      const trail = value.itemListElement;
      if (!Array.isArray(trail) || trail.length < 2) errors.push(label + ": BreadcrumbList exige ao menos dois itens.");
      else trail.forEach((item, index) => {
        if (!types(item).includes("ListItem") || item?.position !== index + 1 || !nonEmpty(item?.name))
          errors.push(label + ": item de navegação inválido.");
        const last = index === trail.length - 1;
        if ((!last || item?.item !== undefined) && !httpsUrl(item?.item)) errors.push(label + ": URL de breadcrumb inválida.");
        if (last && httpsUrl(item?.item) && httpsUrl(canonical) && normalizeUrl(item?.item) !== normalizeUrl(canonical))
          errors.push(label + ": breadcrumb final diverge do canonical.");
      });
    }
  };
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!/\btype\s*=\s*["']application\/ld\+json["']/i.test(match[1])) continue;
    const label = "JSON-LD #" + ++scripts;
    let value;
    try { value = JSON.parse(match[2]); }
    catch { errors.push(label + ": JSON inválido."); continue; }
    visit(value, undefined, label);
  }
  if (!scripts) errors.push("Nenhum script JSON-LD no HTML inicial.");
  return { scripts, nodes: nodes.length, errors };
}
