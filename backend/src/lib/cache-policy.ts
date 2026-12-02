/** Only feeds with reviewed publisher terms are eligible for cached summaries. */
export const ONS_RELEASE_FEED = 'https://www.ons.gov.uk/releasecalendar?highlight=true&limit=10&page=1&release-type=type-published&rss=&sort=date-newest';

export interface SummaryPolicy {
  id: 'ons-ogl-v3';
  attribution: string;
  license: string;
  licenseUrl: string;
}

const onsPolicy: SummaryPolicy = {
  id: 'ons-ogl-v3',
  attribution: '© Crown copyright, Office for National Statistics. Summaries may be shortened and formatting removed.',
  license: 'Open Government Licence v3.0',
  licenseUrl: 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
};

function canonicalUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    url.hash = '';
    url.searchParams.sort();
    return url.href;
  } catch { return null; }
}

export function summaryPolicyForFeed(url: string): SummaryPolicy | null {
  return canonicalUrl(url) === canonicalUrl(ONS_RELEASE_FEED) ? onsPolicy : null;
}

export function summaryPolicyForItem(feed: { url?: string; cacheSummaryAllowed?: boolean; summaryPolicy?: string }, itemUrl: string): SummaryPolicy | null {
  if (!feed.cacheSummaryAllowed || !feed.url) return null;
  const policy = summaryPolicyForFeed(feed.url);
  if (!policy || policy.id !== feed.summaryPolicy) return null;
  try {
    const url = new URL(itemUrl);
    return url.protocol === 'https:' && url.hostname === 'www.ons.gov.uk' && !url.username && !url.password && !url.port ? policy : null;
  } catch { return null; }
}
