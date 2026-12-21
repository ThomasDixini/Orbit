using Microsoft.Data.Sqlite;

namespace Orbit.Api.Infrastructure.Sqlite;

/// <summary>
/// Creates the tables on startup; every statement is safe to run on an existing database. Every table that
/// holds a person's records has a leading <c>user_id</c> column, which is part of its primary key and of
/// every foreign key between such tables, so two people can use the same id and a row can only ever
/// point at a row of its own owner.
/// </summary>
internal static class SqliteSchema
{
    /// <summary>
    /// Stamped in SQLite's <c>application_id</c> header field so a restore can tell an Orbit database from
    /// any other SQLite file. It spells "Budg", from when the app was named Budgeter; it stays so backups
    /// taken back then can still be restored.
    /// </summary>
    public const int ApplicationId = 0x42756467;

    /// <summary>
    /// The <c>user_version</c> of a database in the current shape: 1-3 are the single-owner steps of
    /// <see cref="SqliteMigrations"/>, 4 is the move to one owner per row.
    /// </summary>
    public const int CurrentVersion = 4;

    /// <summary>The tables that hold a user's records, parents before the tables that point at them.</summary>
    public static readonly string[] UserTables =
    [
        "categories", "goals", "goal_progress", "routines", "routine_blocks", "routine_rotation",
        "routine_rotation_steps", "routine_rotation_step_routines", "tasks", "task_completions", "block_outcomes", "block_extensions", "block_advances",
        "finance_categories", "accounts", "transactions", "card_payments", "bills", "sinking_funds", "sinking_fund_closures", "investments",
        "investment_trades", "investment_incomes", "investment_balance_entries", "investment_month_prices", "investment_notes", "investment_analyses", "period_rates", "income_split", "income_split_parts",
        "income_split_categories", "income_split_moves", "notes",
        "job_applications", "job_requirements", "job_status_changes", "owned_skills",
        "job_postings", "job_posting_requirements",
    ];

    /// <summary>
    /// The outcomes of routine blocks. There is deliberately no foreign key to <c>routines</c>: deleting a
    /// routine must not delete the days it was done on, so each row keeps the names it was recorded with.
    /// </summary>
    internal const string BlockOutcomesTable = """
        CREATE TABLE IF NOT EXISTS block_outcomes (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            routine_id TEXT NOT NULL,
            block_id TEXT NOT NULL,
            date TEXT NOT NULL,
            kind TEXT NOT NULL,
            at TEXT NOT NULL,
            block_name TEXT NULL,
            routine_name TEXT NULL,
            category_id TEXT NULL,
            PRIMARY KEY (user_id, routine_id, block_id, date)
        );
        """;

    /// <summary>
    /// Payments of card invoices. A payment comes either from one of the person's bank accounts
    /// (<c>from_account_id</c>) or from someone else (<c>paid_by</c>, who paid it), never both.
    /// </summary>
    internal const string CardPaymentsTable = """
        CREATE TABLE IF NOT EXISTS card_payments (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            card_id TEXT NOT NULL,
            from_account_id TEXT NULL,
            paid_by TEXT NULL,
            date TEXT NOT NULL,
            amount_cents INTEGER NOT NULL,
            PRIMARY KEY (user_id, id),
            FOREIGN KEY (user_id, card_id) REFERENCES accounts (user_id, id),
            FOREIGN KEY (user_id, from_account_id) REFERENCES accounts (user_id, id)
        );
        """;

