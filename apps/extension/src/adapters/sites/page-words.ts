import { all, isShown, textOf } from '../page/dom';

const SENT =
  /inscrição (feita|realizada|enviada) com sucesso|candidatura (foi )?(finalizada|enviada|realizada|concluída)|obrigad[oa] por (se candidatar|se inscrever|sua (candidatura|inscrição))|application (was |has been )?(successfully )?(submitted|received)|thank(s| you) for (applying|your application)/gi;
const APPLIED =
  /você já (se inscreveu|se candidatou|participa)|(you have|you've) already applied|already applied (to|for) this/i;
const CLOSED =
  /(vaga|inscrições|candidaturas?)( foi| foram| está| estão)? (encerrad|fechad|expirad|indisponíve)|vaga não (está mais|foi) (disponível|encontrada|aberta)|no longer (accepting|available|open)|(job|position|posting) (not found|is closed|has been filled|you requested was not found)|página não encontrada|page not found/i;
const FAILED =
  /erro ao enviar (a |sua )?(inscrição|candidatura)[^.]*|não foi possível concluir sua candidatura|there was (an error|a problem) (submitting|with) your application/i;
const UNFINISHED = /sem responder, a inscrição não é finalizada/i;
const RESUME_REFUSED = /tentar anexar o currículo novamente|arquivo (muito grande|inválido)/i;
// Only a check that asks for something is this tall: the ones that work unseen are a badge or off the page.
const CHECK_HEIGHT = 100;
const CHECKS =
  'iframe[src*="hcaptcha.com"],iframe[src*="recaptcha"][src*="bframe"],iframe[src*="challenges.cloudflare.com"]';

/** The words the user sees on the page. */
function words(): string {
  // innerText leaves hidden messages out; jsdom does not have it.
  return document.body.innerText ?? textOf(document.body);
}

/** How many times the page says the application went out; a job's own text may already hold such words. */
export function confirmations(): number {
  return words().match(SENT)?.length ?? 0;
}

/** Whether the page says the user applied to this job before. */
export function saysApplied(): boolean {
  return APPLIED.test(words());
}

/** Whether the page says the job takes no more applications. */
export function saysClosed(): boolean {
  return CLOSED.test(words());
}

/** What the page says when it could not take the application. */
export function failure(): string | undefined {
  return FAILED.exec(words())?.[0];
}

/** Whether the site took the application, but wants more answers than the extension sees. */
export function saysUnfinished(): boolean {
  return UNFINISHED.test(words());
}

/** Whether the site did not take the resume. */
export function refusesResume(): boolean {
  return RESUME_REFUSED.test(words());
}

/** Whether the site is asking the user to prove they are a person. The extension never answers it for them. */
export function asksForPerson(): boolean {
  return all<HTMLElement>(document, CHECKS).some((check) => {
    const { height, bottom } = check.getBoundingClientRect();
    return isShown(check) && height >= CHECK_HEIGHT && bottom > 0;
  });
}
