using System.Globalization;
using Bogus;
using FacultyRecommender.Domain;
using FacultyRecommender.Domain.Entities;
using FacultyRecommender.Domain.Enums;
using FacultyRecommender.Infrastructure.Security;
using MongoDB.Bson;

namespace FacultyRecommender.Application.Services;

/// <summary>
/// Deterministic synthetic data (fixed random seed – the same data on every run):
/// 300 faculty with KPI history for the last six years, 500 catalog items and ~21,000 interactions.
/// The behaviour is not uniform: faculty mostly browse their own field, apply more often to items that improve
/// KPIs where they are below the norm, and success depends on item type, journal quartile and productivity.
/// All API rules are respected (deadlines, eligibility, once-per-item events).
/// </summary>
public class DemoDataGenerator
{
    public const string DemoEmail = "demo@university.edu";
    public const string DemoPassword = "Demo12345!";
    public const string FacultyPassword = "Password123!";

    private const int Seed = 42;
    private const int FacultyCount = 300;
    private const int Journals = 200, Grants = 90, Courses = 120, Conferences = 90;

    private static readonly DateTime InteractionsStart = new(2025, 5, 1, 0, 0, 0, DateTimeKind.Utc);
    private static readonly TextInfo TitleCase = CultureInfo.InvariantCulture.TextInfo;

    private readonly IPasswordHasher _hasher;
    private readonly DateTime _now;
    private readonly int _scale;
    private readonly Random _random = new(Seed);
    private readonly Faker _faker = new("en") { Random = new Randomizer(Seed) };
    private readonly HashSet<string> _itemNames = new(StringComparer.OrdinalIgnoreCase);

    public DemoDataGenerator(IPasswordHasher hasher, DateTime now, int scale = 1)
    {
        _hasher = hasher;
        _now = now;
        _scale = Math.Max(1, scale);
    }

    public record Result(List<User> Users, List<Item> Items, List<Interaction> Interactions);

    public Result Generate(IReadOnlyDictionary<Position, KpiNorm> norms)
    {
        var faculty = GenerateFaculty();
        var items = new List<Item>();
        int itemMultiplier = Math.Max(1, _scale / 2);
        for (var i = 0; i < Journals * itemMultiplier; i++) items.Add(NewJournal());
        for (var i = 0; i < Grants * itemMultiplier; i++) items.Add(NewGrant());
        for (var i = 0; i < Courses * itemMultiplier; i++) items.Add(NewCourse());
        for (var i = 0; i < Conferences * itemMultiplier; i++) items.Add(NewConference());
        var interactions = GenerateInteractions(faculty, items, norms);

        return new Result(faculty.Select(f => f.User).ToList(), items, interactions);
    }

    // =====================================================================
    // Faculty and KPI history
    // =====================================================================

    private record Faculty(User User, double Productivity);

    private List<Faculty> GenerateFaculty()
    {
        var passwordHash = _hasher.Hash(FacultyPassword); // one hash for all generated users (speed)
        var emails = new HashSet<string> { DemoEmail };
        var result = new List<Faculty> { DemoUser() };

        int targetFacultyCount = FacultyCount * _scale;
        while (result.Count < targetFacultyCount)
        {
            var position = Pick((Position.Assistant, 25), (Position.SeniorLecturer, 40), (Position.AssociateProfessor, 25), (Position.Professor, 10));
            var years = position switch
            {
                Position.Assistant => _random.Next(1, 7),
                Position.SeniorLecturer => _random.Next(4, 16),
                Position.AssociateProfessor => _random.Next(8, 26),
                _ => _random.Next(15, 41)
            };
            var department = UniversityStructure.Departments[_random.Next(UniversityStructure.Departments.Length)];
            var first = _faker.Name.FirstName();
            var last = _faker.Name.LastName();
            var productivity = Math.Exp(Normal(0, 0.5)); // latent research productivity, ≈1 on average

            var user = new User
            {
                Id = NewId(),
                Email = UniqueEmail(first, last, emails),
                PasswordHash = passwordHash,
                Profile = new FacultyProfile
                {
                    FullName = $"{first} {last}",
                    School = department.School,
                    Department = department.Name,
                    Position = position,
                    YearsOfExperience = years,
                    TeachingLoadHours = _random.Next(450, 900),
                    ResearchAreas = Topics[department.Category].OrderBy(_ => _random.Next()).Take(_random.Next(1, 4)).ToList()
                },
                KpiHistory = KpiHistory(position, years, productivity),
                CreatedAt = new DateTime(2025, 1, 15, 0, 0, 0, DateTimeKind.Utc).AddDays(_random.Next(0, 100))
            };
            result.Add(new Faculty(user, productivity));
        }
        return result;
    }