    private const string CreateTables = $"""
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            email TEXT NOT NULL UNIQUE COLLATE NOCASE,
            name TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS categories (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            name TEXT NOT NULL,
            color TEXT NOT NULL,
            PRIMARY KEY (user_id, id)
        );
        CREATE TABLE IF NOT EXISTS goals (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            category_id TEXT NOT NULL,
            title TEXT NOT NULL,
            type TEXT NOT NULL,
            period TEXT NOT NULL,
            target INTEGER NOT NULL,
            done INTEGER NOT NULL DEFAULT 0,
            unit TEXT NULL,
            deadline TEXT NULL,
            tracking TEXT NOT NULL DEFAULT 'manual',
            archived_on TEXT NULL,
            week_targets TEXT NOT NULL DEFAULT '',
            PRIMARY KEY (user_id, id),
            FOREIGN KEY (user_id, category_id) REFERENCES categories (user_id, id)
        );
        CREATE INDEX IF NOT EXISTS ix_goals_category_id ON goals (user_id, category_id);
        CREATE TABLE IF NOT EXISTS goal_progress (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            event_id TEXT NOT NULL,
            goal_id TEXT NOT NULL,
            date TEXT NOT NULL,
            amount INTEGER NOT NULL,
            source TEXT NOT NULL,
            source_ref TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (user_id, event_id),
            FOREIGN KEY (user_id, goal_id) REFERENCES goals (user_id, id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS ix_goal_progress_goal_date ON goal_progress (user_id, goal_id, date);
        CREATE INDEX IF NOT EXISTS ix_goal_progress_source ON goal_progress (user_id, source, source_ref, date);
        CREATE TABLE IF NOT EXISTS routines (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            name TEXT NOT NULL,
            days TEXT NOT NULL,
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL,
            PRIMARY KEY (user_id, id)
        );
        CREATE TABLE IF NOT EXISTS routine_blocks (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            routine_id TEXT NOT NULL,
            id TEXT NOT NULL,
            position INTEGER NOT NULL,
            name TEXT NOT NULL,
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL,
            category_id TEXT NULL,
            days TEXT NOT NULL DEFAULT '',
            PRIMARY KEY (user_id, routine_id, id),
            FOREIGN KEY (user_id, routine_id) REFERENCES routines (user_id, id) ON DELETE CASCADE,
            FOREIGN KEY (user_id, category_id) REFERENCES categories (user_id, id)
        );
        CREATE INDEX IF NOT EXISTS ix_routine_blocks_category_id ON routine_blocks (user_id, category_id);
        CREATE TABLE IF NOT EXISTS routine_rotation (
            user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
            starts_on TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS routine_rotation_steps (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            position INTEGER NOT NULL,
            routine_id TEXT NOT NULL,
            weeks INTEGER NOT NULL,
            PRIMARY KEY (user_id, position),
            FOREIGN KEY (user_id, routine_id) REFERENCES routines (user_id, id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS ix_routine_rotation_steps_routine ON routine_rotation_steps (user_id, routine_id);
        CREATE TABLE IF NOT EXISTS routine_rotation_step_routines (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            position INTEGER NOT NULL,
            slot INTEGER NOT NULL,
            routine_id TEXT NOT NULL,
            PRIMARY KEY (user_id, position, slot),
            FOREIGN KEY (user_id, position) REFERENCES routine_rotation_steps (user_id, position) ON DELETE CASCADE,
            FOREIGN KEY (user_id, routine_id) REFERENCES routines (user_id, id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS ix_routine_rotation_step_routines_routine
            ON routine_rotation_step_routines (user_id, routine_id);
        CREATE TABLE IF NOT EXISTS tasks (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            title TEXT NOT NULL,
            category_id TEXT NULL,
            repeat TEXT NOT NULL,
            days TEXT NOT NULL,
            date TEXT NULL,
            block_id TEXT NULL,
            PRIMARY KEY (user_id, id),
            FOREIGN KEY (user_id, category_id) REFERENCES categories (user_id, id)
        );
        CREATE TABLE IF NOT EXISTS task_completions (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            task_id TEXT NOT NULL,
            date TEXT NOT NULL,
            PRIMARY KEY (user_id, task_id, date),
            FOREIGN KEY (user_id, task_id) REFERENCES tasks (user_id, id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS ix_task_completions_date ON task_completions (user_id, date);
        CREATE TABLE IF NOT EXISTS notes (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            kind TEXT NOT NULL,
            title TEXT NOT NULL,
            body TEXT NOT NULL,
            status TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            PRIMARY KEY (user_id, id)
        );
        CREATE INDEX IF NOT EXISTS ix_notes_updated_at ON notes (user_id, updated_at);
        {SqliteJobsSchema.Tables}
        {SqliteAccessTokensSchema.Tables}
        {BlockOutcomesTable}
        CREATE INDEX IF NOT EXISTS ix_block_outcomes_date ON block_outcomes (user_id, date);
        CREATE TABLE IF NOT EXISTS block_extensions (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            routine_id TEXT NOT NULL,
            block_id TEXT NOT NULL,
            date TEXT NOT NULL,
            minutes INTEGER NOT NULL,
            PRIMARY KEY (user_id, routine_id, block_id, date)
        );
        CREATE INDEX IF NOT EXISTS ix_block_extensions_date ON block_extensions (user_id, date);
        CREATE TABLE IF NOT EXISTS block_advances (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            routine_id TEXT NOT NULL,
            block_id TEXT NOT NULL,
            date TEXT NOT NULL,
            minutes INTEGER NOT NULL,
            PRIMARY KEY (user_id, routine_id, block_id, date)
        );
        CREATE INDEX IF NOT EXISTS ix_block_advances_date ON block_advances (user_id, date);
        CREATE TABLE IF NOT EXISTS finance_categories (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            name TEXT NOT NULL,
            kind TEXT NOT NULL DEFAULT 'Regular',
            PRIMARY KEY (user_id, id)
        );
        CREATE TABLE IF NOT EXISTS accounts (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            name TEXT NOT NULL,
            kind TEXT NOT NULL,
            opening_balance_cents INTEGER NOT NULL DEFAULT 0,
            credit_limit_cents INTEGER NULL,
            closing_day INTEGER NULL,
            due_day INTEGER NULL,
            PRIMARY KEY (user_id, id)
        );
        CREATE TABLE IF NOT EXISTS transactions (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            date TEXT NOT NULL,
            description TEXT NOT NULL,
            category_id TEXT NOT NULL,
            account_id TEXT NOT NULL,
            amount_cents INTEGER NOT NULL,
            sinking_fund_id TEXT NULL,
            investment_id TEXT NULL,
            investment_quantity_billionths INTEGER NULL,
            investment_unit_price_cents INTEGER NULL,
            PRIMARY KEY (user_id, id),
            FOREIGN KEY (user_id, category_id) REFERENCES finance_categories (user_id, id),
            FOREIGN KEY (user_id, account_id) REFERENCES accounts (user_id, id)
        );
        CREATE INDEX IF NOT EXISTS ix_transactions_date ON transactions (user_id, date);
        CREATE INDEX IF NOT EXISTS ix_transactions_account_date ON transactions (user_id, account_id, date);
        {CardPaymentsTable}
        CREATE INDEX IF NOT EXISTS ix_card_payments_date ON card_payments (user_id, date);
        CREATE TABLE IF NOT EXISTS bills (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            kind TEXT NOT NULL,
            description TEXT NOT NULL,
            category_id TEXT NOT NULL,
            amount_cents INTEGER NOT NULL,
            due_date TEXT NOT NULL,
            settled_on TEXT NULL,
            settled_account_id TEXT NULL,
            series_id TEXT NULL,
            recurrence TEXT NULL,
            series_number INTEGER NULL,
            series_count INTEGER NULL,
            PRIMARY KEY (user_id, id),
            FOREIGN KEY (user_id, category_id) REFERENCES finance_categories (user_id, id)
        );
        CREATE INDEX IF NOT EXISTS ix_bills_due_date ON bills (user_id, due_date);
        CREATE INDEX IF NOT EXISTS ix_bills_settled_on ON bills (user_id, settled_on);
        CREATE TABLE IF NOT EXISTS sinking_funds (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            description TEXT NOT NULL,
            category_id TEXT NOT NULL,
            amount_cents INTEGER NOT NULL,
            schedule_kind TEXT NOT NULL,
            interval_months INTEGER NOT NULL,
            fixed_month INTEGER NULL,
            due_day INTEGER NOT NULL,
            next_due_date TEXT NOT NULL,
            PRIMARY KEY (user_id, id),
            FOREIGN KEY (user_id, category_id) REFERENCES finance_categories (user_id, id)
        );
        CREATE INDEX IF NOT EXISTS ix_sinking_funds_next_due_date ON sinking_funds (user_id, next_due_date);
        CREATE TABLE IF NOT EXISTS sinking_fund_closures (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            fund_id TEXT NOT NULL,
            due_date TEXT NOT NULL,
            amount_cents INTEGER NOT NULL,
            choice TEXT NULL,
            PRIMARY KEY (user_id, fund_id, due_date),
            FOREIGN KEY (user_id, fund_id) REFERENCES sinking_funds (user_id, id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS investments (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            name TEXT NOT NULL,
            kind TEXT NOT NULL,
            price_cents INTEGER NULL,
            priced_on TEXT NULL,
            risk TEXT NULL,
            tracking TEXT NOT NULL DEFAULT 'Trades',
            PRIMARY KEY (user_id, id)
        );
        CREATE TABLE IF NOT EXISTS investment_notes (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            investment_id TEXT NOT NULL,
            kind TEXT NOT NULL,
            date TEXT NOT NULL,
            text TEXT NOT NULL,
            PRIMARY KEY (user_id, id),
            FOREIGN KEY (user_id, investment_id) REFERENCES investments (user_id, id)
        );
        CREATE INDEX IF NOT EXISTS ix_investment_notes_investment ON investment_notes (user_id, investment_id, date);
        CREATE TABLE IF NOT EXISTS investment_analyses (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            investment_id TEXT NOT NULL,
            date TEXT NOT NULL,
            content TEXT NOT NULL,
            PRIMARY KEY (user_id, id),
            FOREIGN KEY (user_id, investment_id) REFERENCES investments (user_id, id)
        );
        CREATE INDEX IF NOT EXISTS ix_investment_analyses_investment ON investment_analyses (user_id, investment_id, date);
        CREATE TABLE IF NOT EXISTS period_rates (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            kind TEXT NOT NULL,
            month TEXT NOT NULL,
            basis_points INTEGER NOT NULL,
            PRIMARY KEY (user_id, kind, month)
        );
        CREATE TABLE IF NOT EXISTS investment_trades (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            investment_id TEXT NOT NULL,
            date TEXT NOT NULL,
            kind TEXT NOT NULL,
            quantity_billionths INTEGER NOT NULL,
            unit_price_cents INTEGER NOT NULL,
            PRIMARY KEY (user_id, id),
            FOREIGN KEY (user_id, investment_id) REFERENCES investments (user_id, id)
        );
        CREATE INDEX IF NOT EXISTS ix_investment_trades_investment ON investment_trades (user_id, investment_id, date);
        CREATE TABLE IF NOT EXISTS investment_incomes (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            investment_id TEXT NOT NULL,
            date TEXT NOT NULL,
            kind TEXT NOT NULL,
            amount_cents INTEGER NOT NULL,
            PRIMARY KEY (user_id, id),
            FOREIGN KEY (user_id, investment_id) REFERENCES investments (user_id, id)
        );
        CREATE INDEX IF NOT EXISTS ix_investment_incomes_investment ON investment_incomes (user_id, investment_id, date);
        CREATE TABLE IF NOT EXISTS investment_balance_entries (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            investment_id TEXT NOT NULL,
            date TEXT NOT NULL,
            kind TEXT NOT NULL,
            amount_cents INTEGER NOT NULL,
            PRIMARY KEY (user_id, id),
            FOREIGN KEY (user_id, investment_id) REFERENCES investments (user_id, id)
        );
        CREATE INDEX IF NOT EXISTS ix_investment_balance_entries_investment ON investment_balance_entries (user_id, investment_id, date);
        CREATE TABLE IF NOT EXISTS investment_month_prices (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            investment_id TEXT NOT NULL,
            month TEXT NOT NULL,
            price_cents INTEGER NOT NULL,
            PRIMARY KEY (user_id, investment_id, month),
            FOREIGN KEY (user_id, investment_id) REFERENCES investments (user_id, id)
        );
        CREATE TABLE IF NOT EXISTS cdi_rates (
            date TEXT PRIMARY KEY,
            daily_percent TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS month_end_prices (
            symbol TEXT NOT NULL,
            month TEXT NOT NULL,
            price_cents INTEGER NOT NULL,
            PRIMARY KEY (symbol, month)
        );
        CREATE TABLE IF NOT EXISTS income_split (
            user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
            base_income_cents INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS income_split_parts (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            position INTEGER NOT NULL,
            name TEXT NOT NULL,
            percent INTEGER NOT NULL,
            color INTEGER NOT NULL,
            PRIMARY KEY (user_id, id)
        );
        CREATE TABLE IF NOT EXISTS income_split_categories (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            category_id TEXT NOT NULL,
            part_id TEXT NOT NULL,
            position INTEGER NOT NULL,
            PRIMARY KEY (user_id, category_id),
            FOREIGN KEY (user_id, category_id) REFERENCES finance_categories (user_id, id) ON DELETE CASCADE,
            FOREIGN KEY (user_id, part_id) REFERENCES income_split_parts (user_id, id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS ix_income_split_categories_part ON income_split_categories (user_id, part_id);
        CREATE TABLE IF NOT EXISTS income_split_moves (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            month TEXT NOT NULL,
            from_part_id TEXT NOT NULL,
            to_part_id TEXT NOT NULL,
            amount_cents INTEGER NOT NULL,
            PRIMARY KEY (user_id, id)
        );
        CREATE INDEX IF NOT EXISTS ix_income_split_moves_month ON income_split_moves (user_id, month);
        """;

