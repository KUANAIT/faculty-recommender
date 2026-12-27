namespace FacultyRecommender.Domain.Enums;

public enum ItemType { Journal, Grant, Course, Conference }

/// <summary>Life cycle: View → Save → Apply → Complete (Success | Fail); Rate after any interaction.</summary>
public enum InteractionType { View, Save, Apply, Complete, Rate }

/// <summary>Academic position. The numeric value is the seniority rank used for eligibility checks.</summary>
public enum Position { Assistant = 1, SeniorLecturer = 2, AssociateProfessor = 3, Professor = 4 }

public enum Outcome { Success, Fail }

/// <summary>Stored as a string in MongoDB, so adding a value does not change existing records.</summary>
public enum UserRole { Faculty, Manager, Admin }

public enum ItemSortBy { Relevance, Deadline, Rating, Popularity, Newest }
