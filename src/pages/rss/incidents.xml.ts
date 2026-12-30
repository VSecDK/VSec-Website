import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import type { APIContext } from 'astro';

export async function GET(context: APIContext) {
  const incidents = await getCollection('incidents');
  const sorted = incidents.sort((a, b) => {
    if (a.data.datePrecision === 'unknown' && b.data.datePrecision !== 'unknown') return 1;
    if (b.data.datePrecision === 'unknown' && a.data.datePrecision !== 'unknown') return -1;
    return b.data.date.valueOf() - a.data.date.valueOf();
  });

  return rss({
    title: 'VSec — Danish Cybersecurity Incidents',
    description: 'Curated Danish cybersecurity incidents tracked by the VSec community',
    site: context.site!.toString(),
    items: sorted.map(incident => ({
      title: `${incident.data.company} — ${incident.data.type}`,
      description: [
        incident.data.company,
        incident.data.sector && `Sector: ${incident.data.sector}`,
        incident.data.actor  && `Actor: ${incident.data.actor}`,
        `Type: ${incident.data.type}`,
        incident.data.dateLabel,
      ].filter(Boolean).join(' · '),
      pubDate: incident.data.datePrecision === 'day' ? incident.data.date : undefined,
      link: `/incidents/${incident.id}/`,
    })),
    customData: `<language>en-gb</language>`,
  });
}
