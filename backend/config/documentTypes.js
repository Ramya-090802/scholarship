/**
 * Document Types, Supported Metadata, and Student Status Definitions
 *
 * Implements Section 3.1 & 3.9 requirements for Student Documents:
 * - Controlled document types with labels, formats, and extraction support
 * - Friendly human-readable statuses with verifier reasoning
 */

export const DOC_TYPES = {
  marksheet: {
    key: "marksheet",
    label: "Marksheet (Latest Exam)",
    category: "academic",
    conditional: false, // Core academic document
    acceptedFormats: ["application/pdf", "image/jpeg", "image/png"],
    acceptedExtensions: [".pdf", ".jpg", ".jpeg", ".png"],
    extractionSupported: true,
    targetFields: ["marks", "cgpa"],
    description: "Mark sheet or transcript for your latest qualifying semester or examination",
  },
  marksheet_10: {
    key: "marksheet_10",
    label: "10th Standard Marksheet",
    category: "academic",
    conditional: true, // Only if a scholarship asks for it
    acceptedFormats: ["application/pdf", "image/jpeg", "image/png"],
    acceptedExtensions: [".pdf", ".jpg", ".jpeg", ".png"],
    extractionSupported: true,
    targetFields: ["marks10"],
    description: "Secondary School Examination (Class 10) mark sheet / certificate",
  },
  marksheet_12: {
    key: "marksheet_12",
    label: "12th Standard Marksheet",
    category: "academic",
    conditional: true, // Only if a scholarship asks for it
    acceptedFormats: ["application/pdf", "image/jpeg", "image/png"],
    acceptedExtensions: [".pdf", ".jpg", ".jpeg", ".png"],
    extractionSupported: true,
    targetFields: ["marks12"],
    description: "Higher Secondary Examination (Class 12) mark sheet / certificate",
  },
  income_certificate: {
    key: "income_certificate",
    label: "Income Certificate",
    category: "financial",
    conditional: false, // Core financial document
    acceptedFormats: ["application/pdf", "image/jpeg", "image/png"],
    acceptedExtensions: [".pdf", ".jpg", ".jpeg", ".png"],
    extractionSupported: true,
    targetFields: ["income"],
    description: "Government-issued family income certificate or revenue slip",
  },
  caste_certificate: {
    key: "caste_certificate",
    label: "Caste / Category Certificate",
    category: "personal",
    conditional: true, // Required for SC, ST, OBC; not required for General
    acceptedFormats: ["application/pdf", "image/jpeg", "image/png"],
    acceptedExtensions: [".pdf", ".jpg", ".jpeg", ".png"],
    extractionSupported: true,
    targetFields: ["category"],
    description: "Official community certificate (SC, ST, OBC)",
  },
  id_proof: {
    key: "id_proof",
    label: "Identity Proof",
    category: "personal",
    conditional: false, // Core personal identification
    acceptedFormats: ["application/pdf", "image/jpeg", "image/png"],
    acceptedExtensions: [".pdf", ".jpg", ".jpeg", ".png"],
    extractionSupported: true,
    targetFields: ["dateOfBirth", "state"],
    description: "Government-issued photo identification proof (PAN, Voter ID, Passport, etc.)",
  },
  aadhaar: {
    key: "aadhaar",
    label: "Aadhaar Card",
    category: "personal",
    conditional: true, // Only if a scholarship asks for it
    acceptedFormats: ["application/pdf", "image/jpeg", "image/png"],
    acceptedExtensions: [".pdf", ".jpg", ".jpeg", ".png"],
    extractionSupported: true,
    targetFields: ["dateOfBirth", "state"],
    description: "Unique Identification Authority of India (Aadhaar) card",
  },
  college_id: {
    key: "college_id",
    label: "College / Student ID Card",
    category: "academic",
    conditional: true, // Only if a scholarship asks for it
    acceptedFormats: ["application/pdf", "image/jpeg", "image/png"],
    acceptedExtensions: [".pdf", ".jpg", ".jpeg", ".png"],
    extractionSupported: true,
    targetFields: ["institution", "course"],
    description: "Current college, university, or institute student identity card",
  },
  photo: {
    key: "photo",
    label: "Passport Size Photograph",
    category: "personal",
    conditional: true, // Only if a scholarship asks for it
    acceptedFormats: ["image/jpeg", "image/png"],
    acceptedExtensions: [".jpg", ".jpeg", ".png"],
    extractionSupported: false,
    targetFields: [],
    description: "Recent formal passport photograph with clean background",
  },
  bonafide: {
    key: "bonafide",
    label: "Bonafide Certificate",
    category: "academic",
    conditional: true, // Only if a scholarship asks for it
    acceptedFormats: ["application/pdf", "image/jpeg", "image/png"],
    acceptedExtensions: [".pdf", ".jpg", ".jpeg", ".png"],
    extractionSupported: true,
    targetFields: ["institution", "course"],
    description: "Bonafide student certificate issued by the institution head",
  },
  bank_proof: {
    key: "bank_proof",
    label: "Bank Account Proof (Passbook / Cheque)",
    category: "financial",
    conditional: true, // Only if a scholarship asks for it
    acceptedFormats: ["application/pdf", "image/jpeg", "image/png"],
    acceptedExtensions: [".pdf", ".jpg", ".jpeg", ".png"],
    extractionSupported: false,
    targetFields: [],
    description: "Bank passbook front page or cancelled cheque showing IFSC and Account Number",
  },
  bank_passbook: {
    key: "bank_passbook",
    label: "Bank Account Passbook",
    category: "financial",
    conditional: true,
    acceptedFormats: ["application/pdf", "image/jpeg", "image/png"],
    acceptedExtensions: [".pdf", ".jpg", ".jpeg", ".png"],
    extractionSupported: false,
    targetFields: [],
    description: "Bank passbook front page showing IFSC and Account Number",
  },
  other: {
    key: "other",
    label: "Other Supporting Document",
    category: "general",
    conditional: true,
    acceptedFormats: ["application/pdf", "image/jpeg", "image/png"],
    acceptedExtensions: [".pdf", ".jpg", ".jpeg", ".png"],
    extractionSupported: false,
    targetFields: [],
    description: "Any other certificate or document requested by specific scholarships",
  },
};

