using Orbit.Api.Infrastructure.Sqlite;
using Shouldly;

namespace Orbit.Api.Tests.Infrastructure;

/// <summary>Finance tables from before transfers and payments by others are brought up to date on start.</summary>
public sealed class SqliteFinanceMigrationTests : IDisposable
{
    private readonly TemporarySqliteDatabase _database = new();
    private readonly SqliteConnectionFactory _connections;

    public SqliteFinanceMigrationTests()
    {
        _connections = new SqliteConnectionFactory(_database.ConnectionString, new MovableCurrentUser());
    }

    public void Dispose() => _database.Dispose();

    private async Task MigrateAsync()
    {
        await using var connection = await _connections.OpenAsync(CancellationToken.None);
        await SqliteSchema.EnsureCreatedAsync(connection, CancellationToken.None);
    }

    private async Task RunAsync(string sql)
    {
        await using var connection = await _connections.OpenAsync(CancellationToken.None);
        await SqliteCommands.ExecuteAsync(connection, sql, CancellationToken.None);
    }

    private async Task<long> CountAsync(string sql)
    {
        await using var connection = await _connections.OpenAsync(CancellationToken.None);
        return (await SqliteCommands.QueryAsync(connection, sql, reader => reader.GetInt64(0), CancellationToken.None))[0];
    }

    // The card_payments table as it was while every payment came from a bank account.
    private const string OldCardPayments = """
        INSERT INTO users (id, email, name, password_hash) VALUES ('u1', 'u1@example.com', 'U1', '');
        INSERT INTO accounts (user_id, id, name, kind) VALUES ('u1', 'checking', 'Checking', 'BankAccount');
        INSERT INTO accounts (user_id, id, name, kind, credit_limit_cents, closing_day, due_day)
            VALUES ('u1', 'visa', 'Visa', 'CreditCard', 500000, 3, 10);
        PRAGMA foreign_keys = OFF;
        DROP TABLE card_payments;
        CREATE TABLE card_payments (
            user_id TEXT NOT NULL, id TEXT NOT NULL, card_id TEXT NOT NULL, from_account_id TEXT NOT NULL,
            date TEXT NOT NULL, amount_cents INTEGER NOT NULL, PRIMARY KEY (user_id, id)
        );
        CREATE INDEX ix_card_payments_date ON card_payments (user_id, date);
        INSERT INTO card_payments VALUES ('u1', 'p1', 'visa', 'checking', '2026-11-10', 28640);
        """;

    // What a database kept from the sinking funds: both tables, and a transaction linked to a fund.
    private const string SinkingFundLeftovers = """
        PRAGMA foreign_keys = OFF;
        CREATE TABLE sinking_funds (user_id TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY (user_id, id));
        CREATE INDEX ix_sinking_funds_next_due_date ON sinking_funds (user_id, id);
        CREATE TABLE sinking_fund_closures (
            user_id TEXT NOT NULL, fund_id TEXT NOT NULL, PRIMARY KEY (user_id, fund_id),
            FOREIGN KEY (user_id, fund_id) REFERENCES sinking_funds (user_id, id) ON DELETE CASCADE
        );
        INSERT INTO sinking_funds VALUES ('u1', 'ipva');
        INSERT INTO sinking_fund_closures VALUES ('u1', 'ipva');
        ALTER TABLE transactions ADD COLUMN sinking_fund_id TEXT NULL;
        CREATE INDEX ix_transactions_sinking_fund ON transactions (user_id, sinking_fund_id);
        INSERT INTO transactions
            (user_id, id, date, description, category_id, account_id, amount_cents, sinking_fund_id)
            VALUES ('u1', 'tx1', '2026-12-05', 'IPVA', 'car', 'checking', -90000, 'ipva');
        """;

