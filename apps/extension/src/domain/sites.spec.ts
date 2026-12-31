import { describe, expect, it } from 'vitest';
import {
  canApplyAt,
  formAddress,
  hostOf,
  isShortLink,
  jobKey,
  linkedInJobAddress,
  linkedInJobId,
  siteOf,
} from './sites';

describe('siteOf', () => {
  it.each([
    ['https://acme.inhire.app/vagas/1/dev', 'InHire'],
    ['https://acme.gupy.io/jobs/7', 'Gupy'],
    ['https://job-boards.greenhouse.io/acme/jobs/1', 'Greenhouse'],
    ['https://boards.eu.greenhouse.io/acme/jobs/1', 'Greenhouse'],
    ['https://jobs.lever.co/acme/1', 'Lever'],
    ['https://jobs.ashbyhq.com/acme/1', 'Ashby'],
  ])('knows %s as %s', (address, site) => {
    expect(siteOf(address)).toBe(site);
  });

  it.each([
    'https://careers.acme.com/1',
    'https://jobs.lever.co.evil.com/1',
    'javascript://acme.inhire.app/%0aalert(1)',
    'not an address',
  ])('does not know %s', (address) => {
    expect(siteOf(address)).toBeUndefined();
  });
});

describe('jobKey', () => {
  it.each([
    ['https://jobs.lever.co/acme/1/apply?lever-source=LinkedIn', 'jobs.lever.co/acme/1'],
    ['https://acme.gupy.io/jobs/7/?jobBoardSource=gupy_public_page#top', 'acme.gupy.io/jobs/7'],
    ['https://acme.com/jobs?id=7&utm_source=x', 'acme.com/jobs?id=7'],
    ['not an address', 'not an address'],
  ])('sees %s as %s', (address, key) => {
    expect(jobKey(address)).toBe(key);
  });
});

describe('formAddress', () => {
  it.each([
    ['https://jobs.lever.co/acme/1?source=x', 'https://jobs.lever.co/acme/1/apply'],
    ['https://jobs.lever.co/acme/1/apply', 'https://jobs.lever.co/acme/1/apply'],
    ['https://jobs.ashbyhq.com/acme/1/', 'https://jobs.ashbyhq.com/acme/1/application'],
    ['https://acme.inhire.app/vagas/1?source=x', 'https://acme.inhire.app/vagas/1?source=x'],
  ])('has the form of %s at %s', (address, expected) => {
    expect(formAddress(address)).toBe(expected);
  });
});

describe('linkedInJobId', () => {
  it.each([
    ['https://www.linkedin.com/jobs/view/4495729125/?trackingId=x', '4495729125'],
    ['https://br.linkedin.com/jobs/view/dev-net-at-acme-7', '7'],
    ['https://www.linkedin.com/jobs/search/?currentJobId=7', undefined],
    ['https://www.linkedin.com.evil.com/jobs/view/7', undefined],
    ['', undefined],
  ])('finds in "%s" the job %s', (address, id) => {
    expect(linkedInJobId(address)).toBe(id);
  });

  it('is the number its own address is made of', () => {
    expect(linkedInJobId(linkedInJobAddress('7'))).toBe('7');
  });
});

describe('canApplyAt', () => {
  it.each([
    ['https://www.linkedin.com/jobs/view/7/', true],
    ['https://acme.gupy.io/jobs/7', true],
    ['https://careers.acme.com/7', false],
  ])('answers for %s: %s', (address, expected) => {
    expect(canApplyAt(address)).toBe(expected);
  });
});

describe('isShortLink', () => {
  it('knows the ones LinkedIn makes', () => {
    expect([isShortLink('https://lnkd.in/dAb'), isShortLink('https://bit.ly/dAb')]).toEqual([
      true,
      false,
    ]);
  });
});

describe('hostOf', () => {
  it('is empty for what is no address', () => {
    expect([hostOf('https://Acme.gupy.io/jobs/7'), hostOf('')]).toEqual(['acme.gupy.io', '']);
  });
});