    /// <summary>
    /// Creates any missing table or index. A database from before accounts existed (one that has tables but
    /// no <c>users</c>) first goes through the single-owner steps, then every row it holds is given to a
    /// placeholder owner that the first person to sign up takes over.
    /// </summary>
    /// <example><code>await SqliteSchema.EnsureCreatedAsync(connection, ct);</code></example>
    public static async Task EnsureCreatedAsync(SqliteConnection connection, CancellationToken cancellationToken)
    {
        if (await SqliteMultiUserMigration.IsNeededAsync(connection, cancellationToken))
        {
            await SqliteLegacySchema.EnsureCreatedAsync(connection, cancellationToken);
            await SqliteQuantityMigration.ScaleToBillionthsAsync(connection, cancellationToken);
            await SqliteMultiUserMigration.ApplyAsync(connection, CreateTables, cancellationToken);
        }
        await SqliteQuantityMigration.ScaleToBillionthsAsync(connection, cancellationToken);
        await SqliteHistoryMigration.DetachBlockOutcomesAsync(connection, cancellationToken);
        await SqliteFinanceMigration.AllowPaymentsByOthersAsync(connection, cancellationToken);
        await SqliteCommands.ExecuteAsync(connection, CreateTables, cancellationToken);
        await SqliteFinanceMigration.AddCategoryKindAsync(connection, cancellationToken);
        await SqliteFinanceMigration.AddTransactionLinksAsync(connection, cancellationToken);
        await AddInvestmentRiskColumnAsync(connection, cancellationToken);
        await AddInvestmentTrackingColumnAsync(connection, cancellationToken);
        await AddTaskBlockColumnAsync(connection, cancellationToken);
        await AddGoalWeekTargetsColumnAsync(connection, cancellationToken);
        await AddBlockDaysColumnAsync(connection, cancellationToken);
        await SqliteHistoryMigration.KeepHistoryAsync(connection, cancellationToken);
        await SqliteCommands.ExecuteAsync(connection, $"PRAGMA application_id = {ApplicationId}", cancellationToken);
        await SqliteCommands.ExecuteAsync(connection, $"PRAGMA user_version = {CurrentVersion}", cancellationToken);
    }

