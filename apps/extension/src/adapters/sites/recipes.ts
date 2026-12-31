import { SiteName } from '../../domain/sites';

/** What sets the application form of one site apart. The parts are CSS selectors. */
export interface SiteRecipe {
  /** The box around the whole form. */
  readonly form: string;
  /** What holds the words of a question. */
  readonly titles: string;
  /** Fields that ask nothing: a part of another field or of the page. */
  readonly ignored?: string;
  /** The lists the site draws itself, by the part one presses to open them. */
  readonly lists?: string;
  /** The lists among them that show their options only after a search. */
  readonly searches?: string;
  /** The options of an open list. */
  readonly options: string;
  /** Where a list shows what was picked; without it, the list is a field and shows it as its value. */
  readonly picked?: string;
  /** Questions answered with a row of buttons. */
  readonly buttons?: string;
  /** Questions the site needs answered without marking them. */
  readonly required?: string;
  /** The file field of the resume. Without it the site uses the one of the user's account. */
  readonly resume?: string;
  /** Shown while the site reads the resume and fills in fields from it. */
  readonly resumeBusy?: string;
  /** The link on the job's page that leads to its form, where they are apart. */
  readonly begin?: string;
  /** The addresses that have the form, where `form` is on the other pages too. */
  readonly formAt?: RegExp;
  /** Where the site writes what is wrong with an answer. */
  readonly errors: string;
  /** The address of the site's sign-in page. */
  readonly signIn?: RegExp;
}

const LISTED = '[role=option]';

/** The forms as seen on 2026-12-29, except for Gupy's: it needs an account, so only its public code was read. */
export const RECIPES: Readonly<Record<SiteName, SiteRecipe>> = {
  InHire: {
    form: '[data-component-name=JobForm]',
    titles:
      'label[data-component-name=Label],[data-component-name=Flex]>span[data-component-name=Text]',
    ignored: '[name=phoneCountry]',
    lists: '.react-dropdown-select',
    searches: '[name=districtBr] .react-dropdown-select',
    options: LISTED,
    picked: '.react-dropdown-select-content',
    required: '#privacyPolicy',
    resume: 'input[type=file][name=resume]',
    errors: '[data-component-name=AssistiveContent]',
  },
  Greenhouse: {
    form: '#application-form',
    titles: '.label',
    ignored: '.iti__country-container',
    lists: '.select__control',
    searches: '#candidate-location,.select__control:has(#candidate-location)',
    options: '.select__option',
    picked: '.select__single-value,.select__multi-value__label',
    resume: '#resume',
    errors: '[id$="-error"]',
  },
  Lever: {
    form: '#application-form',
    titles: '.application-label',
    lists: '#location-input',
    searches: '#location-input',
    options: '.dropdown-results>*',
    resume: '#resume-upload-input',
    resumeBusy: '.resume-upload-working',
    begin: 'a.postings-btn[href*="/apply"]',
    errors: '.error-message',
  },
  Ashby: {
    form: '#form',
    titles: '.ashby-application-form-question-title',
    ignored:
      '.ashby-application-form-autofill-pane,.ashby-application-form-texting-consent-description',
    lists: 'input[role=combobox]',
    options: LISTED,
    buttons: '.ashby-application-form-input-yesno',
    resume: '#_systemfield_resume',
    begin: 'a[href$="/application"]',
    errors: '.ashby-application-form-failure-container,[class*="_error_"]',
  },
  Gupy: {
    form: 'main',
    titles: 'label,legend',
    lists: '[role=combobox]',
    options: LISTED,
    begin: 'a[data-testid=apply-link]',
    formAt: /\/candidates\/applications\//,
    errors: '[role=alert],[id$="-helper-text"]',
    signIn: /\/candidates\/signin|login\.gupy\.io/,
  },
};
