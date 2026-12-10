import {
  ApplicationConfig,
  ErrorHandler,
  inject,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { TitleStrategy, provideRouter, withViewTransitions } from '@angular/router';
import { routes } from './app.routes';
import { provideLanguage } from './core/i18n/locale-provider';
import { animateModuleSwitch } from './core/modules/module-view-transition';
import { NET_WORTH_HISTORY } from './core/finances/net-worth-store';
import { DemoFinances } from './core/finances/demo/demo-finances';
import {
  DemoAccountStatementsGateway,
  DemoBillsGateway,
  DemoFinanceReferencesGateway,
  DemoIncomeSplitGateway,
  DemoInvestmentsGateway,
  DemoTransactionsGateway,
} from './core/finances/demo/demo-gateways';
import { applyDemoFromAddress, isDemoMode } from './core/finances/demo/demo-mode';
import {
  DemoBlockOutcomesGateway,
  DemoCategoriesGateway,
  DemoGoalsGateway,
  DemoRoutineRotationGateway,
  DemoRoutinesGateway,
  DemoTasksGateway,
} from './core/routines/demo/demo-routines-gateways';
import { DemoNotesGateway } from './core/routines/demo/demo-notes';
import { HttpRoutineRotationGateway } from './core/routines/http-routine-rotation-gateway';
import { RoutineRotationGateway } from './core/routines/routine-rotation-gateway';
import { TranslatedTitleStrategy } from './core/i18n/translated-title-strategy';
import { NoticeErrorHandler } from './core/notices/notice-error-handler';
import { CategoriesGateway } from './core/routines/categories-gateway';
import { GoalsGateway } from './core/routines/goals-gateway';
import { HttpCategoriesGateway } from './core/routines/http-categories-gateway';
import { HttpGoalsGateway } from './core/routines/http-goals-gateway';
import { HttpRoutinesGateway } from './core/routines/http-routines-gateway';
import { BlockOutcomesGateway } from './core/routines/block-outcomes-gateway';
import { HttpBlockOutcomesGateway } from './core/routines/http-block-outcomes-gateway';
import { HttpNotesGateway } from './core/routines/http-notes-gateway';
import { HttpTasksGateway } from './core/routines/http-tasks-gateway';
import { NotesGateway } from './core/routines/notes-gateway';
import { RoutinesGateway } from './core/routines/routines-gateway';
import { TasksGateway } from './core/routines/tasks-gateway';
import {
  HttpFinanceReferencesGateway,
  HttpTransactionsGateway,
} from './core/finances/http-transactions-gateway';
import {
  FinanceReferencesGateway,
  TransactionsGateway,
} from './core/finances/transactions-gateway';
import { AccountStatementsGateway } from './core/finances/account-statements-gateway';
import { HttpAccountStatementsGateway } from './core/finances/http-account-statements-gateway';
import { HttpIncomeSplitGateway } from './core/finances/http-income-split-gateway';
import { IncomeSplitGateway } from './core/finances/income-split-gateway';
import { BillsGateway } from './core/finances/bills-gateway';
import { DemoInvestmentNotesGateway } from './core/finances/demo/demo-investment-notes';
import { HttpInvestmentNotesGateway } from './core/finances/http-investment-notes-gateway';
import { InvestmentNotesGateway } from './core/finances/investment-notes-gateway';
import { DemoInvestmentAnalysesGateway } from './core/finances/demo/demo-investment-analyses';
import { HttpInvestmentAnalysesGateway } from './core/finances/http-investment-analyses-gateway';
import { InvestmentAnalysesGateway } from './core/finances/investment-analyses-gateway';
import { DemoPeriodRatesGateway } from './core/finances/demo/demo-period-rates';
import { HttpPeriodRatesGateway } from './core/finances/http-period-rates-gateway';
import { PeriodRatesGateway } from './core/finances/period-rates-gateway';
import { HttpInvestmentsGateway } from './core/finances/http-investments-gateway';
import { InvestmentsGateway } from './core/finances/investments-gateway';
import { HttpBillsGateway } from './core/finances/http-bills-gateway';
import { DemoSinkingFundsGateway } from './core/finances/demo/demo-sinking-funds';
import { HttpSinkingFundsGateway } from './core/finances/http-sinking-funds-gateway';
import { SinkingFundsGateway } from './core/finances/sinking-funds-gateway';
import { DemoJobsGateway } from './core/jobs/demo-jobs-gateway';
import { HttpJobsGateway } from './core/jobs/http-jobs-gateway';
import { JobsGateway } from './core/jobs/jobs-gateway';
import { DemoJobPostingsGateway } from './core/jobs/demo-job-postings-gateway';
import { HttpJobPostingsGateway } from './core/jobs/http-job-postings-gateway';
import { JobPostingsGateway } from './core/jobs/job-postings-gateway';
import { AccessTokensGateway } from './core/access-tokens/access-tokens-gateway';
import { HttpAccessTokensGateway } from './core/access-tokens/http-access-tokens-gateway';
import { BackupGateway } from './core/backups/backup-gateway';
import { HttpBackupGateway } from './core/backups/http-backup-gateway';
import { AuthGateway } from './core/auth/auth-gateway';
import { HttpAuthGateway } from './core/auth/http-auth-gateway';
import { authInterceptor } from './core/auth/auth-interceptor';
import { loadingInterceptor } from './core/loading/loading-interceptor';

// A link with ?demo=on (or off) switches the made-up data before the gateways are chosen.
applyDemoFromAddress(globalThis.location?.search ?? '');
const isDemo = isDemoMode();

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withInterceptors([loadingInterceptor, authInterceptor])),
    provideRouter(routes, withViewTransitions({ onViewTransitionCreated: animateModuleSwitch })),
    provideLanguage(),
    { provide: TitleStrategy, useClass: TranslatedTitleStrategy },
    { provide: ErrorHandler, useClass: NoticeErrorHandler },
    {
      provide: CategoriesGateway,
      useClass: isDemo ? DemoCategoriesGateway : HttpCategoriesGateway,
    },
    { provide: GoalsGateway, useClass: isDemo ? DemoGoalsGateway : HttpGoalsGateway },
    { provide: RoutinesGateway, useClass: isDemo ? DemoRoutinesGateway : HttpRoutinesGateway },
    {
      provide: RoutineRotationGateway,
      useClass: isDemo ? DemoRoutineRotationGateway : HttpRoutineRotationGateway,
    },
    { provide: TasksGateway, useClass: isDemo ? DemoTasksGateway : HttpTasksGateway },
    { provide: NotesGateway, useClass: isDemo ? DemoNotesGateway : HttpNotesGateway },
    {
      provide: BlockOutcomesGateway,
      useClass: isDemo ? DemoBlockOutcomesGateway : HttpBlockOutcomesGateway,
    },
    {
      provide: TransactionsGateway,
      useClass: isDemo ? DemoTransactionsGateway : HttpTransactionsGateway,
    },
    {
      provide: FinanceReferencesGateway,
      useClass: isDemo ? DemoFinanceReferencesGateway : HttpFinanceReferencesGateway,
    },
    {
      provide: AccountStatementsGateway,
      useClass: isDemo ? DemoAccountStatementsGateway : HttpAccountStatementsGateway,
    },
    {
      provide: IncomeSplitGateway,
      useClass: isDemo ? DemoIncomeSplitGateway : HttpIncomeSplitGateway,
    },
    { provide: BillsGateway, useClass: isDemo ? DemoBillsGateway : HttpBillsGateway },
    {
      provide: SinkingFundsGateway,
      useClass: isDemo ? DemoSinkingFundsGateway : HttpSinkingFundsGateway,
    },
    {
      provide: InvestmentsGateway,
      useClass: isDemo ? DemoInvestmentsGateway : HttpInvestmentsGateway,
    },
    {
      provide: InvestmentNotesGateway,
      useClass: isDemo ? DemoInvestmentNotesGateway : HttpInvestmentNotesGateway,
    },
    {
      provide: InvestmentAnalysesGateway,
      useClass: isDemo ? DemoInvestmentAnalysesGateway : HttpInvestmentAnalysesGateway,
    },
    {
      provide: PeriodRatesGateway,
      useClass: isDemo ? DemoPeriodRatesGateway : HttpPeriodRatesGateway,
    },
    { provide: JobsGateway, useClass: isDemo ? DemoJobsGateway : HttpJobsGateway },
    {
      provide: JobPostingsGateway,
      useClass: isDemo ? DemoJobPostingsGateway : HttpJobPostingsGateway,
    },
    { provide: BackupGateway, useClass: HttpBackupGateway },
    { provide: AccessTokensGateway, useClass: HttpAccessTokensGateway },
    // No auth backend yet: every request is accepted until one is built.
    { provide: AuthGateway, useClass: HttpAuthGateway },
    ...(isDemo
      ? [
          {
            provide: NET_WORTH_HISTORY,
            useFactory: () => {
              const demo = inject(DemoFinances);
              return () => demo.netWorthHistory();
            },
          },
        ]
      : []),
  ],
};
