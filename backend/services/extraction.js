/**
 * Document Extraction Service & Background Job Queue
 *
 * Implements Section 3.6 & 3.4 requirements:
 * - PDF and image OCR (pdf-parse, tesseract.js as optional dependencies)
 * - Improved regex parsing for marksheets, income, caste, personal details
 * - Confidence scoring with < 0.8 flagged as low-confidence
 * - In-process background extraction queue with 60-second timeout and retry handling
 * - Fallback to 'needs_manual_entry' on timeout or unreadable documents
 */

import path from "path";
import { createRequire } from "module";
import Document from "../models/Document.js";
import { INDIAN_STATES_AND_UTS } from "../config/profileSections.js";
import { invalidateStudentCache } from "../routes/studentRoutes.js";

const require = createRequire(import.meta.url);

// Lazy-load optional dependencies
let pdfParse = null;
try {
  pdfParse = require("pdf-parse");
} catch {
  // pdf-parse optional dependency fallback
}

let tesseract = null;
try {
  tesseract = require("tesseract.js");
} catch {
  // tesseract.js optional dependency fallback
}

/**
 * Extracts raw text from buffer based on file type.
 */
export async function extractTextFromBuffer(buffer, mimeType = "") {
  if (!buffer || !Buffer.isBuffer(buffer)) {
    return "";
  }

  // 1. PDF parsing
  if (
    mimeType === "application/pdf" ||
    (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46)
  ) {
    if (pdfParse) {
      try {
        if (typeof pdfParse === "function") {
          const data = await pdfParse(buffer);
          return data.text || "";
        } else if (typeof pdfParse.PDFParse === "function") {
          const parser = new pdfParse.PDFParse({ data: buffer });
          const result = await parser.getText();
          if (typeof result === "string") return result;
          if (result && typeof result.text === "string") return result.text;
          if (result && Array.isArray(result.pages)) {
            return result.pages.map((p) => p.text || "").join("\n");
          }
        }
      } catch (err) {
        console.warn("[Extraction] PDF parse failed:", err.message);
      }
    }
  }

  // 2. Image OCR via Tesseract.js
  if (
    mimeType.startsWith("image/") ||
    (buffer[0] === 0xff && buffer[1] === 0xd8) || // JPEG
    (buffer[0] === 0x89 && buffer[1] === 0x50) // PNG
  ) {
    if (tesseract && typeof tesseract.createWorker === "function") {
      let worker = null;
      try {
        worker = await tesseract.createWorker("eng");
        const { data } = await worker.recognize(buffer);
        return data.text || "";
      } catch (err) {
        console.warn("[Extraction] Tesseract OCR failed:", err.message);
      } finally {
        if (worker) {
          try {
            await worker.terminate();
          } catch {
            // ignore cleanup errors
          }
        }
      }
    }
  }

  // 3. Fallback for text/plain files in dev/test
  try {
    const text = buffer.toString("utf8");
    if (!text.includes("\u0000")) {
      return text;
    }
  } catch {
    // ignore
  }

  return "";
}

/**
 * Parses and extracts structured fields from document text with confidence scores.
 */
