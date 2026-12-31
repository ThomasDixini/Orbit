import { FakeLinkedIn } from '../src/testing/fake-linkedin';
import { FakeLinkedInPosts } from '../src/testing/fake-linkedin-posts';

const ACME = { id: '7', company: 'Acme' };
const GLOBEX = { id: '8', company: 'Globex', address: 'https://jobs.lever.co/globex/2' };
const jobPage = /\/jobs\/view\/(\d+)/.exec(location.pathname)?.[1];

function drawJob(id: string): void {
  const site = new FakeLinkedIn([[]]);
  site.openJobPage(id === ACME.id ? ACME : GLOBEX);
  // The page is closed once the application is over, so it tells the test what it was sent.
  const told = setInterval(() => {
    if (site.sent.length === 0) return;
    clearInterval(told);
    void fetch('/sent', { method: 'POST', body: JSON.stringify(site.sent) });
  }, 20);
}

function drawPosts(): FakeLinkedInPosts {
  return new FakeLinkedInPosts([
    [
      { author: 'Bia', text: 'Vaga na InHire', links: ['https://acme.inhire.app/vagas/1/dev'] },
      { author: 'Caio', text: 'Vem para a Acme!', card: ACME },
    ],
    [
      { author: 'Davi', text: 'Vem para a Globex!', card: GLOBEX },
      { author: 'Eva', text: 'Vaga .NET. Envie o currículo para rh@initech.example' },
    ],
  ]);
}

if (jobPage === undefined) drawPosts();
else drawJob(jobPage);