    /// <summary>Associate professor with a known password and an open KPI gap in the current year.</summary>
    private Faculty DemoUser()
    {
        const double productivity = 1.1;
        var history = KpiHistory(Position.AssociateProfessor, 9, productivity);
        history.RemoveAll(k => k.Year == _now.Year);
        history.Add(new KpiRecord
        {
            Year = _now.Year,
            Values = new()
            {
                [KpiKeys.Publications] = 2, [KpiKeys.Q1Q2Publications] = 0, [KpiKeys.Citations] = 31,
                [KpiKeys.Grants] = 0, [KpiKeys.Conferences] = 1, [KpiKeys.PdHours] = 36
            }
        });

        return new Faculty(new User
        {
            Id = NewId(),
            Email = DemoEmail,
            PasswordHash = _hasher.Hash(DemoPassword),
            Profile = new FacultyProfile
            {
                FullName = "Demo Faculty",
                School = "School of IT and Engineering",
                Department = "Computer Science",
                Position = Position.AssociateProfessor,
                YearsOfExperience = 9,
                TeachingLoadHours = 680,
                ResearchAreas = new() { "machine learning", "higher education management" }
            },
            KpiHistory = history,
            CreatedAt = new DateTime(2025, 2, 1, 0, 0, 0, DateTimeKind.Utc)
        }, productivity);
    }

    /// <summary>
    /// Yearly KPI values: means depend on position, productivity and a slow trend. After the September 2024
    /// policy change senior staff publish more in Q1/Q2 journals (behavioural response).
    /// </summary>
    private List<KpiRecord> KpiHistory(Position position, int yearsOfExperience, double p)
    {
        var partialYear = _now.DayOfYear / 365.0; // the current year is not finished yet
        var (pubMean, q1Share, grantRate, confRate, citeBase) = position switch
        {
            Position.Assistant => (0.8, 0.12, 0.10, 0.8, 3.0),
            Position.SeniorLecturer => (1.6, 0.18, 0.25, 1.1, 8.0),
            Position.AssociateProfessor => (2.8, 0.28, 0.60, 1.4, 20.0),
            _ => (4.0, 0.38, 0.90, 1.8, 45.0)
        };

        var records = new List<KpiRecord>();
        for (var year = _now.Year - 5; year <= _now.Year; year++)
        {
            if (_now.Year - year >= yearsOfExperience) continue; // not employed yet

            var f = year == _now.Year ? partialYear : 1.0;
            var trend = 1 + 0.04 * (year - (_now.Year - 5));
            var share = q1Share;
            if (year >= 2025 && position == Position.AssociateProfessor) share += 0.12;
            if (year >= 2025 && position == Position.Professor) share += 0.08;

            var publications = Poisson(pubMean * p * trend * f);
            var pdHours = Pick((0.0, 8), (36.0, 17), (72.0, 50), (108.0, 15), (144.0, 10));

            records.Add(new KpiRecord
            {
                Year = year,
                Values = new()
                {
                    [KpiKeys.Publications] = publications,
                    [KpiKeys.Q1Q2Publications] = Binomial(publications, Math.Min(0.9, share * Math.Sqrt(p))),
                    [KpiKeys.Citations] = Poisson(citeBase * p * trend * f * (1 + Math.Min(yearsOfExperience, 20) / 20.0)),
                    [KpiKeys.Grants] = Poisson(grantRate * Math.Sqrt(p) * f),
                    [KpiKeys.Conferences] = Poisson(confRate * Math.Sqrt(p) * f),
                    [KpiKeys.PdHours] = Math.Round(pdHours * (year == _now.Year ? Math.Min(1, f + 0.1) : 1))
                }
            });
        }
        return records;
    }