export function parseDocumentDetails(text, documentType) {
  const extracted = {};
  const confidence = {
    fields: {},
    overall: 1.0,
  };
  const lowConfidenceFields = [];

  if (!text || typeof text !== "string") {
    return { extracted, confidence: { fields: {}, overall: 0 }, lowConfidenceFields: [] };
  }

  // 1. Student Name
  const nameMatch =
    text.match(
      /(?:student\s*name|name\s*of\s*student|candidate\s*name)\s*[:\-]?\s*([A-Za-z .]{3,50})(?:\r?\n|$)/i
    ) ||
    text.match(
      /(?:name)\s*[:\-]?\s*([A-Za-z .]{3,50})(?:\r?\n|$)/i
    );
  if (nameMatch) {
    const rawName = nameMatch[1].trim().replace(/\s+/g, " ");
    const cleaned = rawName.replace(/\s+(?:roll\s*number|roll\s*no|father|mother|dob|class|marks|percentage).*$/i, "").trim();
    if (cleaned.length >= 3 && !/^(percentage|marks|annual|income|class|grade)/i.test(cleaned)) {
      extracted.studentName = cleaned;
      confidence.fields.studentName = 0.9;
    }
  }

  // 2. Date of Birth (DOB)
  const dobMatch = text.match(
    /(?:date\s*of\s*birth|dob|birth\s*date)\s*[:\-]?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{4}|\d{4}[/-]\d{1,2}[/-]\d{1,2})/i
  );
  if (dobMatch) {
    const rawDob = dobMatch[1].trim();
    let formattedDob = null;
    if (/^\d{4}[/-]\d{1,2}[/-]\d{1,2}$/.test(rawDob)) {
      formattedDob = rawDob.replace(/\//g, "-");
    } else if (/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.test(rawDob)) {
      const parts = rawDob.split(/[/-]/);
      formattedDob = `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
    }
    if (formattedDob) {
      extracted.dateOfBirth = formattedDob;
      confidence.fields.dateOfBirth = 0.95;
    }
  }

  // 3. Marksheet / Academic Fields (marks, cgpa, marks10, marks12, previousPercentage)
  if (["marksheet", "marksheet_10", "marksheet_12", "bonafide"].includes(documentType)) {
    // 3a. Percentage
    const pctExplicitMatch = text.match(
      /(?:percentage|aggregate|marks\s*(?:percentage|obtained)?|total\s*marks|score)\s*[:\-]?\s*(\d{1,3}(?:\.\d{1,2})?)\s*%/i
    );
    const pctSimpleMatch = text.match(
      /(?:percentage|aggregate)\s*[:\-]?\s*(\d{1,3}(?:\.\d{1,2})?)/i
    );
    const pctFallback = text.match(/(?:^|\s)(\d{1,2}(?:\.\d{1,2})?)\s*%/);

    let marksVal = null;
    let marksConf = 0;

    if (pctExplicitMatch) {
      marksVal = Number(pctExplicitMatch[1]);
      marksConf = 0.95;
    } else if (pctSimpleMatch) {
      marksVal = Number(pctSimpleMatch[1]);
      marksConf = 0.85;
    } else if (pctFallback) {
      marksVal = Number(pctFallback[1]);
      marksConf = 0.70; // Low confidence
    }

    if (marksVal !== null && marksVal >= 0 && marksVal <= 100) {
      if (documentType === "marksheet_10") {
        extracted.marks10 = marksVal;
        confidence.fields.marks10 = marksConf;
      } else if (documentType === "marksheet_12") {
        extracted.marks12 = marksVal;
        confidence.fields.marks12 = marksConf;
      } else {
        extracted.marks = marksVal;
        confidence.fields.marks = marksConf;
        extracted.previousPercentage = marksVal;
        confidence.fields.previousPercentage = marksConf;
      }
    }

    // 3b. CGPA (scale of 10)
    const cgpaMatch = text.match(
      /(?:cumulative\s*grade\s*point\s*average(?:\s*\(cgpa\))?|cgpa|gpa)\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?)(?:\s*(?:\/|\bout of\b)\s*10(?:\.0)?)?/i
    );
    const gpaMatch = text.match(/(?:gpa)\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?)/i);

    if (cgpaMatch) {
      const cgpaVal = Number(cgpaMatch[1]);
      if (cgpaVal >= 0 && cgpaVal <= 10) {
        extracted.cgpa = cgpaVal;
        confidence.fields.cgpa = 0.95;
      }
    } else if (gpaMatch) {
      const gpaVal = Number(gpaMatch[1]);
      if (gpaVal >= 0 && gpaVal <= 10) {
        extracted.cgpa = gpaVal;
        confidence.fields.cgpa = 0.8;
      }
    }
  }

  // 4. Income Certificate Fields (annual family income in numbers, commas, Rs, ₹)
  if (documentType === "income_certificate" || documentType === "other") {
    const incomeMatch = text.match(
      /(?:annual\s*(?:family\s*)?income|family\s*income|yearly\s*income|total\s*income)\s*[:\-]?\s*(?:rs\.?|inr|₹)?\s*([\d,]+)/i
    );
    const currencyMatch = text.match(/(?:rs\.?|inr|₹)\s*([\d,]{4,10})/i);

    if (incomeMatch) {
      const num = Number(incomeMatch[1].replace(/,/g, ""));
      if (Number.isSafeInteger(num) && num >= 0) {
        extracted.income = num;
        confidence.fields.income = 0.95;
      }
    } else if (currencyMatch) {
      const num = Number(currencyMatch[1].replace(/,/g, ""));
      if (Number.isSafeInteger(num) && num >= 1000) {
        extracted.income = num;
        confidence.fields.income = 0.8;
      }
    }
  }

  // 5. Caste / Category Certificate Fields (General, OBC, SC, ST, EWS)
  if (documentType === "caste_certificate" || documentType === "other") {
    const casteMatch = text.match(
      /(?:category|caste|community)\s*[:\-]?\s*(general|gen|obc|sc|st|ews)/i
    );
    const directMatch = text.match(/\b(OBC|SC|ST|EWS)\b/);

    if (casteMatch) {
      let cat = casteMatch[1].toUpperCase();
      if (cat === "GEN") cat = "General";
      extracted.category = cat;
      confidence.fields.category = 0.95;
    } else if (directMatch) {
      extracted.category = directMatch[1];
      confidence.fields.category = 0.85;
    }
  }

  // 6. Institution & Course (Bonafide, College ID, Marksheet)
  if (["bonafide", "college_id", "marksheet"].includes(documentType)) {
    const instMatch = text.match(
      /(?:institution|college|university|school|institute)\s*[:\-]?\s*([A-Za-z\s.,&()'-]{4,80})/i
    );
    if (instMatch) {
      const inst = instMatch[1].trim().replace(/\s+/g, " ");
      if (inst.length >= 4 && !/^(name|date|marks|student)/i.test(inst)) {
        extracted.institution = inst;
        confidence.fields.institution = 0.85;
      }
    }

    const courseMatch = text.match(
      /(?:course|degree|program|branch)\s*[:\-]?\s*([A-Za-z\s.,&()'-]{3,50})/i
    );
    if (courseMatch) {
      const course = courseMatch[1].trim().replace(/\s+/g, " ");
      if (course.length >= 3) {
        extracted.course = course;
        confidence.fields.course = 0.85;
      }
    }
  }

  // 7. State / Domicile
  const stateMatch = text.match(
    /(?:state|domicile|resident\s*of)\s*[:\-]?\s*([A-Za-z\s]+)/i
  );
  if (stateMatch) {
    const candidate = stateMatch[1].trim().toLowerCase();
    const foundState = INDIAN_STATES_AND_UTS.find(
      (s) => s.toLowerCase() === candidate
    );
    if (foundState) {
      extracted.state = foundState;
      confidence.fields.state = 0.9;
    }
  }

  // Compute overall confidence & flag fields below 0.8 threshold
  const fieldNames = Object.keys(confidence.fields);
  if (fieldNames.length > 0) {
    let sum = 0;
    for (const f of fieldNames) {
      const score = confidence.fields[f];
      sum += score;
      if (score < 0.8) {
        lowConfidenceFields.push(f);
      }
    }
    confidence.overall = Number((sum / fieldNames.length).toFixed(2));
  } else {
    confidence.overall = 0;
  }

  return {
    extracted,
    confidence,
    lowConfidenceFields,
  };
}

/**
 * In-process asynchronous extraction queue with 60s timeout (Section 3.6)
 */
class ExtractionQueue {
  constructor() {
    this.jobs = [];
    this.processing = false;
    this.timeoutMs = 60000; // 60s timeout
  }

  enqueue(job) {
    this.jobs.push({
      ...job,
      retries: 0,
      createdAt: new Date(),
    });

    // Start background processing
    this.processNext().catch((err) => {
      console.error("[ExtractionQueue] Error running queue:", err);
    });
  }

  async processNext() {
    if (this.processing || this.jobs.length === 0) {
      return;
    }

    this.processing = true;
    const job = this.jobs.shift();

    try {
      await this.executeJobWithTimeout(job);
    } catch (err) {
      console.error(`[ExtractionQueue] Job failed for document ${job.documentId}:`, err);

      // Handle retries or set 'needs_manual_entry'
      if (job.retries < 1) {
        job.retries++;
        this.jobs.push(job);
      } else {
        await Document.findByIdAndUpdate(job.documentId, {
          status: "uploaded",
          extractedOriginal: {},
          confidence: { overall: 0, fields: {} },
        });
      }
    } finally {
      this.processing = false;
      if (this.jobs.length > 0) {
        setImmediate(() => this.processNext());
      }
    }
  }

  async executeJobWithTimeout(job) {
    const { documentId, buffer, mimeType, documentType, userId } = job;

    // Transition document to 'processing'
    await Document.findByIdAndUpdate(documentId, { status: "processing" });

    // Race extraction against 60-second timeout
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error("OCR extraction timed out after 60s")), this.timeoutMs)
    );

    const extractionPromise = (async () => {
      const rawText = await extractTextFromBuffer(buffer, mimeType);
      return parseDocumentDetails(rawText, documentType);
    })();

    let result;
    try {
      result = await Promise.race([extractionPromise, timeoutPromise]);
    } catch (err) {
      console.warn(`[ExtractionQueue] Extraction timeout/error for ${documentId}:`, err.message);
      await Document.findByIdAndUpdate(documentId, {
        status: "uploaded",
        extractedOriginal: {},
        confidence: { overall: 0, fields: {} },
      });
      if (userId) invalidateStudentCache(userId);
      return;
    }

    const hasExtractedValues = Object.keys(result.extracted || {}).length > 0;
    const nextStatus = hasExtractedValues ? "extracted" : "uploaded";

    await Document.findByIdAndUpdate(documentId, {
      status: nextStatus,
      extractedOriginal: result.extracted,
      extractedData: result.extracted, // legacy compatibility
      confidence: result.confidence,
    });

    if (userId) invalidateStudentCache(userId);
  }
}

export const extractionQueue = new ExtractionQueue();