export const VALID_DOC_TYPE_KEYS = Object.keys(DOC_TYPES);

/**
 * Friendly status definitions and explanations for students (Section 3.9)
 */
export const DOCUMENT_STATUSES = {
  uploaded: {
    label: "Uploaded",
    description: "Document received and queued for processing.",
  },
  processing: {
    label: "Processing",
    description: "Automated OCR extraction is currently reading your document.",
  },
  extracted: {
    label: "Extraction Ready",
    description: "Values have been detected. Please review and confirm them.",
  },
  needs_manual_entry: {
    label: "Manual Entry Required",
    description: "Unable to automatically detect all details. Please type your values manually.",
  },
  pending: {
    label: "Under Verification",
    description: "Document is awaiting review by our verification team.",
  },
  verified: {
    label: "Verified",
    description: "Document has been reviewed and verified by the verification team.",
  },
  rejected: {
    label: "Rejected",
    description: "Document was reviewed and rejected. Please review feedback.",
  },
  reupload_requested: {
    label: "Re-upload Requested",
    description: "A clearer or updated document has been requested by the verifier.",
  },
  scan_failed: {
    label: "Malware / Security Scan Failed",
    description: "The uploaded file failed security validation and was quarantined.",
  },
  consent_withdrawn: {
    label: "Consent Withdrawn",
    description: "Document processing consent was withdrawn by the student.",
  },
};

/**
 * Enrich a document with friendly status text and reviewer note (Section 3.9)
 */
export function formatDocumentStatus(status, doc = {}) {
  const meta = DOCUMENT_STATUSES[status] || {
    label: status ? status.charAt(0).toUpperCase() + status.slice(1) : "Unknown",
    description: "Status information is being updated.",
  };

  const reason = doc.reviewNote || doc.reasonCode || null;

  return {
    code: status,
    label: meta.label,
    description: meta.description,
    reason,
  };
}
