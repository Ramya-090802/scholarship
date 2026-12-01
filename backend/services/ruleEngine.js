/**
 * Rule Engine service for Scholarship Navigator AI
 * Evaluates student profiles deterministically against official published rules.
 * Never uses AI guesses for eligibility decisions.
 */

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
  if (scholarship.eligibleStates && scholarship.eligibleStates.length > 0) {
    total++;
    const state = profile?.state ? String(profile.state).trim().toLowerCase() : null;
    const ok = state != null && scholarship.eligibleStates.some((s) => s.toLowerCase() === state);
    const missing = state == null;
    rules.push({
      rule: "State residency",
      clauseRef: "Official eligibility rule – state domicile",
      studentValue: profile?.state ?? "Not provided",
      threshold: scholarship.eligibleStates.join(", "),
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
    const ok = level != null && scholarship.educationLevels.some((l) => l.toLowerCase() === level);
    const missing = level == null;
    rules.push({
      rule: "Education level",
      clauseRef: "Official eligibility rule – course level",
      studentValue: rawLevel ?? "Not provided",
      threshold: scholarship.educationLevels.join(", "),
      passed: missing ? null : ok,
      missing,
    });
    if (ok) passed++;
  }

  // 5. Social Category / Caste Rule
  if (scholarship.eligibleCategories && scholarship.eligibleCategories.length > 0) {
    total++;
    const category = profile?.category ? String(profile.category).trim() : null;
    const ok =
      category != null &&
      category !== "Prefer not to say" &&
      scholarship.eligibleCategories.some((c) => c.toLowerCase() === category.toLowerCase());
    const missing = category == null || category === "Prefer not to say";
    rules.push({
      rule: "Social category",
      clauseRef: "Official eligibility rule – affirmative action category",
      studentValue: category ?? "Not provided",
      threshold: scholarship.eligibleCategories.join(", "),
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

export default { evaluate };