    private static string UniqueEmail(string first, string last, HashSet<string> taken)
    {
        string Make(string suffix) => $"{first}.{last}{suffix}".ToLowerInvariant().Replace("'", "") + "@university.edu";
        var email = Make("");
        for (var n = 2; !taken.Add(email); n++) email = Make(n.ToString());
        return email;
    }

    // =====================================================================
    // Catalog
    // =====================================================================

    private static readonly Dictionary<string, string[]> Topics = new()
    {
        ["Computer Science"] = new[] { "machine learning", "software engineering", "computer vision", "cybersecurity", "distributed systems", "natural language processing" },
        ["Data Science"] = new[] { "data mining", "big data analytics", "business intelligence", "information systems", "decision support systems", "predictive analytics" },
        ["Engineering"] = new[] { "power systems", "renewable energy", "control systems", "signal processing", "robotics", "embedded systems" },
        ["Economics"] = new[] { "econometrics", "development economics", "labor economics", "public finance", "regional economics", "energy economics" },
        ["Management"] = new[] { "strategic management", "human resource management", "higher education management", "operations management", "innovation management", "organizational behavior" },
        ["Finance"] = new[] { "corporate finance", "financial markets", "banking", "fintech", "risk management", "investment analysis" },
        ["Education"] = new[] { "higher education", "educational technology", "curriculum design", "assessment and evaluation", "teacher education", "e-learning" },
        ["Linguistics"] = new[] { "applied linguistics", "second language acquisition", "translation studies", "sociolinguistics", "discourse analysis", "english for specific purposes" },
        ["Mathematics"] = new[] { "applied mathematics", "mathematical modelling", "optimization", "statistics", "differential equations", "numerical methods" }
    };

    private record GrantProgram(string Funder, string Name, Position? MinPosition, int? MinYears, int MinAmount, int MaxAmount);

    private static readonly GrantProgram[] GrantPrograms =
    {
        new("Science Committee of the Ministry of Science and Higher Education", "Grant Funding for Young Scientists", null, null, 30_000, 90_000),
        new("Science Committee of the Ministry of Science and Higher Education", "Grant Funding for Scientific Projects", Position.SeniorLecturer, 3, 60_000, 250_000),
        new("Science Committee of the Ministry of Science and Higher Education", "Program-Targeted Funding", Position.AssociateProfessor, 8, 150_000, 400_000),
        new("Erasmus+", "Capacity Building in Higher Education", Position.SeniorLecturer, 5, 80_000, 300_000),
        new("Erasmus+", "Jean Monnet Actions", Position.SeniorLecturer, 5, 30_000, 100_000),
        new("Horizon Europe", "MSCA Staff Exchanges", Position.AssociateProfessor, 5, 50_000, 200_000),
        new("University Internal Research Fund", "Seed Research Grant", null, null, 3_000, 15_000),
        new("University Internal Research Fund", "Interdisciplinary Research Grant", Position.SeniorLecturer, 2, 10_000, 40_000),
        new("Asian Development Bank", "Education Sector Research Grant", Position.SeniorLecturer, 4, 40_000, 150_000),
        new("British Council", "Going Global Partnerships", null, 3, 10_000, 50_000)
    };

