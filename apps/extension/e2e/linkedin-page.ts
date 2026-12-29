import { choiceField, FakeLinkedIn, typedField } from '../src/testing/fake-linkedin';

declare global {
  interface Window {
    site: FakeLinkedIn;
  }
}

const RESUMES = { storedResumes: ['old.pdf'] };

window.site = new FakeLinkedIn([
  [
    {
      id: '1',
      company: 'Acme',
      pages: [RESUMES, typedField('years', 'Há quantos anos você usa C#?')],
    },
    { id: '2', company: 'Globex', pages: [RESUMES, choiceField('kafka', 'Usa Kafka?')] },
  ],
  [{ id: '3', company: 'Initech', applied: true }],
]);
