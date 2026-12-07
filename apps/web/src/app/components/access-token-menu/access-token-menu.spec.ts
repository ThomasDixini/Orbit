import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AccessTokensGateway } from '../../core/access-tokens/access-tokens-gateway';
import { FakeAccessTokensGateway } from '../../core/access-tokens/fake-access-tokens-gateway';
import { UserNotices } from '../../core/notices/user-notices';
import { AccessTokenMenu } from './access-token-menu';

interface Rendered {
  readonly fixture: ComponentFixture<AccessTokenMenu>;
  readonly tokens: FakeAccessTokensGateway;
}

function render(): Rendered {
  const tokens = new FakeAccessTokensGateway();
  TestBed.configureTestingModule({
    providers: [{ provide: AccessTokensGateway, useValue: tokens }],
  });
  const fixture = TestBed.createComponent(AccessTokenMenu);
  fixture.detectChanges();
  return { fixture, tokens };
}

function element(fixture: ComponentFixture<AccessTokenMenu>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function open(fixture: ComponentFixture<AccessTokenMenu>): void {
  element(fixture).querySelector<HTMLButtonElement>('.toggle')!.click();
  fixture.detectChanges();
}

function createToken(fixture: ComponentFixture<AccessTokenMenu>, name: string): void {
  const input = element(fixture).querySelector<HTMLInputElement>('input.name')!;
  input.value = name;
  input.dispatchEvent(new Event('input'));
  fixture.detectChanges();
  element(fixture)
    .querySelector<HTMLFormElement>('form.create')!
    .dispatchEvent(new Event('submit'));
  fixture.detectChanges();
}

function tokenNames(fixture: ComponentFixture<AccessTokenMenu>): string[] {
  return [...element(fixture).querySelectorAll('.token-name')].map((name) =>
    name.textContent!.trim(),
  );
}

describe('AccessTokenMenu', () => {
  it('shows no panel until the toggle is clicked', () => {
    const { fixture } = render();

    expect(element(fixture).querySelector('.panel')).toBeNull();
  });

  it('shows the secret of a new token once, then lists the token by name', () => {
    const { fixture } = render();
    open(fixture);

    createToken(fixture, ' OpenBot ');
    const secret = element(fixture).querySelector<HTMLInputElement>('input.secret')!.value;
    element(fixture).querySelector<HTMLButtonElement>('.actions button:last-child')!.click();
    fixture.detectChanges();

    expect([secret, tokenNames(fixture)]).toEqual(['orbit_pat_secret-1', ['OpenBot']]);
    expect(element(fixture).querySelector('input.secret')).toBeNull();
  });

  it('does not create a token without a name', () => {
    const { fixture, tokens } = render();
    open(fixture);

    createToken(fixture, '   ');

    let listed = -1;
    tokens.list().subscribe((all) => (listed = all.length));
    expect(listed).toBe(0);
  });

  it('revokes a token and lists the rest', () => {
    const { fixture, tokens } = render();
    tokens.create('OpenBot').subscribe();
    tokens.create('Script').subscribe();
    open(fixture);

    element(fixture).querySelector<HTMLButtonElement>('.revoke')!.click();
    fixture.detectChanges();

    expect(tokenNames(fixture)).toEqual(['Script']);
  });

  it('tells the user when the tokens cannot be loaded', () => {
    const { fixture, tokens } = render();
    const notices = TestBed.inject(UserNotices);
    tokens.failure = new HttpErrorResponse({ status: 500 });

    open(fixture);

    expect(notices.message()).toBeDefined();
  });
});