    private Item NewJournal()
    {
        var (category, topic) = RandomTopic();
        var t = TitleCase.ToTitleCase(topic);
        var name = UniqueName(() => Pick(
            ($"International Journal of {t}", 3), ($"Journal of {t} Research", 3), ($"{t} Review", 2),
            ($"Advances in {t}", 2), ($"Transactions on {t}", 1), ($"Studies in {t}", 1),
            ($"{t} and Applications", 1), ($"Frontiers of {t}", 1), ($"{t} Letters", 1),
            ($"{Pick(("Asian", 1), ("European", 1), ("Central Asian", 1), ("Eurasian", 1), ("Global", 1))} Journal of {t}", 3)), "edition");

        var quartile = Pick(("Q1", 20), ("Q2", 30), ("Q3", 30), ("Q4", 20));
        var publisher = Pick(("Elsevier", 3), ("Springer", 3), ("Taylor & Francis", 2), ("Wiley", 2), ("MDPI", 2),
            ("Emerald", 1), ("SAGE", 1), ("IEEE", 1), ("Frontiers", 1));
        var openAccess = Chance(0.4);
        decimal? apc = !openAccess ? null : quartile switch
        {
            "Q1" => _random.Next(1800, 3500), "Q2" => _random.Next(1000, 2200), "Q3" => _random.Next(300, 1200), _ => _random.Next(0, 500)
        };
        var indexing = new List<string> { "Scopus" };
        if (Chance(quartile switch { "Q1" => 0.8, "Q2" => 0.5, "Q3" => 0.15, _ => 0.0 })) indexing.Add("Web of Science");
        var reviewWeeks = quartile switch
        {
            "Q1" => _random.Next(12, 31), "Q2" => _random.Next(8, 21), "Q3" => _random.Next(5, 13), _ => _random.Next(3, 9)
        };
        var specialIssue = Chance(0.25);
        DateTime? deadline = specialIssue ? RandomDate(2025, 3, 2027, 6) : null;
        var specialTopic = Topics[category][_random.Next(Topics[category].Length)];

        var impacts = new List<KpiImpact> { new() { Kpi = KpiKeys.Publications, ExpectedGain = 1 } };
        if (JournalQuartiles.IsTopTier(quartile)) impacts.Add(new KpiImpact { Kpi = KpiKeys.Q1Q2Publications, ExpectedGain = 1 });

        return NewItem(ItemType.Journal, name, category,
            $"Peer-reviewed {quartile} journal published by {publisher}, covering {topic} and related areas of {category.ToLowerInvariant()}. " +
            $"Indexed in {string.Join(" and ", indexing)}. Typical review time: {reviewWeeks} weeks. " +
            (openAccess ? $"Open access, article processing charge ${apc}." : "Subscription journal, no publication fee.") +
            (specialIssue ? $" Call for papers: special issue on {specialTopic}, submission deadline {deadline:yyyy-MM-dd}." : ""),
            Tags(topic, category, quartile, publisher), apc, deadline, impacts, item =>
                item.Journal = new JournalDetails
                {
                    Quartile = quartile, Publisher = publisher, Issn = $"{_random.Next(1000, 9999)}-{_random.Next(1000, 9999)}",
                    Indexing = indexing, ReviewWeeks = reviewWeeks, OpenAccess = openAccess
                });
    }

    private Item NewGrant()
    {
        var (category, topic) = RandomTopic();
        var program = GrantPrograms[_random.Next(GrantPrograms.Length)];
        var amount = (decimal)(_random.Next(program.MinAmount, program.MaxAmount) / 1000 * 1000);
        var duration = Pick((12, 3), (24, 4), (36, 3));
        var deadline = RandomDate(2025, 3, 2027, 6);
        var name = UniqueName(() => $"{program.Name}: {TitleCase.ToTitleCase(topic)} ({deadline:yyyy})", "call");

        var eligibilityText = program.MinPosition is null && program.MinYears is null
            ? "Open to all faculty."
            : $"Eligibility: {(program.MinPosition is { } p ? p.Title() + " or higher" : "any position")}" +
              (program.MinYears is null ? "." : $", at least {program.MinYears} years of experience.");

        var impacts = new List<KpiImpact>
        {
            new() { Kpi = KpiKeys.Grants, ExpectedGain = 1 },
            new() { Kpi = KpiKeys.Publications, ExpectedGain = Pick((1.0, 2), (2.0, 1)) }
        };

        return NewItem(ItemType.Grant, name, category,
            $"{program.Funder} – {program.Name}. Funding of research projects in {topic} ({category.ToLowerInvariant()}). " +
            $"Up to ${amount:N0} for {duration} months. {eligibilityText} Application deadline {deadline:yyyy-MM-dd}.",
            Tags(topic, category, "grant", "funding"), null, deadline, impacts, item =>
            {
                item.Eligibility = Eligibility.Create(program.MinPosition, program.MinYears);
                item.Grant = new GrantDetails { Funder = program.Funder, FundingAmount = amount, DurationMonths = duration };
            });
    }

