/**
 * Configuration of required student profile fields and documents
 * Used to compute profile completion percentage and missing actionable chips.
 */

export const PROFILE_REQUIRED_FIELDS = [
  {
    key: "educationLevel",
    aliases: ["level", "education_level"],
    label: "Course level",
    type: "field",
    href: "/onboarding?step=academic",
  },
  {
    key: "course",
    aliases: ["course_name", "degree", "currentCourse"],
    label: "Course or degree",
    type: "field",
    href: "/onboarding?step=academic",
  },
  {
    key: "institution",
    aliases: ["institution_name", "college", "school"],
    label: "Institution name",
    type: "field",
    href: "/onboarding?step=academic",
  },
  {
    key: "marksPercentage",
    aliases: ["marks", "marks_percentage"],
    label: "Academic marks percentage",
    type: "field",
    href: "/onboarding?step=academic",
  },
  {
    key: "state",
    aliases: ["home_state", "domicile"],
    label: "Home state",
    type: "field",
    href: "/onboarding?step=basic",
  },
  {
    key: "category",
    aliases: ["social_category", "caste_category"],
    label: "Social category",
    type: "field",
    href: "/onboarding?step=basic",
  },
  {
    key: "gender",
    aliases: ["sex"],
    label: "Gender",
    type: "field",
    href: "/onboarding?step=basic",
  },
  {
    key: "dateOfBirth",
    aliases: ["age", "dob"],
    label: "Date of birth",
    type: "field",
    href: "/onboarding?step=basic",
  },
  {
    key: "annualFamilyIncome",
    aliases: ["income", "familyIncome", "annual_income"],
    label: "Annual family income",
    type: "field",
    href: "/onboarding?step=financial",
  },
];

export const BASE_REQUIRED_DOCUMENTS = [
  {
    key: "marksheet",
    label: "Marksheet",
    type: "document",
    href: "/dashboard/documents",
  },
  {
    key: "income_certificate",
    label: "Income certificate",
    type: "document",
    href: "/dashboard/documents",
  },
  {
    key: "id_proof",
    label: "ID proof (Aadhaar / Voter ID)",
    type: "document",
    href: "/dashboard/documents",
  },
];

export const CONDITIONAL_CASTE_DOCUMENT = {
  key: "caste_certificate",
  label: "Caste certificate",
  type: "document",
  href: "/dashboard/documents",
  conditionCategories: ["SC", "ST", "OBC"],
};

export default {
  PROFILE_REQUIRED_FIELDS,
  BASE_REQUIRED_DOCUMENTS,
  CONDITIONAL_CASTE_DOCUMENT,
};
