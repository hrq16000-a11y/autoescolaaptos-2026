import type { ServicoData } from "../data/servicosData";

/** Use only editorial service facts. Quotes and availability are confirmed in the existing contact flow. */
export function getServicoJsonLd(data: Pick<ServicoData, "slug" | "badge" | "serviceType" | "metaDescription" | "faqs">) {
  const url = `https://autoescolaaptos.com.br/${data.slug}`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Service",
        "@id": `${url}#service`,
        url,
        name: data.serviceType,
        serviceType: data.serviceType,
        description: data.metaDescription,
        provider: {
          "@id": "https://autoescolaaptos.com.br/#business",
          "@type": "DrivingSchool",
          name: "Autoescola APTOS",
          telephone: "+554133833627",
          address: {
            "@type": "PostalAddress",
            addressLocality: "São José dos Pinhais",
            addressRegion: "PR",
            addressCountry: "BR",
          },
        },
        areaServed: { "@type": "City", name: "São José dos Pinhais" },
      },
      {
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        url,
        mainEntity: data.faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${url}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Início", item: "https://autoescolaaptos.com.br/" },
          { "@type": "ListItem", position: 2, name: "Autoescola SJP", item: "https://autoescolaaptos.com.br/autoescola-sao-jose-dos-pinhais" },
          { "@type": "ListItem", position: 3, name: data.badge, item: url },
        ],
      },
    ],
  };
}