    // A column added to a table that already exists: CREATE TABLE IF NOT EXISTS leaves older databases
    // without it, and nothing else would add it. Checked every start, so no version bump is needed.
    private static async Task AddInvestmentTrackingColumnAsync(
        SqliteConnection connection, CancellationToken cancellationToken)
    {
        if (await SqliteMigrations.HasColumnAsync(connection, "investments", "tracking", cancellationToken)) return;
        await SqliteCommands.ExecuteAsync(
            connection, "ALTER TABLE investments ADD COLUMN tracking TEXT NOT NULL DEFAULT 'Trades'", cancellationToken);
    }

    private static async Task AddTaskBlockColumnAsync(
        SqliteConnection connection, CancellationToken cancellationToken)
    {
        if (await SqliteMigrations.HasColumnAsync(connection, "tasks", "block_id", cancellationToken)) return;
        await SqliteCommands.ExecuteAsync(
            connection, "ALTER TABLE tasks ADD COLUMN block_id TEXT NULL", cancellationToken);
    }

    private static async Task AddGoalWeekTargetsColumnAsync(
        SqliteConnection connection, CancellationToken cancellationToken)
    {
        if (await SqliteMigrations.HasColumnAsync(connection, "goals", "week_targets", cancellationToken)) return;
        await SqliteCommands.ExecuteAsync(
            connection, "ALTER TABLE goals ADD COLUMN week_targets TEXT NOT NULL DEFAULT ''", cancellationToken);
    }

    private static async Task AddBlockDaysColumnAsync(
        SqliteConnection connection, CancellationToken cancellationToken)
    {
        if (await SqliteMigrations.HasColumnAsync(connection, "routine_blocks", "days", cancellationToken)) return;
        await SqliteCommands.ExecuteAsync(
            connection, "ALTER TABLE routine_blocks ADD COLUMN days TEXT NOT NULL DEFAULT ''", cancellationToken);
    }

    private static async Task AddInvestmentRiskColumnAsync(
        SqliteConnection connection, CancellationToken cancellationToken)
    {
        if (await SqliteMigrations.HasColumnAsync(connection, "investments", "risk", cancellationToken)) return;
        await SqliteCommands.ExecuteAsync(
            connection, "ALTER TABLE investments ADD COLUMN risk TEXT NULL", cancellationToken);
    }
}
