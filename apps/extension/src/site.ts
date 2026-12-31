import { ChromeStore } from './adapters/chrome/chrome-store';
import { RECIPES } from './adapters/sites/recipes';
import { readPosting } from './adapters/sites/posting';
import { SiteForm } from './adapters/sites/site-form';
import { siteOf } from './domain/sites';
import { SiteVisit } from './ui/site-visit';

const PLACE_CHECK_MS = 1000;

const site = siteOf(location.href);
if (site !== undefined) {
  const visit = new SiteVisit(
    new ChromeStore(),
    (watch) => new SiteForm(RECIPES[site], watch),
    () => readPosting(location.href),
  );
  // These sites change pages without loading a new one, so where the user is gets checked now and then.
  setInterval(() => visit.showWhereUseful(), PLACE_CHECK_MS);
  void visit.begin();
}
