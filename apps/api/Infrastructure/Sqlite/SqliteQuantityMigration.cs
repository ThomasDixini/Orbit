using Microsoft.Data.Sqlite;

namespace Orbit.Api.Infrastructure.Sqlite;

/// <summary>
/// Quantities of investments were kept in thousandths of a unit, too coarse for a slice of a bitcoin
/// (0.000031485). They are now kept in billionths: each column is renamed and its stored values scaled, so
/// a quantity means the same number of units as before. The step checks for the old column first, so it
/// runs on every start and is a no-op once done.
/// </summary>
internal static class SqliteQuantityMigration
{
    private const long BillionthsPerThousandth = 1_000_000;

    private static readonly (string Table, string OldColumn, string NewColumn)[] QuantityColumns =
    [
        ("investment_trades", "quantity_thousandths", "quantity_billionths"),
        ("transactions", "investment_quantity_thousandths", "investment_quantity_billionths"),
    ];

    /// <summary>
    /// Moves every quantity column still in thousandths to billionths. Must run before the transaction link
    /// columns are added, which would otherwise add the new column next to the old one.
    /// </summary>
    /// <example><code>await SqliteQuantityMigration.ScaleToBillionthsAsync(connection, ct);</code></example>
    public static async Task ScaleToBillionthsAsync(SqliteConnection connection, CancellationToken cancellationToken)
    {
        foreach (var column in QuantityColumns) await ScaleColumnAsync(connection, column, cancellationToken);
    }

    private static async Task ScaleColumnAsync(
        SqliteConnection connection,
        (string Table, string OldColumn, string NewColumn) column,
        CancellationToken cancellationToken)
    {
        if (!await SqliteMigrations.HasColumnAsync(connection, column.Table, column.OldColumn, cancellationToken)) return;
        // Takes the write lock up front and checks again, so two starts at once cannot both scale the values.
        await using var transaction = connection.BeginTransaction(deferred: false);
        if (!await SqliteMigrations.HasColumnAsync(connection, column.Table, column.OldColumn, cancellationToken)) return;
        await SqliteCommands.ExecuteAsync(
            connection,
            $"ALTER TABLE {column.Table} RENAME COLUMN {column.OldColumn} TO {column.NewColumn}",
            cancellationToken);
        await SqliteCommands.ExecuteAsync(
            connection,
            $"UPDATE {column.Table} SET {column.NewColumn} = {column.NewColumn} * {BillionthsPerThousandth}",
            cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }
}