    private Item NewCourse()
    {
        const string inHouse = "University Center for Teaching Excellence";
        var (category, topic) = RandomTopic();
        var t = TitleCase.ToTitleCase(topic);
        var provider = Pick(("Coursera", 3), ("edX", 2), (inHouse, 3), ("British Council", 1),
            ("National Center for Professional Development", 2), ("FutureLearn", 1));
        var title = Pick(
            ($"{t} for University Teachers", 3), ($"Academic Writing for Publishing in {category}", 2),
            ($"Advanced {t}: Professional Course", 3), ($"Teaching {t} with Active Learning", 2),
            ($"Research Methods in {category}", 2), ("Grant Proposal Writing for Researchers", 1),
            ("Digital Pedagogy and Online Teaching", 1));
        var hours = Pick((18, 2), (36, 3), (72, 4), (108, 2), (144, 1));
        var format = Pick(("online", 5), ("offline", 2), ("blended", 2));
        decimal? cost = provider == inHouse ? null : _random.Next(0, 13) * 50;
        var deadline = RandomDate(2025, 2, 2027, 3);
        var name = UniqueName(() => $"{title} ({provider}, {deadline:yyyy})", "cohort");

        return NewItem(ItemType.Course, name, category,
            $"{hours}-hour {format} professional development course by {provider} on {topic}. " +
            $"Certificate counts towards annual professional development hours. Enrolment deadline {deadline:yyyy-MM-dd}.",
            Tags(topic, category, "course", format), cost == 0 ? null : cost, deadline,
            new List<KpiImpact> { new() { Kpi = KpiKeys.PdHours, ExpectedGain = hours } },
            item => item.Course = new CourseDetails { Provider = provider, Hours = hours, Format = format });
    }

    private Item NewConference()
    {
        var (category, topic) = RandomTopic();
        var start = RandomDate(2025, 4, 2027, 9);
        var acronym = string.Concat(topic.Split(' ').Select(w => char.ToUpperInvariant(w[0]))) + "C";
        var location = Pick(("Astana, Kazakhstan", 3), ("Almaty, Kazakhstan", 3), ("Istanbul, Turkey", 2), ("Prague, Czech Republic", 1),
            ("Seoul, South Korea", 1), ("Kuala Lumpur, Malaysia", 1), ("Dubai, UAE", 1), ("Barcelona, Spain", 1),
            ("Tashkent, Uzbekistan", 1), ("Online", 2));
        var scopus = Chance(0.55);
        var deadline = start.AddDays(-_random.Next(60, 121));
        var name = UniqueName(() => $"International Conference on {TitleCase.ToTitleCase(topic)} ({acronym} {start:yyyy})", "track");

        var impacts = new List<KpiImpact> { new() { Kpi = KpiKeys.Conferences, ExpectedGain = 1 } };
        if (scopus) impacts.Add(new KpiImpact { Kpi = KpiKeys.Publications, ExpectedGain = 1 });

        return NewItem(ItemType.Conference, name, category,
            $"International conference on {topic} and {category.ToLowerInvariant()}, {location}, {start:dd MMM yyyy}. " +
            (scopus ? "Proceedings indexed in Scopus. " : "Proceedings not indexed. ") +
            $"Paper submission deadline {deadline:yyyy-MM-dd}.",
            Tags(topic, category, "conference", scopus ? "scopus" : "proceedings"), _random.Next(3, 15) * 50, deadline, impacts,
            item => item.Conference = new ConferenceDetails { Location = location, StartDate = start, ScopusIndexed = scopus });
    }

