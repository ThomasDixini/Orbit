import { FakeLinkedIn } from '../src/testing/fake-linkedin';

declare global {
  interface Window {
    site: FakeLinkedIn;
  }
}

window.site = new FakeLinkedIn([
  [
    { id: '1', company: 'Acme', address: 'https://acme.inhire.app/vagas/1/dev?source=linkedin' },
    { id: '2', company: 'Globex', address: 'https://jobs.lever.co/globex/2?source=linkedin' },
    { id: '3', company: 'Initech', address: 'https://careers.initech.example/3' },
    { id: '4', company: 'Umbrella', address: 'https://jobs.lever.co/globex/2' },
  ],
]);
