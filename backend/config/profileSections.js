/**
 * Profile Sections & Completion Configuration
 * Defines fields, validation constraints, canonical values, and completion weighting.
 */

export const CURRENT_TERMS_VERSION = "1.0.0";
export const CURRENT_PRIVACY_VERSION = "1.0.0";

export const INDIAN_STATES_AND_UTS = [
  "Andaman and Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Lakshadweep",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

export const VALID_LEVELS = [
  "school",
  "diploma",
  "undergraduate",
  "postgraduate",
  "phd",
];

export const VALID_GENDERS = [
  "female",
  "male",
  "other",
  "prefer_not_to_say",
];

export const VALID_CATEGORIES = [
  "General",
  "EWS",
  "OBC",
  "SC",
  "ST",
];

export const CONDITIONAL_CASTE_CATEGORIES = ["SC", "ST", "OBC"];

export const PROFILE_SECTIONS = {
  personal: {
    name: "Personal Information",
    page: "/profile?section=personal",
    fields: [
      { key: "dateOfBirth", label: "Date of birth", required: true },
      { key: "gender", label: "Gender", required: true },
      { key: "category", label: "Social category", required: true },
      { key: "state", label: "Home state", required: true },
      { key: "district", label: "District", required: false },
      { key: "pincode", label: "Pincode (6 digits)", required: false },
      { key: "address", label: "Residential address", required: false },
      { key: "mobile", label: "Mobile number", required: false },
      { key: "disability", label: "Person with Disability (PwD)", required: false },
      { key: "interests", label: "Areas of interest", required: false },
    ],
  },
  academic: {
    name: "Academic Details",
    page: "/profile?section=academic",
    fields: [
      { key: "level", label: "Course level", required: true },
      { key: "course", label: "Course or degree", required: true },
      { key: "institution", label: "Institution name", required: true },
      { key: "currentYear", label: "Current year of study", required: false },
      { key: "marks", label: "Academic marks percentage", required: true },
      { key: "cgpa", label: "Cumulative GPA (CGPA)", required: false },
      { key: "marks10", label: "Class 10th percentage", required: false },
      { key: "marks12", label: "Class 12th percentage", required: false },
      { key: "previousQualification", label: "Previous qualification", required: false },
      { key: "previousPercentage", label: "Previous qualification percentage", required: false },
      { key: "entranceExam", label: "Competitive / Entrance exam rank", required: false },
    ],
  },
  financial: {
    name: "Financial & Family Background",
    page: "/profile?section=financial",
    fields: [
      { key: "income", label: "Annual family income", required: true },
      { key: "incomeCertificateAvailable", label: "Income certificate available", required: false },
      { key: "guardianOccupation", label: "Guardian occupation", required: false },
      { key: "familyMembers", label: "Family members count", required: false },
    ],
  },
};

export const BASE_REQUIRED_DOCUMENTS = [
  {
    key: "income_certificate",
    label: "Income certificate",
    type: "document",
    page: "/documents",
  },
  {
    key: "marksheet",
    label: "Academic marksheet",
    type: "document",
    page: "/documents",
  },
  {
    key: "id_proof",
    label: "Identity proof",
    type: "document",
    page: "/documents",
  },
];

export const CONDITIONAL_DOCUMENTS = [
  {
    key: "caste_certificate",
    label: "Caste / Category certificate",
    type: "document",
    page: "/documents",
    conditionCategories: CONDITIONAL_CASTE_CATEGORIES,
  },
];

export default {
  CURRENT_TERMS_VERSION,
  CURRENT_PRIVACY_VERSION,
  INDIAN_STATES_AND_UTS,
  VALID_LEVELS,
  VALID_GENDERS,
  VALID_CATEGORIES,
  CONDITIONAL_CASTE_CATEGORIES,
  PROFILE_SECTIONS,
  BASE_REQUIRED_DOCUMENTS,
  CONDITIONAL_DOCUMENTS,
};
