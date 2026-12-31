import { expect, Page, Route } from '@playwright/test';
import { FakeOrbit } from './fake-orbit';

/** Keeps what a site is sent, and answers it with this page. */
export function keep(received: string[], body: string): (route: Route) => Promise<void> {
  return async (route) => {
    received.push(route.request().postDataBuffer()?.toString('utf-8') ?? '');
    await route.fulfill({ contentType: 'text/html', body });
  };
}

/** Fills in what an application on the site of a company needs: a made-up person, a preset and Orbit's address. */
export async function setUpCompanySites(options: Page, orbit: FakeOrbit): Promise<void> {
  await options.locator('#presetName').fill('.NET');
  await options.locator('#presetResume').setInputFiles({
    name: 'cv.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 made up'),
  });
  await options.locator('#presetForm button').click();
  await expect(options.locator('#presets li')).toHaveCount(1);
  const answers = {
    contact: { city: 'Lima', address: { state: 'SP' } },
    salaryExpectation: { clt: 5000, pj: 7000, whenContractTypeIsUnknown: 6000 },
    customAnswers: [{ question: 'Aceita viajar?', answer: 'Sim' }],
  };
  await options.locator('#import').setInputFiles({
    name: 'answers.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(answers)),
  });
  await expect(options.locator('#city')).toHaveValue('Lima');
  await options.locator('#contact-name').fill('Ana Souza');
  await options.locator('#contact-email').fill('ana@example.com');
  await options.locator('#contact-phone').fill('(11) 99999-0000');
  await options.locator('#acceptsPrivacyTerms').check();
  await options.locator('#contactForm button').click();
  await options.locator('#address').fill(await orbit.start());
  await options.locator('#token').fill('test-token');
  await options.locator('#orbitForm button').click();
  await expect(options.locator('#token')).toHaveValue('');
}
