using FacultyRecommender.Domain.Entities;
using FacultyRecommender.Infrastructure.Persistence;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using MongoDB.Driver;

namespace FacultyRecommender.Application.Services;

/// <summary>
/// Background worker that monitors item similarities:
/// - on application startup: rebuilds if the item_similarities collection is empty;
/// - periodically: recalculates similarities every 6 hours.
/// </summary>
public class ItemSimilarityBackgroundService : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromHours(6);

    private readonly IServiceProvider _serviceProvider;
    private readonly ILogger<ItemSimilarityBackgroundService> _logger;

    public ItemSimilarityBackgroundService(
        IServiceProvider serviceProvider,
        ILogger<ItemSimilarityBackgroundService> logger)
    {
        _serviceProvider = serviceProvider;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // 1. Check on startup: if empty, rebuild
        try
        {
            using var scope = _serviceProvider.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<MongoDbContext>();
            var count = await db.ItemSimilarities.CountDocumentsAsync(
                FilterDefinition<ItemSimilarity>.Empty,
                cancellationToken: stoppingToken);

            if (count == 0)
            {
                _logger.LogInformation("Item similarities collection is empty. Starting initial rebuild...");
                var recService = scope.ServiceProvider.GetRequiredService<IRecommendationService>();
                var res = await recService.RebuildSimilaritiesAsync();
                _logger.LogInformation("Initial rebuild completed: {Items} items, {Pairs} pairs in {DurationMs} ms",
                    res.Items, res.Pairs, res.DurationMs);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            return;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Initial similarity rebuild check failed");
        }

        // 2. Periodic loop: every 6 hours
        using var timer = new PeriodicTimer(Interval);
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                if (await timer.WaitForNextTickAsync(stoppingToken))
                {
                    _logger.LogInformation("Periodic item similarity rebuild started...");
                    using var scope = _serviceProvider.CreateScope();
                    var recService = scope.ServiceProvider.GetRequiredService<IRecommendationService>();
                    var res = await recService.RebuildSimilaritiesAsync();
                    _logger.LogInformation("Periodic similarity rebuild complete: {Items} items, {Pairs} pairs in {DurationMs} ms",
                        res.Items, res.Pairs, res.DurationMs);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Periodic item similarity rebuild failed");
            }
        }
    }
}