    [Fact]
    public async Task SinkingFundLeftovers_AreRemovedAndTheirTransactionsStay()
    {
        await MigrateAsync();
        await RunAsync(SinkingFundLeftovers);

        await MigrateAsync();

        (await CountAsync("SELECT COUNT(*) FROM sqlite_master WHERE name LIKE '%sinking_fund%'")).ShouldBe(0);
        (await CountAsync("SELECT COUNT(*) FROM pragma_table_info('transactions') WHERE name = 'sinking_fund_id'"))
            .ShouldBe(0);
        (await CountAsync("SELECT COUNT(*) FROM transactions WHERE id = 'tx1' AND amount_cents = -90000")).ShouldBe(1);
    }

    [Fact]
    public async Task RemovingSinkingFunds_ChangesNothingTheSecondTime()
    {
        await MigrateAsync();
        await RunAsync(SinkingFundLeftovers);
        await MigrateAsync();

        await MigrateAsync();

        (await CountAsync("SELECT COUNT(*) FROM transactions")).ShouldBe(1);
    }

    [Fact]
    public async Task IncomeSplitMoves_AreRemovedAndThePartsStay()
    {
        await MigrateAsync();
        await RunAsync("""
            PRAGMA foreign_keys = OFF;
            CREATE TABLE income_split_moves (user_id TEXT NOT NULL, id TEXT NOT NULL, month TEXT NOT NULL);
            CREATE INDEX ix_income_split_moves_month ON income_split_moves (user_id, month);
            INSERT INTO income_split_parts (user_id, id, position, name, percent, color)
                VALUES ('u1', 'fun', 0, 'Fun', 100, 0);
            """);

        await MigrateAsync();

        (await CountAsync("SELECT COUNT(*) FROM sqlite_master WHERE name LIKE '%income_split_moves%'")).ShouldBe(0);
        (await CountAsync("SELECT COUNT(*) FROM income_split_parts WHERE id = 'fun'")).ShouldBe(1);
    }

    [Fact]
    public async Task CategoriesWithoutAKind_GainTheColumnAndStayRegular()
    {
        await MigrateAsync();
        await RunAsync("""
            ALTER TABLE finance_categories DROP COLUMN kind;
            PRAGMA foreign_keys = OFF;
            INSERT INTO finance_categories (user_id, id, name) VALUES ('u1', 'food', 'Food');
            """);

        await MigrateAsync();

        (await CountAsync("SELECT COUNT(*) FROM finance_categories WHERE id = 'food' AND kind = 'Regular'")).ShouldBe(1);
    }

    [Fact]
    public async Task OldCardPayments_KeepTheirAccountAndGainWhoPaid()
    {
        await MigrateAsync();
        await RunAsync(OldCardPayments);

        await MigrateAsync();

        (await CountAsync("SELECT COUNT(*) FROM card_payments WHERE id = 'p1' AND from_account_id = 'checking' AND paid_by IS NULL"))
            .ShouldBe(1);
    }

    [Fact]
    public async Task AfterTheRebuild_APaymentWithoutAnAccountCanBeStored()
    {
        await MigrateAsync();
        await RunAsync(OldCardPayments);
        await MigrateAsync();

        await RunAsync("""
            PRAGMA foreign_keys = OFF;
            INSERT INTO card_payments (user_id, id, card_id, paid_by, date, amount_cents)
            VALUES ('u1', 'p2', 'visa', 'Sister', '2026-11-12', 1000);
            """);

        (await CountAsync("SELECT COUNT(*) FROM card_payments WHERE from_account_id IS NULL")).ShouldBe(1);
        (await CountAsync("SELECT COUNT(*) FROM sqlite_master WHERE name = 'ix_card_payments_date'")).ShouldBe(1);
    }

    [Fact]
    public async Task TheRebuild_RunsOnce()
    {
        await MigrateAsync();
        await RunAsync(OldCardPayments);

        await MigrateAsync();
        await MigrateAsync();

        (await CountAsync("SELECT COUNT(*) FROM card_payments")).ShouldBe(1);
        (await CountAsync("SELECT COUNT(*) FROM sqlite_master WHERE name = 'card_payments_old'")).ShouldBe(0);
    }
}
