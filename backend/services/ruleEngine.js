/**
 * Rule Engine service for Scholarship Navigator AI
 * Evaluates student profiles deterministically against official published rules.
 * Never uses AI guesses for eligibility decisions.
 */

const UNRESTRICTED_STATE_VALUES = new Set(["all", "all india"]);
const UNRESTRICTED_CATEGORY_VALUES = new Set(["all", "all categories"]);
const UNRESTRICTED_COURSE_VALUES = new Set(["all", "all courses"]);

/**
 * Returns true only when eligibleStates restricts residency to specific states/UTs.
 * Empty lists or ["All India"] / ["All"] (case-insensitive) mean no state restriction.
 */
export function hasStateRestriction(eligibleStates) {
  if (!Array.isArray(eligibleStates) || eligibleStates.length === 0) return false;
  return !eligibleStates.some((s) => UNRESTRICTED_STATE_VALUES.has(String(s || "").trim().toLowerCase()));
}

/**
 * Returns true only when eligibleCategories restricts eligibility to specific categories.
 * Empty lists or ["All"] (case-insensitive) mean no category restriction.
 */
export function hasCategoryRestriction(eligibleCategories) {
  if (!Array.isArray(eligibleCategories) || eligibleCategories.length === 0) return false;
  return !eligibleCategories.some((c) => UNRESTRICTED_CATEGORY_VALUES.has(String(c || "").trim().toLowerCase()));
}

/**
 * Returns true only when eligibleCourses restricts eligibility to specific courses.
 */
export function hasCourseRestriction(eligibleCourses) {
  if (!Array.isArray(eligibleCourses) || eligibleCourses.length === 0) return false;
  return !eligibleCourses.some((c) => UNRESTRICTED_COURSE_VALUES.has(String(c || "").trim().toLowerCase()));
}

export function evaluate(scholarship, profile) {
  const rules = [];
  let passed = 0;
  let total = 0;

  // 1. Family Income Rule
  if (scholarship.maxFamilyIncome != null) {
    total++;
    const income = profile?.income != null ? Number(profile.income) : (profile?.annualFamilyIncome ?? profile?.familyIncome ?? null);
    const ok = income != null && Number(income) <= scholarship.maxFamilyIncome;
    const missing = income == null;
    rules.push({
      rule: "Family income",
      clauseRef: "Official eligibility rule – income limit",
      studentValue: income != null ? `₹${Number(income).toLocaleString("en-IN")}` : "Not provided",
      threshold: `≤ ₹${Number(scholarship.maxFamilyIncome).toLocaleString("en-IN")}`,
      passed: missing ? null : ok,
      missing,
    });
    if (ok) passed++;
  }

  // 2. Minimum Marks Rule
  if (scholarship.minMarksPercentage != null && scholarship.minMarksPercentage > 0) {
    total++;
    const marks = profile?.marks != null ? Number(profile.marks) : (profile?.marksPercentage != null ? Number(profile.marksPercentage) : null);
    const ok = marks != null && marks >= scholarship.minMarksPercentage;
    const missing = marks == null;
    rules.push({
      rule: "Academic marks",
      clauseRef: "Official eligibility rule – minimum aggregate marks",
      studentValue: marks != null ? `${marks}%` : "Not provided",
      threshold: `≥ ${scholarship.minMarksPercentage}%`,
      passed: missing ? null : ok,
      missing,
    });
    if (ok) passed++;
  }

  // 3. State Residency Rule
  if (hasStateRestriction(scholarship.eligibleStates)) {
    total++;
    const state = profile?.state ? String(profile.state).trim().toLowerCase() : null;
    const ok = state != null && scholarship.eligibleStates.some((s) => String(s || "").trim().toLowerCase() === state);
    const missing = !state;
    const threshold = scholarship.eligibleStates.join(", ");
    rules.push({
      rule: "State residency",
      clauseRef: "Official eligibility rule – state domicile",
      requirement: `Eligible states: ${threshold}`,
      studentValue: profile?.state || "Not provided",
      threshold,
      passed: missing ? null : ok,
      missing,
    });
    if (ok) passed++;
  }

  // 4. Education / Course Level Rule
  if (scholarship.educationLevels && scholarship.educationLevels.length > 0) {
    total++;
    const rawLevel = profile?.level || profile?.educationLevel;
    const level = rawLevel ? String(rawLevel).trim().toLowerCase() : null;
    const ok = level != null && scholarship.educationLevels.some((l) => String(l || "").trim().toLowerCase() === level);
    const missing = !level;
    const threshold = scholarship.educationLevels.join(", ");
    rules.push({
      rule: "Education level",
      clauseRef: "Official eligibility rule – course level",
      requirement: `Must be enrolled in: ${threshold}`,
      studentValue: rawLevel || "Not provided",
      threshold,
      passed: missing ? null : ok,
      missing,
    });
    if (ok) passed++;
  }

  // 5. Social Category / Caste Rule
  if (hasCategoryRestriction(scholarship.eligibleCategories)) {
    total++;
    const rawCategory = profile?.category != null ? String(profile.category).trim() : "";
    const category = rawCategory && rawCategory !== "Prefer not to say" ? rawCategory : null;
    const ok =
      category != null &&
      scholarship.eligibleCategories.some((c) => String(c || "").trim().toLowerCase() === category.toLowerCase());
    const missing = category == null;
    const threshold = scholarship.eligibleCategories.join(", ");
    rules.push({
      rule: "Social category",
      clauseRef: "Official eligibility rule – affirmative action category",
      requirement: `Eligible categories: ${threshold}`,
      studentValue: category ?? "Not provided",
      threshold,
      passed: missing ? null : ok,
      missing,
    });
    if (ok) passed++;
  }

  // 6. Course / Discipline Rule
  if (hasCourseRestriction(scholarship.eligibleCourses)) {
    total++;
    const rawCourse = profile?.course != null ? String(profile.course).trim() : "";
    const course = rawCourse || null;
    const ok =
      course != null &&
      scholarship.eligibleCourses.some((c) => String(c || "").trim().toLowerCase() === course.toLowerCase());
    const missing = course == null;
    const threshold = scholarship.eligibleCourses.join(", ");
    rules.push({
      rule: "Course / stream",
      clauseRef: "Official eligibility rule – eligible courses",
      requirement: `Eligible courses: ${threshold}`,
      studentValue: course ?? "Not provided",
      threshold,
      passed: missing ? null : ok,
      missing,
    });
    if (ok) passed++;
  }

  const missingCount = rules.filter((r) => r.missing).length;
  const failedCount = rules.filter((r) => r.passed === false && !r.missing).length;
  const matchScore = total > 0 ? Math.round((passed / total) * 100) : 100;

  let status = "eligible";
  let summary = "";

  if (failedCount > 1) {
    status = "not_eligible";
    summary = `${failedCount} eligibility criteria not met`;
  } else if (failedCount === 1) {
    status = total >= 3 ? "almost_eligible" : "not_eligible";
    summary = status === "almost_eligible" ? "1 condition needs waiver or review" : "Does not meet required condition";
  } else if (missingCount > 0) {
    status = "incomplete";
    summary = "Complete profile to verify all conditions";
  } else {
    status = "eligible";
    summary = "All official published conditions met";
  }

  return {
    eligible: status === "eligible",
    status,
    summary,
    passedCount: passed,
    totalCount: total,
    conditionsMet: { passed, total },
    matchScore,
    rulesChecked: rules,
  };
}

export default { evaluate, hasStateRestriction, hasCategoryRestriction, hasCourseRestriction };
