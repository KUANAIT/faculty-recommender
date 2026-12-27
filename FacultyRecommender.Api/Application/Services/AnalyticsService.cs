using FacultyRecommender.Application.DTOs;
using FacultyRecommender.Domain;
using FacultyRecommender.Domain.Enums;
using FacultyRecommender.Infrastructure.Persistence;
using MongoDB.Bson;
using MongoDB.Driver;

namespace FacultyRecommender.Application.Services;

public interface IAnalyticsService
{
    /// <summary>Faculty KPIs of a year aggregated by department and for the university, with norm compliance.</summary>
    Task<DepartmentAnalyticsDto> GetDepartmentAnalyticsAsync(int year);
}

public class AnalyticsService : IAnalyticsService
{
    private readonly MongoDbContext _db;

    public AnalyticsService(MongoDbContext db) => _db = db;

    /// <summary>
    /// $match faculty and managers (a promoted faculty member keeps counting) → $project the KPI record of the year → $lookup the norm of the position →
    /// $addFields actual / target / "norm met" → $facet { group by department, group for the university }.
    /// </summary>
    public async Task<DepartmentAnalyticsDto> GetDepartmentAnalyticsAsync(int year)
    {
        var values = new BsonDocument();
        foreach (var k in KpiKeys.All)
        {
            values[$"v_{k}"] = new BsonDocument("$ifNull", new BsonArray { $"$kpi.values.{k}", 0 });
            values[$"t_{k}"] = new BsonDocument("$ifNull", new BsonArray { $"$norm.targets.{k}", 0 });
        }

        // fields added in the same stage are not visible yet, so the flags are a separate stage
        var flags = new BsonDocument();
        foreach (var k in KpiKeys.Normed)
            flags[$"m_{k}"] = new BsonDocument("$gte", new BsonArray { $"$v_{k}", $"$t_{k}" });
        flags["meetsAll"] = new BsonDocument("$and", new BsonArray(KpiKeys.Normed.Select(k =>
            (BsonValue)new BsonDocument("$gte", new BsonArray { $"$v_{k}", $"$t_{k}" }))));

        var pipeline = new[]
        {
            new BsonDocument("$match", new BsonDocument("role", new BsonDocument("$ne", nameof(UserRole.Admin)))),
            new BsonDocument("$project", new BsonDocument
            {
                { "profile", 1 },
                { "kpi", new BsonDocument("$first", new BsonDocument("$filter", new BsonDocument
                    {
                        { "input", "$kpiHistory" }, { "as", "k" },
                        { "cond", new BsonDocument("$eq", new BsonArray { "$$k.year", year }) }
                    }))
                }
            }),
            new BsonDocument("$match", new BsonDocument("kpi", new BsonDocument("$ne", BsonNull.Value))),
            new BsonDocument("$lookup", new BsonDocument
            {
                { "from", MongoDbContext.KpiNormsCollection }, { "localField", "profile.position" },
                { "foreignField", "_id" }, { "as", "norm" }
            }),
            new BsonDocument("$unwind", new BsonDocument { { "path", "$norm" }, { "preserveNullAndEmptyArrays", true } }),
            new BsonDocument("$addFields", values),
            new BsonDocument("$addFields", flags),
            new BsonDocument("$facet", new BsonDocument
            {
                { "departments", new BsonArray
                    {
                        Group(new BsonDocument { { "school", "$profile.school" }, { "department", "$profile.department" } }),
                        new BsonDocument("$sort", new BsonDocument { { "_id.school", 1 }, { "_id.department", 1 } })
                    }
                },
                { "university", new BsonArray { Group(BsonNull.Value) } }
            })
        };

        var doc = await _db.Users.Aggregate<BsonDocument>(pipeline).FirstAsync();

        var departments = doc["departments"].AsBsonArray.Select(d => ToDto(d.AsBsonDocument)).ToList();
        var university = doc["university"].AsBsonArray.Select(d => ToDto(d.AsBsonDocument)).FirstOrDefault()
                         ?? new KpiAggregateDto(null, null, 0, new(), new(), new(), 0);
        return new DepartmentAnalyticsDto(year, university, departments);
    }

    private static BsonDocument Group(BsonValue id)
    {
        var g = new BsonDocument { { "_id", id }, { "facultyCount", new BsonDocument("$sum", 1) } };
        foreach (var k in KpiKeys.All)
        {
            g[$"avg_{k}"] = new BsonDocument("$avg", $"$v_{k}");
            g[$"sum_{k}"] = new BsonDocument("$sum", $"$v_{k}");
        }
        foreach (var k in KpiKeys.Normed)
            g[$"met_{k}"] = new BsonDocument("$sum", new BsonDocument("$cond", new BsonArray { $"$m_{k}", 1, 0 }));
        g["metAll"] = new BsonDocument("$sum", new BsonDocument("$cond", new BsonArray { "$meetsAll", 1, 0 }));
        return new BsonDocument("$group", g);
    }

    private static KpiAggregateDto ToDto(BsonDocument d)
    {
        var n = d["facultyCount"].ToInt64();
        double Percent(long x) => n == 0 ? 0 : Math.Round(100.0 * x / n, 1);
        var id = d["_id"];

        return new KpiAggregateDto(
            id.IsBsonDocument ? id["school"].AsString : null,
            id.IsBsonDocument ? id["department"].AsString : null,
            n,
            KpiKeys.All.ToDictionary(k => k, k => Math.Round(d[$"avg_{k}"].ToDouble(), 2)),
            KpiKeys.All.ToDictionary(k => k, k => Math.Round(d[$"sum_{k}"].ToDouble(), 2)),
            KpiKeys.Normed.ToDictionary(k => k, k => Percent(d[$"met_{k}"].ToInt64())),
            Percent(d["metAll"].ToInt64()));
    }
}