    private Item NewItem(ItemType type, string name, string category, string description, List<string> tags,
        decimal? cost, DateTime? deadline, List<KpiImpact> impacts, Action<Item> details)
    {
        var item = new Item
        {
            Id = NewId(),
            Type = type,
            Name = name,
            Category = category,
            Description = description,
            Tags = tags,
            Cost = cost,
            Deadline = deadline,
            KpiTargets = impacts,
            CreatedAt = new DateTime(2025, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddDays(_random.Next(0, 120)),
            UpdatedAt = new DateTime(2025, 5, 1, 0, 0, 0, DateTimeKind.Utc)
        };
        details(item);
        return item;
    }

    private (string Category, string Topic) RandomTopic()
    {
        var category = UniversityStructure.Categories[_random.Next(UniversityStructure.Categories.Length)];
        return (category, Topics[category][_random.Next(Topics[category].Length)]);
    }

    private static List<string> Tags(string topic, string category, params string[] extra) =>
        topic.Split(' ').Where(w => w.Length > 3).Append(topic).Append(category)
            .Concat(extra).Select(t => t.ToLowerInvariant()).Distinct().ToList();

    /// <summary>Regenerates a name until it is unique; falls back to a readable suffix.</summary>
    private string UniqueName(Func<string> make, string suffix)
    {
        for (var attempt = 0; attempt < 30; attempt++)
        {
            var candidate = make();
            if (_itemNames.Add(candidate)) return candidate;
        }
        var name = make();
        var unique = name;
        for (var i = 2; !_itemNames.Add(unique); i++) unique = $"{name}, {suffix} {i}";
        return unique;
    }

    // =====================================================================
    // Interactions
    // =====================================================================

    private List<Interaction> GenerateInteractions(List<Faculty> faculty, List<Item> items, IReadOnlyDictionary<Position, KpiNorm> norms)
    {
        var span = (_now - InteractionsStart).TotalSeconds;
        var byCategory = items.GroupBy(i => i.Category).ToDictionary(g => g.Key, g => g.ToList());
        var result = new List<Interaction>();

        foreach (var (user, p) in faculty)
        {
            var ownCategory = UniversityStructure.FindDepartment(user.Profile.Department)!.Category;
            var unmet = UnmetKpis(user, norms);
            var once = new HashSet<(string, InteractionType)>();
            var picks = Math.Clamp(Poisson(42 * Math.Sqrt(p)), 5, 160);

            void Add(Item item, InteractionType type, DateTime ts, Outcome? outcome = null, int? rating = null) =>
                result.Add(Interaction.Create(user, item, type, ts, rating, outcome));

            for (var k = 0; k < picks; k++)
            {
                var pool = Chance(0.7) ? byCategory[ownCategory] : items;
                var item = pool[_random.Next(pool.Count)];
                var ts = InteractionsStart.AddSeconds(_random.NextDouble() * span);

                // view (sometimes twice) and save
                Add(item, InteractionType.View, ts);
                if (Chance(0.2)) Add(item, InteractionType.View, Min(ts.AddDays(_random.Next(1, 30)), _now));
                if (Chance(0.2) && once.Add((item.Id, InteractionType.Save)))
                    Add(item, InteractionType.Save, ts.AddMinutes(_random.Next(1, 30)));

                // apply: more likely when the item closes a KPI gap
                var applyTs = ts.AddHours(_random.Next(1, 120));
                var canApply = applyTs < _now && item.IsOpenAt(applyTs)
                               && KpiService.CheckEligibility(user.Profile, item.Eligibility) is null
                               && !once.Contains((item.Id, InteractionType.Apply));
                var baseProbability = item.Type switch
                {
                    ItemType.Journal => 0.12, ItemType.Grant => 0.10, ItemType.Course => 0.18, _ => 0.14
                };
                var gapFactor = item.KpiTargets.Any(t => unmet.Contains(t.Kpi)) ? 1.6 : 1.0;
                var applied = canApply && Chance(baseProbability * gapFactor * Math.Pow(p, 0.3));
                if (applied)
                {
                    once.Add((item.Id, InteractionType.Apply));
                    Add(item, InteractionType.Apply, applyTs);
                }

                // complete: after review / grant decision / course end / conference
                Outcome? outcome = null;
                if (applied)
                {
                    var completeTs = item.Type switch
                    {
                        ItemType.Journal => applyTs.AddDays(item.Journal!.ReviewWeeks * 7 + _random.Next(0, 21)),
                        ItemType.Grant => Max(applyTs, item.Deadline ?? applyTs).AddDays(_random.Next(60, 121)),
                        ItemType.Course => applyTs.AddDays(14 + item.Course!.Hours / 4),
                        _ => Max(applyTs, item.Conference!.StartDate).AddDays(1)
                    };
                    if (completeTs < _now && Chance(0.85))
                    {
                        var successProbability = item.Type switch
                        {
                            ItemType.Journal => item.Journal!.Quartile switch { "Q1" => 0.25, "Q2" => 0.40, "Q3" => 0.60, _ => 0.75 },
                            ItemType.Grant => 0.30,
                            ItemType.Course => 0.92,
                            _ => 0.88
                        } * Math.Min(1.3, Math.Pow(p, 0.4));
                        outcome = Chance(Math.Min(0.97, successProbability)) ? Outcome.Success : Outcome.Fail;
                        once.Add((item.Id, InteractionType.Complete));
                        Add(item, InteractionType.Complete, completeTs, outcome);
                    }
                }

                // rate
                if (!once.Contains((item.Id, InteractionType.Rate)) && Chance(outcome is null ? 0.06 : 0.6))
                {
                    once.Add((item.Id, InteractionType.Rate));
                    var rating = outcome switch
                    {
                        Outcome.Success => _random.Next(4, 6),
                        Outcome.Fail => _random.Next(1, 4),
                        _ => _random.Next(2, 6)
                    };
                    Add(item, InteractionType.Rate, Min(ts.AddDays(_random.Next(1, 200)), _now), rating: rating);
                }
            }
        }
        return result;
    }

    /// <summary>KPIs below the norm in the last complete year – they drive the user's choices.</summary>
    private HashSet<string> UnmetKpis(User user, IReadOnlyDictionary<Position, KpiNorm> norms)
    {
        if (!norms.TryGetValue(user.Profile.Position, out var norm)) return new();
        var last = user.KpiHistory.Where(k => k.Year < _now.Year).MaxBy(k => k.Year);
        return KpiService.CalculateGap(last, norm).Where(l => !l.Met).Select(l => l.Kpi).ToHashSet();
    }

    // =====================================================================
    // Random helpers
    // =====================================================================

    private static string NewId() => ObjectId.GenerateNewId().ToString();

    private bool Chance(double probability) => _random.NextDouble() < probability;

    private T Pick<T>(params (T Value, int Weight)[] options)
    {
        var r = _random.Next(options.Sum(o => o.Weight));
        foreach (var (value, weight) in options)
        {
            if (r < weight) return value;
            r -= weight;
        }
        return options[^1].Value;
    }

    private double Normal(double mean, double sd) =>
        mean + sd * Math.Sqrt(-2 * Math.Log(1 - _random.NextDouble())) * Math.Cos(2 * Math.PI * _random.NextDouble());

    private int Poisson(double lambda)
    {
        if (lambda <= 0) return 0;
        if (lambda > 30) return Math.Max(0, (int)Math.Round(Normal(lambda, Math.Sqrt(lambda))));
        var limit = Math.Exp(-lambda);
        var k = 0;
        var product = _random.NextDouble();
        while (product > limit) { k++; product *= _random.NextDouble(); }
        return k;
    }

    private int Binomial(int n, double p)
    {
        var k = 0;
        for (var i = 0; i < n; i++) if (_random.NextDouble() < p) k++;
        return k;
    }

    private DateTime RandomDate(int fromYear, int fromMonth, int toYear, int toMonth)
    {
        var from = new DateTime(fromYear, fromMonth, 1, 0, 0, 0, DateTimeKind.Utc);
        var to = new DateTime(toYear, toMonth, 28, 0, 0, 0, DateTimeKind.Utc);
        return from.AddDays(_random.Next(0, (int)(to - from).TotalDays)).Date;
    }

    private static DateTime Min(DateTime a, DateTime b) => a < b ? a : b;
    private static DateTime Max(DateTime a, DateTime b) => a > b ? a : b;
}
